import { and, desc, eq } from "drizzle-orm";
import { db, dbReady } from "@/db";
import { clients, invoiceItems, invoices, payments, quoteItems, quotes, treasuryAccounts } from "@/db/schema";
import { isUuid } from "@/lib/utils";

export type QuoteListRow = {
  id: string;
  reference: string | null;
  status: string;
  issueDate: string;
  validUntil: string | null;
  currency: string;
  total: number;
  clientId: string;
  clientName: string;
  clientReference: string | null;
};

export async function getQuotesList(organizationId: string): Promise<QuoteListRow[]> {
  await dbReady;
  return db
    .select({
      id: quotes.id,
      reference: quotes.reference,
      status: quotes.status,
      issueDate: quotes.issueDate,
      validUntil: quotes.validUntil,
      currency: quotes.currency,
      total: quotes.total,
      clientId: quotes.clientId,
      clientName: clients.name,
      clientReference: quotes.clientReference,
    })
    .from(quotes)
    .innerJoin(clients, eq(clients.id, quotes.clientId))
    .where(eq(quotes.organizationId, organizationId))
    .orderBy(desc(quotes.createdAt));
}

export type InvoiceListRow = {
  id: string;
  reference: string | null;
  type: string;
  channel: string;
  status: string;
  issueDate: string;
  dueDate: string | null;
  currency: string;
  total: number;
  amountPaid: number;
  clientId: string;
  clientName: string;
  clientReference: string | null;
};

export async function getInvoicesList(organizationId: string): Promise<InvoiceListRow[]> {
  await dbReady;
  return db
    .select({
      id: invoices.id,
      reference: invoices.reference,
      type: invoices.type,
      channel: invoices.channel,
      status: invoices.status,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      currency: invoices.currency,
      total: invoices.total,
      amountPaid: invoices.amountPaid,
      clientId: invoices.clientId,
      clientName: clients.name,
      clientReference: invoices.clientReference,
    })
    .from(invoices)
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .where(eq(invoices.organizationId, organizationId))
    .orderBy(desc(invoices.createdAt));
}

export async function getQuoteDetail(organizationId: string, quoteId: string) {
  if (!isUuid(quoteId)) return null;
  await dbReady;
  const [quote] = await db
    .select()
    .from(quotes)
    .where(and(eq(quotes.id, quoteId), eq(quotes.organizationId, organizationId)))
    .limit(1);
  if (!quote) return null;
  const [items, client, converted] = await Promise.all([
    db
      .select()
      .from(quoteItems)
      .where(and(eq(quoteItems.quoteId, quoteId), eq(quoteItems.organizationId, organizationId)))
      .orderBy(quoteItems.position),
    // Client toujours filtré par organisation : jamais de lecture croisée entre locataires.
    db.select().from(clients).where(and(eq(clients.id, quote.clientId), eq(clients.organizationId, organizationId))).limit(1),
    db
      .select({ id: invoices.id, reference: invoices.reference, status: invoices.status })
      .from(invoices)
      .where(and(eq(invoices.organizationId, organizationId), eq(invoices.sourceQuoteId, quoteId)))
      .limit(1),
  ]);
  return { quote, items, client: client[0] ?? null, convertedInvoice: converted[0] ?? null };
}

export async function getInvoiceDetail(organizationId: string, invoiceId: string) {
  if (!isUuid(invoiceId)) return null;
  await dbReady;
  const [invoice] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.organizationId, organizationId)))
    .limit(1);
  if (!invoice) return null;
  const [items, client, paymentRows] = await Promise.all([
    db
      .select()
      .from(invoiceItems)
      .where(and(eq(invoiceItems.invoiceId, invoiceId), eq(invoiceItems.organizationId, organizationId)))
      .orderBy(invoiceItems.position),
    // Client toujours filtré par organisation : jamais de lecture croisée entre locataires.
    db.select().from(clients).where(and(eq(clients.id, invoice.clientId), eq(clients.organizationId, organizationId))).limit(1),
    db
      .select({
        payment: payments,
        accountName: treasuryAccounts.name,
        accountReference: treasuryAccounts.reference,
      })
      .from(payments)
      .leftJoin(
        treasuryAccounts,
        and(eq(treasuryAccounts.id, payments.treasuryAccountId), eq(treasuryAccounts.organizationId, organizationId)),
      )
      .where(and(eq(payments.organizationId, organizationId), eq(payments.invoiceId, invoiceId)))
      .orderBy(desc(payments.date), desc(payments.createdAt)),
  ]);
  return { invoice, items, client: client[0] ?? null, payments: paymentRows };
}
