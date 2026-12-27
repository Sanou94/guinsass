"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, dbReady } from "@/db";
import { products } from "@/db/schema";
import type { ActionResult, ProductInput } from "@/lib/action-types";
import { logActivity, requireAuth } from "@/lib/auth";
import { allocateReference } from "@/lib/numbering";
import { can, FORBIDDEN } from "@/lib/permissions";

const productSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Le nom du produit est obligatoire.").max(160),
  description: z.string().trim().max(1000).optional(),
  type: z.enum(["service", "stockable", "consumable"]),
  unit: z.string().trim().min(1, "L'unité est obligatoire.").max(30),
  salePrice: z.number().int().min(0).max(1_000_000_000_000),
  costPrice: z.number().int().min(0).max(1_000_000_000_000),
  taxRateBp: z.number().int().min(0).max(5000),
  trackStock: z.boolean(),
  reorderPoint: z.number().min(0).max(1_000_000),
  barcode: z.string().trim().max(60).optional(),
});

export async function saveProduct(input: ProductInput): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "products:manage")) return FORBIDDEN;
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Vérifiez les informations." };
  const data = parsed.data;
  const trackStock = data.type === "stockable" ? true : data.trackStock;

  await dbReady;
  try {
    const values = {
      name: data.name,
      description: data.description || null,
      type: data.type,
      unit: data.unit,
      salePrice: data.salePrice,
      costPrice: data.costPrice,
      taxRateBp: data.taxRateBp,
      trackStock,
      reorderPoint: String(Math.round(data.reorderPoint * 1000) / 1000),
      barcode: data.barcode || null,
      updatedAt: new Date(),
    };

    if (data.id) {
      const [existing] = await db
        .select({ id: products.id, reference: products.reference })
        .from(products)
        .where(and(eq(products.id, data.id), eq(products.organizationId, organization.id)))
        .limit(1);
      if (!existing) return { ok: false, error: "Produit introuvable." };
      await db
        .update(products)
        .set(values)
        .where(and(eq(products.id, data.id), eq(products.organizationId, organization.id)));
      await logActivity({
        organizationId: organization.id,
        userId: user.id,
        action: "product.updated",
        entityType: "product",
        entityId: existing.id,
        reference: existing.reference,
        summary: `Article ${data.name} modifié`,
      });
      revalidatePath("/app/produits");
      revalidatePath("/app/stock");
      return { ok: true, id: existing.id, reference: existing.reference };
    }

    const created = await db.transaction(async (tx) => {
      const reference = await allocateReference(tx, organization.id, "product");
      const [row] = await tx
        .insert(products)
        .values({ organizationId: organization.id, reference, ...values })
        .returning({ id: products.id, reference: products.reference });
      return row;
    });
    await logActivity({
      organizationId: organization.id,
      userId: user.id,
      action: "product.created",
      entityType: "product",
      entityId: created.id,
      reference: created.reference,
      summary: `Article ${data.name} créé (${created.reference})`,
    });
    revalidatePath("/app/produits");
    revalidatePath("/app/stock");
    return { ok: true, id: created.id, reference: created.reference };
  } catch (error) {
    console.error("saveProduct", error);
    return { ok: false, error: "Impossible d'enregistrer le produit. Réessayez." };
  }
}
