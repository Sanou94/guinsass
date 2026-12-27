"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, dbReady } from "@/db";
import { memberships, numberingTemplates, organizations, taxRates, users } from "@/db/schema";
import type { ActionResult, NumberingInput, OrganizationInput, TaxRateInput } from "@/lib/action-types";
import { canManageSettings, hashPassword, logActivity, requireAuth } from "@/lib/auth";
import { COUNTRIES, DOC_TYPES } from "@/lib/constants";
import { AppError, userMessage } from "@/lib/errors";
import { formatRateBp } from "@/lib/org-setup";

function revalidateSettings() {
  revalidatePath("/app/parametres");
  revalidatePath("/app");
  revalidatePath("/app/clients");
  revalidatePath("/app/produits");
  revalidatePath("/app/devis");
  revalidatePath("/app/factures");
}

export async function updateOrganizationAction(input: OrganizationInput): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!canManageSettings(role)) return { ok: false, error: "Vous n'avez pas les droits pour modifier les paramètres." };
  const parsed = z
    .object({
      name: z.string().trim().min(2, "Le nom de l'entreprise est obligatoire.").max(160),
      legalForm: z.string().trim().max(40).optional(),
      taxId: z.string().trim().max(60).optional(),
      tradeRegister: z.string().trim().max(60).optional(),
      email: z.union([z.literal(""), z.string().trim().email("Adresse e-mail invalide.")]).optional(),
      phone: z.string().trim().max(40).optional(),
      address: z.string().trim().max(240).optional(),
      city: z.string().trim().max(80).optional(),
      countryCode: z.string().length(2),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Informations invalides." };
  if (!COUNTRIES.some((c) => c.code === parsed.data.countryCode)) return { ok: false, error: "Pays non pris en charge." };
  const d = parsed.data;
  try {
    await dbReady;
    await db
      .update(organizations)
      .set({
        name: d.name,
        legalForm: d.legalForm || null,
        taxId: d.taxId || null,
        tradeRegister: d.tradeRegister || null,
        email: d.email || null,
        phone: d.phone || null,
        address: d.address || null,
        city: d.city || null,
        countryCode: d.countryCode,
      })
      .where(eq(organizations.id, organization.id));
    await logActivity({ organizationId: organization.id, userId: user.id, action: "organization.updated", summary: "Informations de l'entreprise mises à jour" });
    revalidateSettings();
    return { ok: true, message: "Informations enregistrées" };
  } catch (error) {
    console.error("updateOrganizationAction", error);
    return { ok: false, error: "Impossible d'enregistrer les informations." };
  }
}

export async function saveTaxRateAction(input: TaxRateInput & { id?: string }): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!canManageSettings(role)) return { ok: false, error: "Vous n'avez pas les droits pour modifier les taux de TVA." };
  const parsed = z
    .object({
      id: z.string().uuid().optional(),
      name: z.string().trim().min(1, "Le nom du taux est obligatoire.").max(60),
      ratePercent: z.number().min(0, "Le taux ne peut pas être négatif.").max(100, "Le taux ne peut pas dépasser 100 %."),
      isDefault: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Informations invalides." };
  const d = parsed.data;
  const rateBp = Math.round(d.ratePercent * 100);
  try {
    await dbReady;
    await db.transaction(async (tx) => {
      if (d.isDefault) {
        await tx.update(taxRates).set({ isDefault: false }).where(eq(taxRates.organizationId, organization.id));
      }
      if (d.id) {
        const [existing] = await tx
          .select({ id: taxRates.id })
          .from(taxRates)
          .where(and(eq(taxRates.id, d.id), eq(taxRates.organizationId, organization.id)))
          .limit(1);
        if (!existing) throw new AppError("Taux introuvable.");
        await tx
          .update(taxRates)
          .set({ name: d.name, rateBp, isDefault: d.isDefault })
          .where(and(eq(taxRates.id, d.id), eq(taxRates.organizationId, organization.id)));
      } else {
        await tx.insert(taxRates).values({ organizationId: organization.id, name: d.name, rateBp, isDefault: d.isDefault });
      }
    });
    await logActivity({ organizationId: organization.id, userId: user.id, action: "tax_rate.saved", summary: `Taux de TVA « ${d.name} » (${formatRateBp(rateBp)}) enregistré` });
    revalidateSettings();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: userMessage(error, "Impossible d'enregistrer le taux de TVA.", "saveTaxRateAction") };
  }
}

export async function deleteTaxRateAction(id: string): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!canManageSettings(role)) return { ok: false, error: "Vous n'avez pas les droits pour supprimer un taux de TVA." };
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Taux invalide." };
  try {
    await dbReady;
    const [existing] = await db
      .select()
      .from(taxRates)
      .where(and(eq(taxRates.id, id), eq(taxRates.organizationId, organization.id)))
      .limit(1);
    if (!existing) return { ok: false, error: "Taux introuvable." };
    if (existing.isDefault) return { ok: false, error: "Impossible de supprimer le taux par défaut. Choisissez d'abord un autre taux par défaut." };
    await db.delete(taxRates).where(and(eq(taxRates.id, id), eq(taxRates.organizationId, organization.id)));
    await logActivity({ organizationId: organization.id, userId: user.id, action: "tax_rate.deleted", summary: `Taux de TVA « ${existing.name} » supprimé` });
    revalidateSettings();
    return { ok: true };
  } catch (error) {
    console.error("deleteTaxRateAction", error);
    return { ok: false, error: "Impossible de supprimer ce taux." };
  }
}

