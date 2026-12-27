"use server";

import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, dbReady } from "@/db";
import { memberships, users } from "@/db/schema";
import { createSession, destroyCurrentSession, hashPassword, logActivity, verifyPassword } from "@/lib/auth";
import { CURRENCIES, COUNTRIES } from "@/lib/constants";
import { ensureDemoAccount } from "@/lib/demo";
import { provisionOrganization } from "@/lib/org-setup";
import { clientIp, rateLimit, rateLimitMessage, resetRateLimit } from "@/lib/rate-limit";

export type AuthFormState = {
  error?: string;
  values?: Record<string, string>;
} | null;

/** Hachage factice pour égaliser le temps de réponse quand l'e-mail est inconnu. */
let dummyHash: string | null = null;
function timingEqualizerHash(): string {
  return (dummyHash ??= hashPassword("guinsass-timing-equalizer-not-a-real-password"));
}

const emailSchema = z.string().trim().toLowerCase().max(254, "Adresse e-mail trop longue.").email("Adresse e-mail invalide.");
const passwordSchema = z
  .string()
  .min(8, "Le mot de passe doit contenir au moins 8 caractères.")
  .max(128, "Le mot de passe est trop long (128 caractères maximum).");

const signUpSchema = z.object({
  name: z.string().trim().min(2, "Indiquez votre nom complet.").max(120),
  email: emailSchema,
  password: passwordSchema,
  company: z.string().trim().min(2, "Indiquez le nom de votre entreprise.").max(160),
  country: z.string().length(2, "Choisissez un pays."),
  currency: z.string().min(3, "Choisissez une devise."),
});

export async function signUpAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const raw = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    company: String(formData.get("company") ?? ""),
    country: String(formData.get("country") ?? ""),
    currency: String(formData.get("currency") ?? ""),
  };
  const parsed = signUpSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Vérifiez les informations saisies.", values: { ...raw, password: "" } };
  }
  const data = parsed.data;
  if (!COUNTRIES.some((c) => c.code === data.country)) {
    return { error: "Pays non pris en charge pour le moment.", values: { ...raw, password: "" } };
  }
  if (!CURRENCIES[data.currency]) {
    return { error: "Devise non prise en charge.", values: { ...raw, password: "" } };
  }

  // Anti-abus : limite la création massive de comptes depuis une même IP.
  const signupLimit = rateLimit(`signup:${await clientIp()}`, 10, 60 * 60_000);
  if (!signupLimit.allowed) {
    return { error: rateLimitMessage(signupLimit.retryAfterSeconds), values: { ...raw, password: "" } };
  }

  await dbReady;
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, data.email)).limit(1);
  if (existing.length > 0) {
    return { error: "Un compte existe déjà avec cette adresse e-mail. Connectez-vous.", values: { ...raw, password: "" } };
  }

  const passwordHash = hashPassword(data.password);
  let userId = "";
  let organizationId = "";

  try {
    await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ name: data.name, email: data.email, passwordHash })
        .returning();
      userId = user.id;
      const org = await provisionOrganization(tx, {
        name: data.company,
        countryCode: data.country,
        baseCurrency: data.currency,
        ownerUserId: user.id,
        email: data.email,
      });
      organizationId = org.id;
    });
  } catch (error) {
    console.error("signUpAction", error);
    return { error: "Impossible de créer le compte pour le moment. Réessayez.", values: { ...raw, password: "" } };
  }

  await logActivity({
    organizationId,
    userId,
    action: "organization.created",
    summary: `Compte créé pour ${data.company}`,
  });
  await createSession(userId, organizationId);
  redirect("/app");
}

const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Saisissez votre mot de passe.").max(128, "Mot de passe trop long."),
});

const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_MAX_PER_ACCOUNT = 10;
const LOGIN_MAX_PER_IP = 60;

export async function signInAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const raw = { email: String(formData.get("email") ?? "") };
  const ip = await clientIp();
  const ipLimit = rateLimit(`login:ip:${ip}`, LOGIN_MAX_PER_IP, LOGIN_WINDOW_MS);
  if (!ipLimit.allowed) {
    return { error: rateLimitMessage(ipLimit.retryAfterSeconds), values: raw };
  }

  const parsed = signInSchema.safeParse({ email: raw.email, password: String(formData.get("password") ?? "") });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Vérifiez les informations saisies.", values: raw };
  }

  // Limite par compte : protège contre le bourrage d'identifiants distribué
  // (plusieurs IP) sans bloquer durablement un utilisateur légitime (15 min).
  const accountKey = `login:account:${parsed.data.email}`;
  const accountLimit = rateLimit(accountKey, LOGIN_MAX_PER_ACCOUNT, LOGIN_WINDOW_MS);
  if (!accountLimit.allowed) {
    return { error: rateLimitMessage(accountLimit.retryAfterSeconds), values: raw };
  }

  await dbReady;
  const [user] = await db.select().from(users).where(eq(users.email, parsed.data.email)).limit(1);
  if (!user) {
    // Même coût de calcul qu'avec un compte existant : pas d'oracle temporel.
    verifyPassword(parsed.data.password, timingEqualizerHash());
    return { error: "E-mail ou mot de passe incorrect.", values: raw };
  }
  if (!verifyPassword(parsed.data.password, user.passwordHash)) {
    return { error: "E-mail ou mot de passe incorrect.", values: raw };
  }
  resetRateLimit(accountKey);

  const [membership] = await db
    .select({ organizationId: memberships.organizationId })
    .from(memberships)
    .where(eq(memberships.userId, user.id))
    .orderBy(asc(memberships.createdAt))
    .limit(1);
  if (!membership) {
    return { error: "Aucune organisation n'est associée à ce compte.", values: raw };
  }
  await createSession(user.id, membership.organizationId);
  redirect("/app");
}

/**
 * Connexion à l'espace de démonstration partagé (données fictives uniquement).
 * Peut être coupée en production avec DISABLE_DEMO_LOGIN=true.
 */
export async function demoLoginAction(): Promise<void> {
  if (process.env.DISABLE_DEMO_LOGIN === "true") redirect("/connexion");
  const demoLimit = rateLimit(`demo:${await clientIp()}`, 10, 10 * 60_000);
  if (!demoLimit.allowed) redirect("/connexion");
  await dbReady;
  const { userId, organizationId } = await ensureDemoAccount();
  await createSession(userId, organizationId);
  redirect("/app");
}

export async function logoutAction(): Promise<void> {
  await dbReady;
  await destroyCurrentSession();
  redirect("/connexion");
}
