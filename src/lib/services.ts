import { and, eq, inArray, sql } from "drizzle-orm";
import type { DbOrTx } from "@/db";
import {
  cashSessions,
  clients,
  invoiceItems,
  invoices,
  payments,
  products,
  quoteItems,
  quotes,
  stockLevels,
  stockMovements,
  suppliers,
  supplierPayments,
  treasuryAccounts,
  purchaseInvoices,
  purchaseInvoiceItems,
  warehouses,
  type organizations,
} from "@/db/schema";
import { currencyDecimals, type DocType } from "./constants";
import { AppError } from "./errors";
import { computeLine, formatQuantity, todayISO } from "./money";
import { allocateReference } from "./numbering";

type Org = typeof organizations.$inferSelect;

/* ========================================================================== */
/*  CONTRÔLES D'APPARTENANCE (isolation multi-tenant)                         */
/* ========================================================================== */

/**
 * Toute référence fournie par le client (clientId, productId, treasuryAccountId…)
 * doit être vérifiée comme appartenant à l'organisation active AVANT d'être
 * utilisée. Sans ce contrôle, un identifiant valide d'une autre organisation
 * (UUID deviné ou intercepté) permettrait de lier — et donc de lire — des
 * données d'un autre locataire (IDOR / cross-tenant).
 */
async function assertClientInOrganization(conn: DbOrTx, organizationId: string, clientId: string): Promise<void> {
  const [row] = await conn
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.id, clientId), eq(clients.organizationId, organizationId)))
    .limit(1);
  if (!row) throw new AppError("Client introuvable.");
}

async function assertProductsInOrganization(
  conn: DbOrTx,
  organizationId: string,
  productIds: Array<string | null | undefined>,
): Promise<void> {
  const ids = [...new Set(productIds.filter((id): id is string => typeof id === "string" && id.length > 0))];
  if (ids.length === 0) return;
  const rows = await conn
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.organizationId, organizationId), inArray(products.id, ids)));
  if (rows.length !== ids.length) {
    throw new AppError("Un article du document est introuvable dans votre catalogue.");
  }
}

/* ========================================================================== */
/*  STOCK                                                                     */
/* ========================================================================== */

export type StockMovementInput = {
  organizationId: string;
  productId: string;
  warehouseId: string;
  /** Delta signé : positif = entrée, négatif = sortie. */
  quantity: number;
  /** Coût unitaire en unité mineure (utilisé pour les entrées). */
  unitCost?: number;
  type: "in" | "out" | "adjustment" | "inventory" | "transfer_in" | "transfer_out";
  reason?: string | null;
  sourceType?: string | null;
  sourceId?: string | null;
  sourceReference?: string | null;
  note?: string | null;
  occurredAt?: Date;
  userId?: string | null;
  allowNegative?: boolean;
};

export async function recordStockMovement(conn: DbOrTx, input: StockMovementInput) {
  const [product] = await conn
    .select()
    .from(products)
    .where(and(eq(products.id, input.productId), eq(products.organizationId, input.organizationId)))
    .limit(1);
  if (!product) throw new AppError("Produit introuvable.");

  const [warehouse] = await conn
    .select()
    .from(warehouses)
    .where(and(eq(warehouses.id, input.warehouseId), eq(warehouses.organizationId, input.organizationId)))
    .limit(1);
  if (!warehouse) throw new AppError("Dépôt introuvable.");

  const [existing] = await conn
    .select()
    .from(stockLevels)
    .where(and(eq(stockLevels.productId, input.productId), eq(stockLevels.warehouseId, input.warehouseId)))
    .limit(1);

  const currentQty = existing ? Number(existing.quantity) : 0;
  const currentAvg = existing ? Number(existing.avgCost) : 0;
  const delta = input.quantity;
  if (!Number.isFinite(delta) || delta === 0) throw new AppError("La quantité doit être différente de zéro.");

  const newQty = currentQty + delta;
  if (newQty < -0.0005 && !input.allowNegative) {
    throw new AppError(`Stock insuffisant pour « ${product.name} » : disponible ${formatQuantity(currentQty)} ${product.unit}.`);
  }

  let unitCost = input.unitCost;
  let newAvg = currentAvg;
  if (delta > 0) {
    if (unitCost === undefined || unitCost < 0) unitCost = currentAvg || product.costPrice;
    newAvg = newQty > 0 ? (currentQty * currentAvg + delta * unitCost) / newQty : unitCost;
  }
  if (unitCost === undefined) unitCost = currentAvg || product.costPrice;

  const roundedQty = Math.round(newQty * 1000) / 1000;
  const roundedAvg = Math.round(newAvg * 10000) / 10000;

  if (existing) {
    await conn
      .update(stockLevels)
      .set({ quantity: String(roundedQty), avgCost: String(roundedAvg), updatedAt: new Date() })
      .where(eq(stockLevels.id, existing.id));
  } else {
    await conn.insert(stockLevels).values({
      organizationId: input.organizationId,
      productId: input.productId,
      warehouseId: input.warehouseId,
      quantity: String(roundedQty),
      avgCost: String(roundedAvg),
    });
  }

  const reference = await allocateReference(conn, input.organizationId, "stock_movement");
  const [movement] = await conn
    .insert(stockMovements)
    .values({
      organizationId: input.organizationId,
      reference,
      productId: input.productId,
      warehouseId: input.warehouseId,
      type: input.type,
      quantity: String(Math.round(delta * 1000) / 1000),
      unitCost: String(Math.round((unitCost ?? 0) * 10000) / 10000),
      reason: input.reason ?? null,
      sourceType: input.sourceType ?? null,
      sourceId: input.sourceId ?? null,
      sourceReference: input.sourceReference ?? null,
      note: input.note ?? null,
      occurredAt: input.occurredAt ?? new Date(),
      createdBy: input.userId ?? null,
    })
    .returning();

  return { movement, level: { quantity: roundedQty, avgCost: roundedAvg } };
}

