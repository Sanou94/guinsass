import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { and, eq, gt } from "drizzle-orm";
import { db, dbReady } from "@/db";
import { activityLogs, memberships, organizations, sessions, users } from "@/db/schema";
import { can } from "./permissions";

export const SESSION_COOKIE = "guinsass_session";
const SESSION_DAYS = 30;

/* ----------------------------- Mots de passe ------------------------------ */

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}

/* ------------------------------- Sessions --------------------------------- */

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string, organizationId: string): Promise<void> {
  await dbReady;
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({ id: hashToken(token), userId, organizationId, expiresAt });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroyCurrentSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await dbReady;
    await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
  }
  store.delete(SESSION_COOKIE);
}

export type AppContext = {
  user: typeof users.$inferSelect;
  organization: typeof organizations.$inferSelect;
  role: string;
  sessionId: string;
};

export const getSession = cache(async (): Promise<AppContext | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  await dbReady;
  const rows = await db
    .select({
      sessionId: sessions.id,
      user: users,
      organization: organizations,
      role: memberships.role,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(organizations, eq(organizations.id, sessions.organizationId))
    .innerJoin(
      memberships,
      and(eq(memberships.userId, sessions.userId), eq(memberships.organizationId, sessions.organizationId)),
    )
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return { user: row.user, organization: row.organization, role: row.role, sessionId: row.sessionId };
});

export async function requireAuth(): Promise<AppContext> {
  const context = await getSession();
  if (!context) redirect("/connexion");
  return context;
}

export function canManageSettings(role: string): boolean {
  return can(role, "settings:manage");
}

/* -------------------------- Journal d'activité ---------------------------- */

export async function logActivity(input: {
  organizationId: string;
  userId?: string | null;
  action: string;
  summary: string;
  entityType?: string;
  entityId?: string;
  reference?: string | null;
}): Promise<void> {
  await db.insert(activityLogs).values({
    organizationId: input.organizationId,
    userId: input.userId ?? null,
    action: input.action,
    summary: input.summary,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    reference: input.reference ?? null,
  });
}