export async function updateNumberingAction(input: NumberingInput): Promise<ActionResult & { preview?: string }> {
  const { organization, user, role } = await requireAuth();
  if (!canManageSettings(role)) return { ok: false, error: "Vous n'avez pas les droits pour modifier la numérotation." };
  const parsed = z
    .object({
      docType: z.string().refine((v) => v in DOC_TYPES, "Type de document invalide."),
      prefix: z.string().trim().min(1, "Le préfixe est obligatoire.").max(8, "8 caractères maximum."),
      separator: z.enum(["-", "/", "_", "."]),
      padding: z.number().int().min(2, "2 chiffres minimum.").max(8, "8 chiffres maximum."),
      resetPolicy: z.enum(["yearly", "never"]),
      includeYear: z.boolean(),
      includeMonth: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Informations invalides." };
  const d = parsed.data;
  try {
    await dbReady;
    const prefix = d.prefix.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!prefix) return { ok: false, error: "Le préfixe doit contenir des lettres ou des chiffres." };
    const values = {
      prefix,
      separator: d.separator,
      padding: d.padding,
      resetPolicy: d.resetPolicy,
      includeYear: d.includeYear,
      includeMonth: d.includeMonth,
    };
    await db
      .insert(numberingTemplates)
      .values({ organizationId: organization.id, docType: d.docType, ...values })
      .onConflictDoUpdate({ target: [numberingTemplates.organizationId, numberingTemplates.docType], set: values });
    await logActivity({
      organizationId: organization.id,
      userId: user.id,
      action: "numbering.updated",
      summary: `Numérotation ${DOC_TYPES[d.docType as keyof typeof DOC_TYPES].label} mise à jour (préfixe ${prefix})`,
    });
    revalidateSettings();
    return { ok: true };
  } catch (error) {
    console.error("updateNumberingAction", error);
    return { ok: false, error: "Impossible d'enregistrer la numérotation." };
  }
}

export async function addMemberAction(input: { name: string; email: string; role: string; password: string }): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!canManageSettings(role)) return { ok: false, error: "Vous n'avez pas les droits pour inviter des membres." };
  const parsed = z
    .object({
      name: z.string().trim().min(2, "Indiquez le nom du membre.").max(120),
      email: z.string().trim().toLowerCase().email("Adresse e-mail invalide."),
      role: z.enum(["admin", "member", "accountant", "cashier", "supervisor", "stockkeeper"]),
      password: z
        .string()
        .min(8, "Le mot de passe temporaire doit contenir au moins 8 caractères.")
        .max(128, "Le mot de passe temporaire est trop long (128 caractères maximum)."),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Informations invalides." };
  const d = parsed.data;
  try {
    await dbReady;
    const userId = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(users).where(eq(users.email, d.email)).limit(1);
      let memberId: string;
      if (existing) {
        const [already] = await tx
          .select({ id: memberships.id })
          .from(memberships)
          .where(and(eq(memberships.organizationId, organization.id), eq(memberships.userId, existing.id)))
          .limit(1);
        if (already) throw new AppError("Cette personne fait déjà partie de l'équipe.");
        memberId = existing.id;
      } else {
        const [created] = await tx
          .insert(users)
          .values({ name: d.name, email: d.email, passwordHash: hashPassword(d.password) })
          .returning({ id: users.id });
        memberId = created.id;
      }
      await tx.insert(memberships).values({ organizationId: organization.id, userId: memberId, role: d.role });
      return memberId;
    });
    await logActivity({ organizationId: organization.id, userId: user.id, action: "member.added", entityType: "user", entityId: userId, summary: `${d.name} ajouté(e) à l'équipe (${d.role})` });
    revalidateSettings();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: userMessage(error, "Impossible d'ajouter ce membre.", "addMemberAction") };
  }
}

export async function removeMemberAction(membershipId: string): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!canManageSettings(role)) return { ok: false, error: "Vous n'avez pas les droits pour retirer des membres." };
  if (!z.string().uuid().safeParse(membershipId).success) return { ok: false, error: "Membre invalide." };
  try {
    await dbReady;
    const [target] = await db
      .select({ membership: memberships, userName: users.name })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.id, membershipId), eq(memberships.organizationId, organization.id)))
      .limit(1);
    if (!target) return { ok: false, error: "Membre introuvable." };
    if (target.membership.role === "owner") return { ok: false, error: "Le propriétaire ne peut pas être retiré." };
    if (target.membership.userId === user.id) return { ok: false, error: "Vous ne pouvez pas vous retirer vous-même." };
    await db
      .delete(memberships)
      .where(and(eq(memberships.id, membershipId), eq(memberships.organizationId, organization.id)));
    await logActivity({ organizationId: organization.id, userId: user.id, action: "member.removed", summary: `${target.userName} retiré(e) de l'équipe` });
    revalidateSettings();
    return { ok: true };
  } catch (error) {
    console.error("removeMemberAction", error);
    return { ok: false, error: "Impossible de retirer ce membre." };
  }
}