export async function getDefaultWarehouseId(conn: DbOrTx, organizationId: string): Promise<string> {
  const [row] = await conn
    .select({ id: warehouses.id })
    .from(warehouses)
    .where(and(eq(warehouses.organizationId, organizationId), eq(warehouses.archived, false)))
    .orderBy(sql`${warehouses.isDefault} desc`, warehouses.createdAt)
    .limit(1);
  if (!row) throw new AppError("Aucun dépôt actif. Créez un dépôt dans Stock.");
  return row.id;
}

/* ========================================================================== */
/*  DOCUMENTS (devis / factures)                                              */
/* ========================================================================== */

export type DocLineInput = {
  productId: string | null;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number; // unité mineure
  taxRateBp: number;
  discountPercent: number;
};

export type ComputedLine = DocLineInput & ReturnType<typeof computeLine>;

export function computeLines(lines: DocLineInput[]) {
  const computed: ComputedLine[] = lines.map((line) => {
    const quantity = Number.isFinite(line.quantity) ? line.quantity : 0;
    const unitPrice = Math.max(0, Math.round(line.unitPrice || 0));
    const taxRateBp = Math.max(0, Math.round(line.taxRateBp || 0));
    const discountPercent = Math.min(100, Math.max(0, line.discountPercent || 0));
    const base = { ...line, quantity, unitPrice, taxRateBp, discountPercent };
    return { ...base, ...computeLine(base) };
  });
  const subtotal = computed.reduce((s, l) => s + l.lineSubtotal, 0);
  const taxTotal = computed.reduce((s, l) => s + l.lineTax, 0);
  return { lines: computed, subtotal, taxTotal, total: subtotal + taxTotal };
}

function assertLines(lines: DocLineInput[]) {
  const meaningful = lines.filter((l) => l.description.trim().length > 0);
  if (meaningful.length === 0) throw new AppError("Ajoutez au moins une ligne au document.");
  for (const line of meaningful) {
    if (!(line.quantity > 0)) throw new AppError(`Quantité invalide pour « ${line.description} ».`);
  }
  return meaningful;
}

export type SaveQuoteInput = {
  id?: string;
  clientId: string;
  issueDate: string;
  validUntil?: string | null;
  currency: string;
  clientReference?: string | null;
  notes?: string | null;
  terms?: string | null;
  lines: DocLineInput[];
};

export async function saveQuote(conn: DbOrTx, organizationId: string, input: SaveQuoteInput): Promise<string> {
  const lines = assertLines(input.lines);
  const totals = computeLines(lines);
  await assertClientInOrganization(conn, organizationId, input.clientId);
  await assertProductsInOrganization(conn, organizationId, lines.map((line) => line.productId));
  let quoteId = input.id;

  if (quoteId) {
    const [existing] = await conn.select().from(quotes).where(and(eq(quotes.id, quoteId), eq(quotes.organizationId, organizationId))).limit(1);
    if (!existing) throw new AppError("Devis introuvable.");
    if (existing.status !== "draft") throw new AppError("Ce devis a déjà été émis et ne peut plus être modifié.");
    await conn
      .update(quotes)
      .set({
        clientId: input.clientId,
        issueDate: input.issueDate,
        validUntil: input.validUntil || null,
        currency: input.currency,
        clientReference: input.clientReference || null,
        notes: input.notes || null,
        terms: input.terms || null,
        subtotal: totals.subtotal,
        taxTotal: totals.taxTotal,
        total: totals.total,
        updatedAt: new Date(),
      })
      .where(and(eq(quotes.id, quoteId), eq(quotes.organizationId, organizationId)));
    await conn.delete(quoteItems).where(and(eq(quoteItems.quoteId, quoteId), eq(quoteItems.organizationId, organizationId)));
  } else {
    const [created] = await conn
      .insert(quotes)
      .values({
        organizationId,
        status: "draft",
        clientId: input.clientId,
        issueDate: input.issueDate,
        validUntil: input.validUntil || null,
        currency: input.currency,
        clientReference: input.clientReference || null,
        notes: input.notes || null,
        terms: input.terms || null,
        subtotal: totals.subtotal,
        taxTotal: totals.taxTotal,
        total: totals.total,
      })
      .returning({ id: quotes.id });
    quoteId = created.id;
  }

  await conn.insert(quoteItems).values(
    totals.lines.map((line, index) => ({
      organizationId,
      quoteId: quoteId!,
      position: index,
      productId: line.productId,
      description: line.description.trim(),
      quantity: String(line.quantity),
      unit: line.unit || "unité",
      unitPrice: line.unitPrice,
      taxRateBp: line.taxRateBp,
      discountPercent: String(line.discountPercent),
      lineSubtotal: line.lineSubtotal,
      lineTax: line.lineTax,
      lineTotal: line.lineTotal,
    })),
  );
  return quoteId!;
}

