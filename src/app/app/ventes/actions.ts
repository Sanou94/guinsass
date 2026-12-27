"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, dbReady } from "@/db";
import type {
  ActionResult,
  PaymentPayload,
  PosSalePayload,
  SaveInvoicePayload,
  SaveQuotePayload,
  StockMovementPayload,
  TreasuryAccountInput,
  WarehouseInput,
} from "@/lib/action-types";
import { logActivity, requireAuth } from "@/lib/auth";
import { CURRENCIES, PAYMENT_METHODS } from "@/lib/constants";
import { AppError, userMessage } from "@/lib/errors";
import { todayISO } from "@/lib/money";
import { allocateReference } from "@/lib/numbering";
import { can, FORBIDDEN } from "@/lib/permissions";
import { isUuid } from "@/lib/utils";
import {
  closeCashSession,
  convertQuoteToInvoice,
  createPosSale,
  issueInvoice,
  issueQuote,
  openCashSession,
  recordPayment,
  recordStockMovement,
  saveInvoice,
  saveQuote,
  setQuoteStatus,
  type DocLineInput,
} from "@/lib/services";
import { and, eq } from "drizzle-orm";
import { products, stockLevels, treasuryAccounts } from "@/db/schema";

/* ------------------------------ Validation ------------------------------- */

const lineSchema = z.object({
  productId: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1).max(400),
  quantity: z.number().positive().max(1_000_000),
  unit: z.string().trim().max(30),
  unitPrice: z.number().int().min(0),
  taxRateBp: z.number().int().min(0).max(5000),
  discountPercent: z.number().min(0).max(100),
});
const linesSchema = z.array(lineSchema).min(1, "Ajoutez au moins une ligne.").max(200);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.");

function toDocLines(lines: z.infer<typeof linesSchema>): DocLineInput[] {
  return lines.map((l) => ({ ...l, productId: l.productId ?? null }));
}

function normalizeLines(lines: unknown): DocLineInput[] {
  if (!Array.isArray(lines)) return [];
  return lines.map((raw): DocLineInput => {
    const l = raw as Record<string, unknown>;
    return {
      productId: typeof l.productId === "string" && l.productId.length > 0 ? l.productId : null,
      description: String(l.description ?? ""),
      quantity: Number(l.quantity) || 0,
      unit: String(l.unit ?? "unité"),
      unitPrice: Math.round(Number(l.unitPrice) || 0),
      taxRateBp: Math.round(Number(l.taxRateBp) || 0),
      discountPercent: Number(l.discountPercent) || 0,
    };
  });
}

function revalidateSales() {
  revalidatePath("/app");
  revalidatePath("/app/devis");
  revalidatePath("/app/factures");
  revalidatePath("/app/clients");
  revalidatePath("/app/finance");
  revalidatePath("/app/stock");
  revalidatePath("/app/caisse");
}

/* --------------------------------- Devis --------------------------------- */

export async function saveQuoteAction(payload: SaveQuotePayload): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "sales:manage")) return FORBIDDEN;
  const parsed = z
    .object({
      id: z.string().uuid().optional(),
      clientId: z.string().uuid("Choisissez un client."),
      issueDate: dateSchema,
      validUntil: dateSchema.optional().or(z.literal("")),
      currency: z.string().refine((c) => Boolean(CURRENCIES[c]), "Devise invalide."),
      clientReference: z.string().max(80).optional(),
      notes: z.string().max(2000).optional(),
      terms: z.string().max(2000).optional(),
    })
    .safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Informations invalides." };
  const linesParsed = linesSchema.safeParse(normalizeLines(payload.lines));
  if (!linesParsed.success) return { ok: false, error: linesParsed.error.issues[0]?.message ?? "Lignes invalides." };

  try {
    await dbReady;
    const id = await db.transaction(async (tx) =>
      saveQuote(tx, organization.id, {
        id: parsed.data.id,
        clientId: parsed.data.clientId,
        issueDate: parsed.data.issueDate,
        validUntil: parsed.data.validUntil || null,
        currency: parsed.data.currency,
        clientReference: parsed.data.clientReference || null,
        notes: parsed.data.notes || null,
        terms: parsed.data.terms || null,
        lines: toDocLines(linesParsed.data),
      }),
    );
    revalidateSales();
    if (!parsed.data.id) {
      await logActivity({ organizationId: organization.id, userId: user.id, action: "quote.created", entityType: "quote", entityId: id, summary: "Nouveau devis brouillon créé" });
    }
    return { ok: true, id };
  } catch (error) {
    return { ok: false, error: userMessage(error, "Impossible d'enregistrer le devis.", "saveQuoteAction") };
  }
}

