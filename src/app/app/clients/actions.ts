"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, dbReady } from "@/db";
import { clients } from "@/db/schema";
import type { ActionResult, ClientInput } from "@/lib/action-types";
import { logActivity, requireAuth } from "@/lib/auth";
import { CURRENCIES } from "@/lib/constants";
import { allocateReference } from "@/lib/numbering";
import { can, FORBIDDEN } from "@/lib/permissions";

const clientSchema = z.object({
  id: z.string().uuid().optional(),
  type: z.enum(["company", "individual"]),
  name: z.string().trim().min(1, "Le nom du client est obligatoire.").max(160),
  contactName: z.string().trim().max(120).optional(),
  email: z.union([z.literal(""), z.string().trim().email("Adresse e-mail invalide.")]).optional(),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(240).optional(),
  city: z.string().trim().max(80).optional(),
  countryCode: z.string().trim().max(2).optional(),
  taxId: z.string().trim().max(60).optional(),
  tradeRegister: z.string().trim().max(60).optional(),
  currency: z.string().trim().refine((c) => Boolean(CURRENCIES[c]), "Devise invalide."),
  paymentTermsDays: z.number().int().min(0).max(365),
  creditLimit: z.number().int().min(0).max(1_000_000_000_000),
  notes: z.string().trim().max(1000).optional(),
});

export async function saveClient(input: ClientInput): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "clients:manage")) return FORBIDDEN;
  const parsed = clientSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Vérifiez les informations." };
  const data = parsed.data;

  await dbReady;
  try {
    const values = {
      type: data.type,
      name: data.name,
      contactName: data.contactName || null,
      email: data.email || null,
      phone: data.phone || null,
      address: data.address || null,
      city: data.city || null,
      countryCode: data.countryCode || null,
      taxId: data.taxId || null,
      tradeRegister: data.tradeRegister || null,
      currency: data.currency,
      paymentTermsDays: data.paymentTermsDays,
      creditLimit: data.creditLimit,
      notes: data.notes || null,
      updatedAt: new Date(),
    };

    if (data.id) {
      const [existing] = await db
        .select({ id: clients.id, reference: clients.reference })
        .from(clients)
        .where(and(eq(clients.id, data.id), eq(clients.organizationId, organization.id)))
        .limit(1);
      if (!existing) return { ok: false, error: "Client introuvable." };
      await db
        .update(clients)
        .set(values)
        .where(and(eq(clients.id, data.id), eq(clients.organizationId, organization.id)));
      await logActivity({
        organizationId: organization.id,
        userId: user.id,
        action: "client.updated",
        entityType: "client",
        entityId: existing.id,
        reference: existing.reference,
        summary: `Client ${data.name} modifié`,
      });
      revalidatePath("/app/clients");
      revalidatePath(`/app/clients/${data.id}`);
      return { ok: true, id: existing.id, reference: existing.reference };
    }

    const id = await db.transaction(async (tx) => {
      const reference = await allocateReference(tx, organization.id, "client");
      const [created] = await tx
        .insert(clients)
        .values({ organizationId: organization.id, reference, ...values })
        .returning({ id: clients.id, reference: clients.reference });
      return created;
    });
    await logActivity({
      organizationId: organization.id,
      userId: user.id,
      action: "client.created",
      entityType: "client",
      entityId: id.id,
      reference: id.reference,
      summary: `Client ${data.name} créé (${id.reference})`,
    });
    revalidatePath("/app/clients");
    revalidatePath("/app");
    return { ok: true, id: id.id, reference: id.reference };
  } catch (error) {
    console.error("saveClient", error);
    return { ok: false, error: "Impossible d'enregistrer le client. Réessayez." };
  }
}