export type SaveInvoiceInput = {
  id?: string;
  clientId: string;
  issueDate: string;
  dueDate?: string | null;
  currency: string;
  clientReference?: string | null;
  notes?: string | null;
  terms?: string | null;
  lines: DocLineInput[];
};

export async function saveInvoice(conn: DbOrTx, organizationId: string, input: SaveInvoiceInput): Promise<string> {
  const lines = assertLines(input.lines);
  const totals = computeLines(lines);
  await assertClientInOrganization(conn, organizationId, input.clientId);
  await assertProductsInOrganization(conn, organizationId, lines.map((line) => line.productId));
  let invoiceId = input.id;

  if (invoiceId) {
    const [existing] = await conn.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.organizationId, organizationId))).limit(1);
    if (!existing) throw new AppError("Facture introuvable.");
    if (existing.status !== "draft") throw new AppError("Cette facture a déjà été émise et ne peut plus être modifiée.");
    await conn
      .update(invoices)
      .set({
        clientId: input.clientId,
        issueDate: input.issueDate,
        dueDate: input.dueDate || null,
        currency: input.currency,
        clientReference: input.clientReference || null,
        notes: input.notes || null,
        terms: input.terms || null,
        subtotal: totals.subtotal,
        taxTotal: totals.taxTotal,
        total: totals.total,
        updatedAt: new Date(),
      })
      .where(and(eq(invoices.id, invoiceId), eq(invoices.organizationId, organizationId)));
    await conn.delete(invoiceItems).where(and(eq(invoiceItems.invoiceId, invoiceId), eq(invoiceItems.organizationId, organizationId)));
  } else {
    const [created] = await conn
      .insert(invoices)
      .values({
        organizationId,
        type: "invoice",
        channel: "standard",
        status: "draft",
        clientId: input.clientId,
        issueDate: input.issueDate,
        dueDate: input.dueDate || null,
        currency: input.currency,
        clientReference: input.clientReference || null,
        notes: input.notes || null,
        terms: input.terms || null,
        subtotal: totals.subtotal,
        taxTotal: totals.taxTotal,
        total: totals.total,
      })
      .returning({ id: invoices.id });
    invoiceId = created.id;
  }

  await conn.insert(invoiceItems).values(
    totals.lines.map((line, index) => ({
      organizationId,
      invoiceId: invoiceId!,
      position: index,
      productId: line.productId,
      description: line.description.trim(),
      quantity: String(line.quantity),
      unit: line.unit || "unité",
      unitPrice: line.unitPrice,
      taxRateBp: line.taxRateBp,
      discountPercent: String(line.discountPercent),
      lineSubtotal: line.lineSubtotal,
      lineTax: line.lineTax,
      lineTotal: line.lineTotal,
    })),
  );
  return invoiceId!;
}

/** Émet un devis : attribue sa référence automatique et passe son statut à « envoyé ». */
export async function issueQuote(conn: DbOrTx, organizationId: string, quoteId: string): Promise<string> {
  const [quote] = await conn.select().from(quotes).where(and(eq(quotes.id, quoteId), eq(quotes.organizationId, organizationId))).limit(1);
  if (!quote) throw new AppError("Devis introuvable.");
  if (quote.reference) return quote.reference;
  const items = await conn
    .select()
    .from(quoteItems)
    .where(and(eq(quoteItems.quoteId, quoteId), eq(quoteItems.organizationId, organizationId)));
  if (items.length === 0) throw new AppError("Ajoutez au moins une ligne avant d'émettre le devis.");
  const reference = await allocateReference(conn, organizationId, "quote");
  await conn
    .update(quotes)
    .set({ reference, status: "sent", issuedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(quotes.id, quoteId), eq(quotes.organizationId, organizationId)));
  return reference;
}

export async function setQuoteStatus(conn: DbOrTx, organizationId: string, quoteId: string, status: "sent" | "accepted" | "declined"): Promise<void> {
  const [quote] = await conn.select().from(quotes).where(and(eq(quotes.id, quoteId), eq(quotes.organizationId, organizationId))).limit(1);
  if (!quote) throw new AppError("Devis introuvable.");
  if (!quote.reference) throw new AppError("Émettez d'abord le devis.");
  if (quote.status === "converted") throw new AppError("Ce devis a déjà été facturé.");
  await conn
    .update(quotes)
    .set({ status, acceptedAt: status === "accepted" ? new Date() : quote.acceptedAt, updatedAt: new Date() })
    .where(and(eq(quotes.id, quoteId), eq(quotes.organizationId, organizationId)));
}