export async function issueQuoteAction(quoteId: string): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "sales:manage")) return FORBIDDEN;
  if (!isUuid(quoteId)) return { ok: false, error: "Devis introuvable." };
  try {
    await dbReady;
    const reference = await db.transaction(async (tx) => issueQuote(tx, organization.id, quoteId));
    await logActivity({ organizationId: organization.id, userId: user.id, action: "quote.issued", entityType: "quote", entityId: quoteId, reference, summary: `Devis ${reference} émis` });
    revalidateSales();
    return { ok: true, reference };
  } catch (error) {
    return { ok: false, error: userMessage(error, "Impossible d'émettre le devis.", "issueQuoteAction") };
  }
}

export async function setQuoteStatusAction(quoteId: string, status: "sent" | "accepted" | "declined"): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "sales:manage")) return FORBIDDEN;
  if (!isUuid(quoteId)) return { ok: false, error: "Devis introuvable." };
  const parsed = z.enum(["sent", "accepted", "declined"]).safeParse(status);
  if (!parsed.success) return { ok: false, error: "Statut invalide." };
  try {
    await dbReady;
    await db.transaction(async (tx) => setQuoteStatus(tx, organization.id, quoteId, parsed.data));
    const label = parsed.data === "accepted" ? "accepté" : parsed.data === "declined" ? "refusé" : "marqué envoyé";
    await logActivity({ organizationId: organization.id, userId: user.id, action: `quote.${parsed.data}`, entityType: "quote", entityId: quoteId, summary: `Devis ${label}` });
    revalidateSales();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: userMessage(error, "Impossible de modifier le statut du devis.", "setQuoteStatusAction") };
  }
}

export async function convertQuoteAction(quoteId: string): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "sales:manage")) return FORBIDDEN;
  if (!isUuid(quoteId)) return { ok: false, error: "Devis introuvable." };
  try {
    await dbReady;
    const invoiceId = await db.transaction(async (tx) => convertQuoteToInvoice(tx, organization.id, quoteId));
    await logActivity({ organizationId: organization.id, userId: user.id, action: "quote.converted", entityType: "quote", entityId: quoteId, summary: "Devis converti en facture brouillon" });
    revalidateSales();
    return { ok: true, id: invoiceId };
  } catch (error) {
    return { ok: false, error: userMessage(error, "Impossible de convertir le devis.", "convertQuoteAction") };
  }
}

/* -------------------------------- Factures ------------------------------- */

export async function saveInvoiceAction(payload: SaveInvoicePayload): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "sales:manage")) return FORBIDDEN;
  const parsed = z
    .object({
      id: z.string().uuid().optional(),
      clientId: z.string().uuid("Choisissez un client."),
      issueDate: dateSchema,
      dueDate: dateSchema.optional().or(z.literal("")),
      currency: z.string().refine((c) => Boolean(CURRENCIES[c]), "Devise invalide."),
      clientReference: z.string().max(80).optional(),
      notes: z.string().max(2000).optional(),
      terms: z.string().max(2000).optional(),
    })
    .safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Informations invalides." };
  const linesParsed = linesSchema.safeParse(normalizeLines(payload.lines));
  if (!linesParsed.success) return { ok: false, error: linesParsed.error.issues[0]?.message ?? "Lignes invalides." };

  try {
    await dbReady;
    const id = await db.transaction(async (tx) =>
      saveInvoice(tx, organization.id, {
        id: parsed.data.id,
        clientId: parsed.data.clientId,
        issueDate: parsed.data.issueDate,
        dueDate: parsed.data.dueDate || null,
        currency: parsed.data.currency,
        clientReference: parsed.data.clientReference || null,
        notes: parsed.data.notes || null,
        terms: parsed.data.terms || null,
        lines: toDocLines(linesParsed.data),
      }),
    );
    revalidateSales();
    if (!parsed.data.id) {
      await logActivity({ organizationId: organization.id, userId: user.id, action: "invoice.created", entityType: "invoice", entityId: id, summary: "Nouvelle facture brouillon créée" });
    }
    return { ok: true, id };
  } catch (error) {
    return { ok: false, error: userMessage(error, "Impossible d'enregistrer la facture.", "saveInvoiceAction") };
  }
}

