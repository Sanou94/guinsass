import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { isUuid } from "@/lib/utils";
import { suppliers, purchaseInvoices, purchaseInvoiceItems, products } from "@/db/schema";

/** Retourne le fournisseur avec ses informations de base ou null si introuvable ou hors organisation */
export async function getSupplierDetail(organizationId: string, supplierId: string) {
  if (!isUuid(supplierId)) return null;
  const [supplier] = await db
    .select()
    .from(suppliers)
    .where(and(eq(suppliers.id, supplierId), eq(suppliers.organizationId, organizationId)))
    .limit(1);
  return supplier ?? null;
}

/** Détails d'une facture fournisseur, incluant les lignes et le fournisseur */
export async function getPurchaseInvoiceDetail(organizationId: string, invoiceId: string) {
  if (!isUuid(invoiceId)) return null;
  const [invoice] = await db
    .select()
    .from(purchaseInvoices)
    .where(and(eq(purchaseInvoices.id, invoiceId), eq(purchaseInvoices.organizationId, organizationId)))
    .limit(1);
  if (!invoice) return null;
  const [items, supplier] = await Promise.all([
    db
      .select()
      .from(purchaseInvoiceItems)
      .where(and(eq(purchaseInvoiceItems.purchaseInvoiceId, invoiceId), eq(purchaseInvoiceItems.organizationId, organizationId)))
      .orderBy(purchaseInvoiceItems.position),
    db
      .select()
      .from(suppliers)
      .where(and(eq(suppliers.id, invoice.supplierId), eq(suppliers.organizationId, organizationId)))
      .limit(1),
  ]);
  return { invoice, items, supplier: supplier[0] ?? null };
}