/** Émet une facture brouillon (référence automatique + sortie de stock pour les biens stockables). */
export async function issueInvoice(
  conn: DbOrTx,
  org: Pick<Org, "id" | "baseCurrency">,
  invoiceId: string,
  opts: { docType?: DocType; warehouseId?: string; userId?: string | null; occurredAt?: Date } = {},
): Promise<string> {
  const [invoice] = await conn
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.organizationId, org.id)))
    .limit(1);
  if (!invoice) throw new AppError("Facture introuvable.");
  if (invoice.reference) return invoice.reference;
  const items = await conn
    .select()
    .from(invoiceItems)
    .where(and(eq(invoiceItems.invoiceId, invoiceId), eq(invoiceItems.organizationId, org.id)))
    .orderBy(invoiceItems.position);
  if (items.length === 0) throw new AppError("Ajoutez au moins une ligne avant d'émettre la facture.");

  const docType: DocType =
    opts.docType ?? (invoice.channel === "pos" ? "ticket" : invoice.type === "proforma" ? "proforma" : invoice.type === "credit_note" ? "credit_note" : "invoice");
  const reference = await allocateReference(conn, org.id, docType, opts.occurredAt ?? new Date());

  const warehouseId = opts.warehouseId ?? (await getDefaultWarehouseId(conn, org.id));

  for (const item of items) {
    if (!item.productId) continue;
    const [product] = await conn.select().from(products).where(and(eq(products.id, item.productId), eq(products.organizationId, org.id))).limit(1);
    if (!product || !product.trackStock) continue;
    await recordStockMovement(conn, {
      organizationId: org.id,
      productId: product.id,
      warehouseId,
      quantity: -Number(item.quantity),
      type: "out",
      reason: invoice.channel === "pos" ? "Vente comptoir" : "Vente",
      sourceType: "invoice",
      sourceId: invoice.id,
      sourceReference: reference,
      occurredAt: opts.occurredAt ?? new Date(),
      userId: opts.userId ?? null,
    });
  }

  await conn
    .update(invoices)
    .set({ reference, status: "issued", issuedAt: opts.occurredAt ?? new Date(), updatedAt: new Date() })
    .where(and(eq(invoices.id, invoiceId), eq(invoices.organizationId, org.id)));
  return reference;
}

/** Transforme un devis accepté (ou envoyé) en facture brouillon. */
export async function convertQuoteToInvoice(conn: DbOrTx, organizationId: string, quoteId: string): Promise<string> {
  const [quote] = await conn.select().from(quotes).where(and(eq(quotes.id, quoteId), eq(quotes.organizationId, organizationId))).limit(1);
  if (!quote) throw new AppError("Devis introuvable.");
  if (!quote.reference) throw new AppError("Émettez d'abord le devis avant de le convertir.");
  if (quote.status === "converted") throw new AppError("Ce devis a déjà été converti en facture.");
  if (quote.status === "declined") throw new AppError("Ce devis a été refusé.");
  const items = await conn
    .select()
    .from(quoteItems)
    .where(and(eq(quoteItems.quoteId, quoteId), eq(quoteItems.organizationId, organizationId)))
    .orderBy(quoteItems.position);
  if (items.length === 0) throw new AppError("Ce devis ne contient aucune ligne.");

  // Le client est relu dans l'organisation active : impossible de convertir un
  // devis pointant (même suite à une donnée corrompue) vers un client tiers.
  const [client] = await conn
    .select()
    .from(clients)
    .where(and(eq(clients.id, quote.clientId), eq(clients.organizationId, organizationId)))
    .limit(1);
  if (!client) throw new AppError("Client introuvable.");
  const issueDate = todayISO();
  const due = new Date(`${issueDate}T00:00:00`);
  due.setDate(due.getDate() + client.paymentTermsDays);
  const dueDate = due.toISOString().slice(0, 10);

  const [created] = await conn
    .insert(invoices)
    .values({
      organizationId,
      type: "invoice",
      channel: "standard",
      status: "draft",
      clientId: quote.clientId,
      sourceQuoteId: quote.id,
      issueDate,
      dueDate,
      currency: quote.currency,
      exchangeRate: quote.exchangeRate,
      clientReference: quote.clientReference,
      notes: quote.notes,
      terms: quote.terms,
      subtotal: quote.subtotal,
      taxTotal: quote.taxTotal,
      total: quote.total,
    })
    .returning({ id: invoices.id });

  await conn.insert(invoiceItems).values(
    items.map((item) => ({
      organizationId,
      invoiceId: created.id,
      position: item.position,
      productId: item.productId,
      description: item.description,
      quantity: item.quantity,
      unit: item.unit,
      unitPrice: item.unitPrice,
      taxRateBp: item.taxRateBp,
      discountPercent: item.discountPercent,
      lineSubtotal: item.lineSubtotal,
      lineTax: item.lineTax,
      lineTotal: item.lineTotal,
    })),
  );

  await conn
    .update(quotes)
    .set({ status: "converted", updatedAt: new Date() })
    .where(and(eq(quotes.id, quoteId), eq(quotes.organizationId, organizationId)));
  return created.id;
}