export async function issueInvoiceAction(invoiceId: string): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "sales:manage")) return FORBIDDEN;
  if (!isUuid(invoiceId)) return { ok: false, error: "Facture introuvable." };
  try {
    await dbReady;
    const reference = await db.transaction(async (tx) => issueInvoice(tx, organization, invoiceId, { userId: user.id }));
    await logActivity({ organizationId: organization.id, userId: user.id, action: "invoice.issued", entityType: "invoice", entityId: invoiceId, reference, summary: `Facture ${reference} émise` });
    revalidateSales();
    return { ok: true, reference };
  } catch (error) {
    return { ok: false, error: userMessage(error, "Impossible d'émettre la facture.", "issueInvoiceAction") };
  }
}

export async function recordPaymentAction(payload: PaymentPayload): Promise<ActionResult & { status?: string; balance?: number; amountPaid?: number }> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "payments:record")) return FORBIDDEN;
  const parsed = z
    .object({
      invoiceId: z.string().uuid("Facture invalide."),
      amount: z.number().int().positive("Le montant doit être supérieur à zéro."),
      method: z.string().refine((m) => Boolean(PAYMENT_METHODS[m]), "Mode de paiement invalide."),
      treasuryAccountId: z.string().uuid().nullable().optional(),
      date: dateSchema,
      note: z.string().max(500).optional(),
    })
    .safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Informations invalides." };

  try {
    await dbReady;
    const result = await db.transaction(async (tx) =>
      recordPayment(tx, organization.id, {
        invoiceId: parsed.data.invoiceId,
        amount: parsed.data.amount,
        method: parsed.data.method,
        treasuryAccountId: parsed.data.treasuryAccountId || null,
        date: parsed.data.date,
        note: parsed.data.note || null,
        userId: user.id,
      }),
    );
    await logActivity({
      organizationId: organization.id,
      userId: user.id,
      action: "payment.recorded",
      entityType: "invoice",
      entityId: parsed.data.invoiceId,
      reference: result.payment.reference,
      summary: `Règlement ${result.payment.reference} enregistré`,
    });
    revalidateSales();
    return {
      ok: true,
      reference: result.payment.reference,
      status: result.invoiceStatus,
      balance: result.balance,
      amountPaid: result.payment.amount,
    };
  } catch (error) {
    return { ok: false, error: userMessage(error, "Impossible d'enregistrer le paiement.", "recordPaymentAction") };
  }
}

/* ---------------------------------- Stock -------------------------------- */