/* ========================================================================== */
/*  PAIEMENTS                                                                 */
/* ========================================================================== */

export type RecordPaymentInput = {
  invoiceId: string;
  amount: number; // mineur
  method: string;
  treasuryAccountId?: string | null;
  date?: string;
  note?: string | null;
  userId?: string | null;
  referenceDate?: Date;
};

export async function recordPayment(conn: DbOrTx, organizationId: string, input: RecordPaymentInput) {
  const [invoice] = await conn
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, input.invoiceId), eq(invoices.organizationId, organizationId)))
    .limit(1);
  if (!invoice) throw new AppError("Facture introuvable.");
  if (!invoice.reference || invoice.status === "draft") throw new AppError("Émettez la facture avant d'enregistrer un paiement.");
  if (invoice.status === "cancelled") throw new AppError("Cette facture est annulée.");
  const balance = invoice.total - invoice.amountPaid;
  if (balance <= 0) throw new AppError("Cette facture est déjà entièrement réglée.");
  const amount = Math.round(input.amount);
  if (!(amount > 0)) throw new AppError("Le montant du paiement doit être supérieur à zéro.");
  if (amount > balance) throw new AppError("Le montant dépasse le solde restant dû.");

  if (input.treasuryAccountId) {
    const [account] = await conn
      .select()
      .from(treasuryAccounts)
      .where(and(eq(treasuryAccounts.id, input.treasuryAccountId), eq(treasuryAccounts.organizationId, organizationId)))
      .limit(1);
    if (!account) throw new AppError("Compte de trésorerie introuvable.");
  }

  const reference = await allocateReference(conn, organizationId, "payment", input.referenceDate ?? new Date());
  const [payment] = await conn
    .insert(payments)
    .values({
      organizationId,
      reference,
      clientId: invoice.clientId,
      invoiceId: invoice.id,
      treasuryAccountId: input.treasuryAccountId || null,
      amount: amount,
      currency: invoice.currency,
      method: input.method || "transfer",
      date: input.date || todayISO(),
      note: input.note || null,
      createdBy: input.userId ?? null,
    })
    .returning();

  const newPaid = invoice.amountPaid + amount;
  const newStatus = newPaid >= invoice.total ? "paid" : "partial";
  await conn
    .update(invoices)
    .set({ amountPaid: newPaid, status: newStatus, updatedAt: new Date() })
    .where(and(eq(invoices.id, invoice.id), eq(invoices.organizationId, organizationId)));

  return { payment, invoiceStatus: newStatus, balance: invoice.total - newPaid };
}

/* -------------------------------------------------------------------------- */
/*  FOURNISSEURS & ACHATS                                                   */
/* -------------------------------------------------------------------------- */

/** Crée ou met à jour un fournisseur. */
export async function saveSupplier(conn: DbOrTx, organizationId: string, input: { id?: string; reference: string; name: string; contactName?: string; email?: string; phone?: string; address?: string; city?: string; countryCode?: string; taxId?: string; tradeRegister?: string; notes?: string; archived?: boolean }) {
  const { id, reference, name, ...rest } = input;
  if (id) {
    const [existing] = await conn.select().from(suppliers).where(and(eq(suppliers.id, id), eq(suppliers.organizationId, organizationId))).limit(1);
    if (!existing) throw new AppError("Fournisseur introuvable.");
    await conn.update(suppliers).set({ reference, name, ...rest, updatedAt: new Date() }).where(and(eq(suppliers.id, id), eq(suppliers.organizationId, organizationId)));
    return id;
  } else {
    const [created] = await conn.insert(suppliers).values({ organizationId, reference, name, ...rest }).returning({ id: suppliers.id });
    return created.id;
  }
}

export type SavePurchaseInvoiceInput = {
  id?: string;
  supplierId: string;
  issueDate: string;
  dueDate?: string | null;
  currency: string;
  notes?: string | null;
  lines: DocLineInput[];
};

/** Crée ou met à jour une facture fournisseur (brouillon). */
export async function savePurchaseInvoice(conn: DbOrTx, organizationId: string, input: SavePurchaseInvoiceInput): Promise<string> {
  const lines = assertLines(input.lines);
  const totals = computeLines(lines);
  await assertClientInOrganization(conn, organizationId, input.supplierId);
  let invoiceId = input.id;

  if (invoiceId) {
    const [existing] = await conn.select().from(purchaseInvoices).where(and(eq(purchaseInvoices.id, invoiceId), eq(purchaseInvoices.organizationId, organizationId))).limit(1);
    if (!existing) throw new AppError("Facture fournisseur introuvable.");
    if (existing.status !== "draft") throw new AppError("Cette facture a déjà été émise et ne peut plus être modifiée.");
    await conn.update(purchaseInvoices).set({ supplierId: input.supplierId, issueDate: input.issueDate, dueDate: input.dueDate || null, currency: input.currency, notes: input.notes || null, subtotal: totals.subtotal, taxTotal: totals.taxTotal, total: totals.total, updatedAt: new Date() }).where(and(eq(purchaseInvoices.id, invoiceId), eq(purchaseInvoices.organizationId, organizationId)));
    await conn.delete(purchaseInvoiceItems).where(and(eq(purchaseInvoiceItems.purchaseInvoiceId, invoiceId), eq(purchaseInvoiceItems.organizationId, organizationId)));
  } else {
    const [created] = await conn.insert(purchaseInvoices).values({ organizationId, status: "draft", supplierId: input.supplierId, issueDate: input.issueDate, dueDate: input.dueDate || null, currency: input.currency, notes: input.notes || null, subtotal: totals.subtotal, taxTotal: totals.taxTotal, total: totals.total }).returning({ id: purchaseInvoices.id });
    invoiceId = created.id;
  }

  await conn.insert(purchaseInvoiceItems).values(
    totals.lines.map((line, index) => ({
      organizationId,
      purchaseInvoiceId: invoiceId!,
      position: index,
      productId: line.productId,
      description: line.description.trim(),
      quantity: String(line.quantity),
      unit: line.unit || "unité",
      unitPrice: line.unitPrice,
      taxRateBp: line.taxRateBp,
      discountPercent: String(line.discountPercent),
      lineSubtotal: line.lineSubtotal,
      lineTax: line.lineTax,
      lineTotal: line.lineTotal,
    })),
  );
  return invoiceId!;
}

/** Émet une facture fournisseur : référence + mise à jour du stock (entrée). */
export async function issuePurchaseInvoice(conn: DbOrTx, organizationId: string, invoiceId: string, opts: { warehouseId?: string; userId?: string | null; occurredAt?: Date } = {}): Promise<string> {
  const [invoice] = await conn.select().from(purchaseInvoices).where(and(eq(purchaseInvoices.id, invoiceId), eq(purchaseInvoices.organizationId, organizationId))).limit(1);
  if (!invoice) throw new AppError("Facture fournisseur introuvable.");
  if (invoice.reference) return invoice.reference;
  const items = await conn.select().from(purchaseInvoiceItems).where(and(eq(purchaseInvoiceItems.purchaseInvoiceId, invoiceId), eq(purchaseInvoiceItems.organizationId, organizationId))).orderBy(purchaseInvoiceItems.position);
  if (items.length === 0) throw new AppError("Ajoutez au moins une ligne avant d'émettre la facture fournisseur.");
  const reference = await allocateReference(conn, organizationId, "purchase_invoice", opts.occurredAt ?? new Date());
  const warehouseId = opts.warehouseId ?? (await getDefaultWarehouseId(conn, organizationId));

  for (const item of items) {
    if (!item.productId) continue;
    const [product] = await conn.select().from(products).where(and(eq(products.id, item.productId), eq(products.organizationId, organizationId))).limit(1);
    if (!product || !product.trackStock) continue;
    await recordStockMovement(conn, {
      organizationId,
      productId: product.id,
      warehouseId,
      quantity: Number(item.quantity),
      type: "in",
      reason: "Achat fournisseur",
      sourceType: "purchase_invoice",
      sourceId: invoice.id,
      sourceReference: reference,
      occurredAt: opts.occurredAt ?? new Date(),
      userId: opts.userId ?? null,
    });
  }

  await conn.update(purchaseInvoices).set({ reference, status: "issued", issuedAt: opts.occurredAt ?? new Date(), updatedAt: new Date() }).where(and(eq(purchaseInvoices.id, invoiceId), eq(purchaseInvoices.organizationId, organizationId)));
  return reference;
}