export async function createWarehouseAction(input: WarehouseInput): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "stock:manage")) return FORBIDDEN;
  const parsed = z.object({ name: z.string().trim().min(1, "Le nom du dépôt est obligatoire.").max(100), address: z.string().trim().max(240).optional() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Informations invalides." };
  try {
    await dbReady;
    const created = await db.transaction(async (tx) => {
      const { warehouses } = await import("@/db/schema");
      const reference = await allocateReference(tx, organization.id, "warehouse");
      const [row] = await tx
        .insert(warehouses)
        .values({ organizationId: organization.id, reference, name: parsed.data.name, address: parsed.data.address || null })
        .returning({ id: warehouses.id, reference: warehouses.reference });
      return row;
    });
    await logActivity({ organizationId: organization.id, userId: user.id, action: "warehouse.created", entityType: "warehouse", entityId: created.id, reference: created.reference, summary: `Dépôt ${parsed.data.name} créé (${created.reference})` });
    revalidateSales();
    revalidatePath("/app/parametres");
    return { ok: true, id: created.id, reference: created.reference };
  } catch (error) {
    console.error("createWarehouseAction", error);
    return { ok: false, error: "Impossible de créer le dépôt." };
  }
}

export async function recordStockMovementAction(payload: StockMovementPayload): Promise<ActionResult & { message?: string }> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "stock:manage")) return FORBIDDEN;
  const parsed = z
    .object({
      productId: z.string().uuid("Choisissez un produit."),
      warehouseId: z.string().uuid("Choisissez un dépôt."),
      type: z.enum(["in", "out", "adjustment"]),
      quantity: z.number().finite().min(-1_000_000).max(1_000_000),
      unitCost: z.number().int().min(0).optional(),
      reason: z.string().max(120).optional(),
      note: z.string().max(500).optional(),
    })
    .safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Informations invalides." };
  const data = parsed.data;

  try {
    await dbReady;
    const message = await db.transaction(async (tx) => {
      const [product] = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, data.productId), eq(products.organizationId, organization.id)))
        .limit(1);
      if (!product) throw new AppError("Produit introuvable.");
      if (!product.trackStock) throw new AppError("Ce produit n'est pas soumis au suivi de stock.");

      if (data.type === "adjustment") {
        if (data.quantity < 0) throw new AppError("La quantité comptée ne peut pas être négative.");
        const [level] = await tx
          .select()
          .from(stockLevels)
          .where(and(eq(stockLevels.productId, data.productId), eq(stockLevels.warehouseId, data.warehouseId)))
          .limit(1);
        const current = level ? Number(level.quantity) : 0;
        const delta = Math.round((data.quantity - current) * 1000) / 1000;
        if (delta === 0) return "Aucun écart : le stock est déjà à jour.";
        const result = await recordStockMovement(tx, {
          organizationId: organization.id,
          productId: data.productId,
          warehouseId: data.warehouseId,
          quantity: delta,
          unitCost: Number(level?.avgCost ?? product.costPrice),
          type: "inventory",
          reason: data.reason || "Ajustement d'inventaire",
          sourceType: "inventory",
          note: data.note || null,
          userId: user.id,
        });
        return `Stock ajusté : ${delta > 0 ? "+" : ""}${delta} ${product.unit} · ${result.movement.reference}`;
      }

      const qty = Math.abs(data.quantity);
      if (qty <= 0) throw new AppError("La quantité doit être supérieure à zéro.");
      const delta = data.type === "in" ? qty : -qty;
      const result = await recordStockMovement(tx, {
        organizationId: organization.id,
        productId: data.productId,
        warehouseId: data.warehouseId,
        quantity: delta,
        unitCost: data.type === "in" ? (data.unitCost ?? product.costPrice) : undefined,
        type: data.type,
        reason: data.reason || (data.type === "in" ? "Entrée de stock" : "Sortie de stock"),
        sourceType: "manual",
        note: data.note || null,
        userId: user.id,
      });
      return `${data.type === "in" ? "Entrée" : "Sortie"} enregistrée · ${result.movement.reference}`;
    });
    await logActivity({ organizationId: organization.id, userId: user.id, action: "stock.movement", entityType: "product", entityId: data.productId, summary: message });
    revalidateSales();
    revalidatePath("/app/produits");
    return { ok: true, message };
  } catch (error) {
    return { ok: false, error: userMessage(error, "Impossible d'enregistrer le mouvement.", "recordStockMovementAction") };
  }
}

/* --------------------------------- Caisse -------------------------------- */