/** Enregistre un paiement fournisseur sur une facture fournisseur. */
export async function recordSupplierPayment(conn: DbOrTx, organizationId: string, input: { purchaseInvoiceId: string; amount: number; method?: string; treasuryAccountId?: string | null; date?: string; note?: string | null; userId?: string | null; referenceDate?: Date }) {
  const [invoice] = await conn.select().from(purchaseInvoices).where(and(eq(purchaseInvoices.id, input.purchaseInvoiceId), eq(purchaseInvoices.organizationId, organizationId))).limit(1);
  if (!invoice) throw new AppError("Facture fournisseur introuvable.");
  if (!invoice.reference || invoice.status === "draft") throw new AppError("Émettez la facture avant d'enregistrer un paiement.");
  if (invoice.status === "cancelled") throw new AppError("Cette facture est annulée.");
  const balance = invoice.total - invoice.amountPaid;
  if (balance <= 0) throw new AppError("Cette facture est déjà entièrement réglée.");
  const amount = Math.round(input.amount);
  if (!(amount > 0)) throw new AppError("Le montant du paiement doit être supérieur à zéro.");
  if (amount > balance) throw new AppError("Le montant dépasse le solde restant dû.");

  if (input.treasuryAccountId) {
    const [account] = await conn.select().from(treasuryAccounts).where(and(eq(treasuryAccounts.id, input.treasuryAccountId), eq(treasuryAccounts.organizationId, organizationId))).limit(1);
    if (!account) throw new AppError("Compte de trésorerie introuvable.");
  }

  const reference = await allocateReference(conn, organizationId, "supplier_payment", input.referenceDate ?? new Date());
  const [payment] = await conn.insert(supplierPayments).values({
    organizationId,
    reference,
    supplierId: invoice.supplierId,
    purchaseInvoiceId: invoice.id,
    treasuryAccountId: input.treasuryAccountId || null,
    amount,
    currency: invoice.currency,
    method: input.method || "transfer",
    date: input.date || todayISO(),
    note: input.note || null,
    createdBy: input.userId ?? null,
  }).returning();

  const newPaid = invoice.amountPaid + amount;
  const newStatus = newPaid >= invoice.total ? "paid" : "partial";
  await conn.update(purchaseInvoices).set({ amountPaid: newPaid, status: newStatus, updatedAt: new Date() }).where(and(eq(purchaseInvoices.id, invoice.id), eq(purchaseInvoices.organizationId, organizationId)));

  return { payment, invoiceStatus: newStatus, balance: invoice.total - newPaid };
}

/* ========================================================================== */
/*  CAISSE / POS                                                              */
/* ========================================================================== */

export async function openCashSession(
  conn: DbOrTx,
  org: Pick<Org, "id" | "baseCurrency">,
  input: { treasuryAccountId: string; openingFloat: number; userId?: string | null },
) {
  const [account] = await conn
    .select()
    .from(treasuryAccounts)
    .where(and(eq(treasuryAccounts.id, input.treasuryAccountId), eq(treasuryAccounts.organizationId, org.id)))
    .limit(1);
  if (!account) throw new AppError("Caisse introuvable.");
  if (account.type !== "cash") throw new AppError("Choisissez une caisse (espèces) pour ouvrir une session.");
  const [already] = await conn
    .select()
    .from(cashSessions)
    .where(
      and(
        eq(cashSessions.organizationId, org.id),
        eq(cashSessions.treasuryAccountId, input.treasuryAccountId),
        eq(cashSessions.status, "open"),
      ),
    )
    .limit(1);
  if (already) throw new AppError("Une session est déjà ouverte sur cette caisse.");
  let openingFloat = input.openingFloat;
  if (Number(account.openingBalance) > 0) {
    openingFloat = Number(account.openingBalance);
    await conn
      .update(treasuryAccounts)
      .set({ openingBalance: 0 })
      .where(and(eq(treasuryAccounts.id, input.treasuryAccountId), eq(treasuryAccounts.organizationId, org.id)));
  }
  const reference = await allocateReference(conn, org.id, "cash_session");
  const [session] = await conn
    .insert(cashSessions)
    .values({
      organizationId: org.id,
      treasuryAccountId: input.treasuryAccountId,
      reference,
      status: "open",
      openingFloat: Math.round(openingFloat),
      openedBy: input.userId ?? null,
    })
    .returning();
  return session;
}

export async function closeCashSession(
  conn: DbOrTx,
  organizationId: string,
  input: {
    sessionId: string;
    countedAmount: number;
    note?: string | null;
    userId?: string | null;
    /** Réservé aux rôles habilités (superviseur, admin, propriétaire). */
    allowAnyOpener?: boolean;
  },
) {
  const [session] = await conn
    .select()
    .from(cashSessions)
    .where(and(eq(cashSessions.id, input.sessionId), eq(cashSessions.organizationId, organizationId)))
    .limit(1);
  if (!session) throw new AppError("Session de caisse introuvable.");
  if (session.status !== "open") throw new AppError("Cette session est déjà clôturée.");
  // Un caissier ne peut clôturer que la session qu'il a lui-même ouverte :
  // sinon il pourrait fermer la caisse d'un collègue en cours de service.
  if (!input.allowAnyOpener && session.openedBy && session.openedBy !== (input.userId ?? null)) {
    throw new AppError("Seul l'utilisateur qui a ouvert cette session (ou un superviseur) peut la clôturer.");
  }

  const cashPaid = await conn
    .select({ total: sql<string>`coalesce(sum(${payments.amount}), 0)` })
    .from(payments)
    .where(
      and(
        eq(payments.organizationId, organizationId),
        eq(payments.treasuryAccountId, session.treasuryAccountId),
        eq(payments.method, "cash"),
        sql`${payments.createdAt} >= ${session.openedAt.toISOString()}`,
      ),
    );
  const expected = session.openingFloat + Number(cashPaid[0]?.total ?? 0);
  const counted = Math.round(input.countedAmount);
  const difference = counted - expected;

  await conn
    .update(cashSessions)
    .set({
      status: "closed",
      expectedAmount: expected,
      countedAmount: counted,
      difference,
      note: input.note || null,
      closedAt: new Date(),
      closedBy: input.userId ?? null,
    })
    .where(eq(cashSessions.id, session.id));
  return { expected, counted, difference };
}

export type PosLineInput = { productId: string; quantity: number };

export async function createPosSale(
  conn: DbOrTx,
  org: Pick<Org, "id" | "baseCurrency">,
  input: {
    sessionId: string;
    clientId?: string | null;
    lines: PosLineInput[];
    paymentMethod: "cash" | "mobile_money" | "card";
    amountReceived: number;
    userId?: string | null;
    warehouseId?: string;
  },
) {
  const [session] = await conn
    .select()
    .from(cashSessions)
    .where(and(eq(cashSessions.id, input.sessionId), eq(cashSessions.organizationId, org.id)))
    .limit(1);
  if (!session || session.status !== "open") throw new AppError("Aucune session de caisse ouverte.");
  if (input.lines.length === 0) throw new AppError("Le panier est vide.");
  if (input.lines.length > 200) throw new AppError("Le panier contient trop de lignes.");

  // Un client tiers ne doit jamais pouvoir être rattaché à un ticket (IDOR).
  let clientId = input.clientId || null;
  if (clientId) await assertClientInOrganization(conn, org.id, clientId);
  if (!clientId) {
    const [walkIn] = await conn
      .select()
      .from(clients)
      .where(and(eq(clients.organizationId, org.id), eq(clients.name, "Client comptoir")))
      .limit(1);
    if (walkIn) clientId = walkIn.id;
    else {
      const reference = await allocateReference(conn, org.id, "client");
      const [created] = await conn
        .insert(clients)
        .values({
          organizationId: org.id,
          reference,
          type: "individual",
          name: "Client comptoir",
          currency: org.baseCurrency,
          paymentTermsDays: 0,
        })
        .returning({ id: clients.id });
      clientId = created.id;
    }
  }

  const docLines: DocLineInput[] = [];
  for (const line of input.lines) {
    const [product] = await conn
      .select()
      .from(products)
      .where(and(eq(products.id, line.productId), eq(products.organizationId, org.id)))
      .limit(1);
    if (!product) throw new AppError("Produit introuvable dans le panier.");
    if (!Number.isFinite(line.quantity) || !(line.quantity > 0) || line.quantity > 1_000_000) {
      throw new AppError("Quantité invalide.");
    }
    docLines.push({
      productId: product.id,
      description: product.name,
      quantity: line.quantity,
      unit: product.unit,
      unitPrice: product.salePrice,
      taxRateBp: product.taxRateBp,
      discountPercent: 0,
    });
  }
  const totals = computeLines(docLines);
  // Vérifié AVANT d'émettre le ticket (numérotation, stock) pour échouer proprement
  // même si le service est appelé hors transaction.
  if (input.paymentMethod === "cash" && input.amountReceived < totals.total) {
    throw new AppError("Le montant reçu est inférieur au total à encaisser.");
  }
  const paidAmount = totals.total;
  const today = todayISO();

  const [invoice] = await conn
    .insert(invoices)
    .values({
      organizationId: org.id,
      type: "invoice",
      channel: "pos",
      status: "draft",
      clientId: clientId!,
      issueDate: today,
      dueDate: today,
      currency: org.baseCurrency,
      subtotal: totals.subtotal,
      taxTotal: totals.taxTotal,
      total: totals.total,
    })
    .returning();

  await conn.insert(invoiceItems).values(
    totals.lines.map((line, index) => ({
      organizationId: org.id,
      invoiceId: invoice.id,
      position: index,
      productId: line.productId,
      description: line.description,
      quantity: String(line.quantity),
      unit: line.unit,
      unitPrice: line.unitPrice,
      taxRateBp: line.taxRateBp,
      discountPercent: "0",
      lineSubtotal: line.lineSubtotal,
      lineTax: line.lineTax,
      lineTotal: line.lineTotal,
    })),
  );

  const reference = await issueInvoice(conn, org, invoice.id, {
    docType: "ticket",
    warehouseId: input.warehouseId,
    userId: input.userId ?? null,
  });

  const paymentRef = await allocateReference(conn, org.id, "payment");
  await conn.insert(payments).values({
    organizationId: org.id,
    reference: paymentRef,
    clientId: clientId!,
    invoiceId: invoice.id,
    treasuryAccountId: session.treasuryAccountId,
    amount: paidAmount,
    currency: org.baseCurrency,
    method: input.paymentMethod,
    date: today,
    createdBy: input.userId ?? null,
  });

  await conn
    .update(invoices)
    .set({ amountPaid: paidAmount, status: "paid", updatedAt: new Date() })
    .where(and(eq(invoices.id, invoice.id), eq(invoices.organizationId, org.id)));

  return {
    invoiceId: invoice.id,
    reference,
    total: totals.total,
    paid: paidAmount,
    change: input.paymentMethod === "cash" ? Math.round(input.amountReceived - totals.total) : 0,
  };
}

export function parseQuantity(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function unitPriceToMajor(minor: number, currency: string): number {
  return minor / 10 ** currencyDecimals(currency);
}