export async function openCashSessionAction(input: { treasuryAccountId: string; openingFloat: number }): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "cash:operate")) return FORBIDDEN;
  const parsed = z
    .object({ treasuryAccountId: z.string().uuid("Choisissez une caisse."), openingFloat: z.number().int().min(0).max(1_000_000_000_000) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Informations invalides." };
  try {
    await dbReady;
    const session = await db.transaction(async (tx) =>
      openCashSession(tx, organization, { treasuryAccountId: parsed.data.treasuryAccountId, openingFloat: parsed.data.openingFloat, userId: user.id }),
    );
    await logActivity({ organizationId: organization.id, userId: user.id, action: "cash.opened", entityType: "cash_session", entityId: session.id, reference: session.reference, summary: `Session de caisse ${session.reference} ouverte` });
    revalidateSales();
    return { ok: true, id: session.id, reference: session.reference };
  } catch (error) {
    return { ok: false, error: userMessage(error, "Impossible d'ouvrir la session.", "openCashSessionAction") };
  }
}

export async function closeCashSessionAction(input: { sessionId: string; countedAmount: number; note?: string }): Promise<ActionResult & { expected?: number; counted?: number; difference?: number }> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "cash:operate")) return FORBIDDEN;
  const parsed = z
    .object({ sessionId: z.string().uuid(), countedAmount: z.number().int().min(0).max(1_000_000_000_000), note: z.string().max(500).optional() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Informations invalides." };
  try {
    await dbReady;
    const result = await db.transaction(async (tx) =>
      closeCashSession(tx, organization.id, {
        sessionId: parsed.data.sessionId,
        countedAmount: parsed.data.countedAmount,
        note: parsed.data.note || null,
        userId: user.id,
        allowAnyOpener: can(role, "cash:close_any"),
      }),
    );
    await logActivity({ organizationId: organization.id, userId: user.id, action: "cash.closed", entityType: "cash_session", entityId: parsed.data.sessionId, summary: `Session de caisse clôturée — écart ${result.difference >= 0 ? "+" : ""}${result.difference}` });
    revalidateSales();
    return { ok: true, expected: result.expected, counted: result.counted, difference: result.difference };
  } catch (error) {
    return { ok: false, error: userMessage(error, "Impossible de clôturer la session.", "closeCashSessionAction") };
  }
}

export async function createPosSaleAction(payload: PosSalePayload): Promise<ActionResult & { total?: number; change?: number; invoiceId?: string }> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "cash:operate")) return FORBIDDEN;
  const parsed = z
    .object({
      sessionId: z.string().uuid(),
      clientId: z.string().uuid().nullable().optional(),
      lines: z
        .array(z.object({ productId: z.string().uuid(), quantity: z.number().positive().max(1_000_000) }))
        .min(1, "Le panier est vide.")
        .max(200, "Le panier contient trop de lignes."),
      paymentMethod: z.enum(["cash", "mobile_money", "card"]),
      amountReceived: z.number().int().min(0).max(1_000_000_000_000),
    })
    .safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Vente invalide." };
  try {
    await dbReady;
    const result = await db.transaction(async (tx) =>
      createPosSale(tx, organization, {
        sessionId: parsed.data.sessionId,
        clientId: parsed.data.clientId || null,
        lines: parsed.data.lines,
        paymentMethod: parsed.data.paymentMethod,
        amountReceived: parsed.data.amountReceived,
        userId: user.id,
      }),
    );
    await logActivity({ organizationId: organization.id, userId: user.id, action: "pos.sale", entityType: "invoice", entityId: result.invoiceId, reference: result.reference, summary: `Vente comptoir ${result.reference}` });
    revalidateSales();
    return { ok: true, id: result.invoiceId, reference: result.reference, total: result.total, change: result.change };
  } catch (error) {
    return { ok: false, error: userMessage(error, "Impossible d'encaisser la vente.", "createPosSaleAction") };
  }
}

/* ------------------------------- Trésorerie ------------------------------ */

export async function createTreasuryAccountAction(input: TreasuryAccountInput): Promise<ActionResult> {
  const { organization, user, role } = await requireAuth();
  if (!can(role, "treasury:manage")) return FORBIDDEN;
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Le nom du compte est obligatoire.").max(120),
      type: z.enum(["bank", "cash", "mobile_money"]),
      bankName: z.string().max(120).optional(),
      accountNumber: z.string().max(80).optional(),
      currency: z.string().refine((c) => Boolean(CURRENCIES[c]), "Devise invalide."),
      openingBalance: z.number().int().min(-1_000_000_000_000).max(1_000_000_000_000),
      openingDate: dateSchema.optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Informations invalides." };
  const data = parsed.data;
  try {
    await dbReady;
    const created = await db.transaction(async (tx) => {
      const docType = data.type === "bank" ? "treasury_bank" : data.type === "cash" ? "treasury_cash" : "treasury_mobile";
      const reference = await allocateReference(tx, organization.id, docType);
      const [row] = await tx
        .insert(treasuryAccounts)
        .values({
          organizationId: organization.id,
          reference,
          name: data.name,
          type: data.type,
          bankName: data.bankName || null,
          accountNumber: data.accountNumber || null,
          currency: data.currency,
          openingBalance: data.openingBalance,
          openingDate: data.openingDate || todayISO(),
        })
        .returning({ id: treasuryAccounts.id, reference: treasuryAccounts.reference });
      return row;
    });
    await logActivity({ organizationId: organization.id, userId: user.id, action: "treasury.created", entityType: "treasury_account", entityId: created.id, reference: created.reference, summary: `Compte ${data.name} créé (${created.reference})` });
    revalidateSales();
    revalidatePath("/app/parametres");
    return { ok: true, id: created.id, reference: created.reference };
  } catch (error) {
    console.error("createTreasuryAccountAction", error);
    return { ok: false, error: "Impossible de créer le compte." };
  }
}

