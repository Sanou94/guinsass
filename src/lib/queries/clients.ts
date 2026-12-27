import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import { db, dbReady } from "@/db";
import { clients, invoices, payments, quotes, treasuryAccounts } from "@/db/schema";
import { addToAging, emptyAging, type Aging } from "@/lib/aging";
import { todayISO } from "@/lib/money";
import { isUuid } from "@/lib/utils";

export type ClientListRow = {
  client: typeof clients.$inferSelect;
  outstanding: number;
  overdue: number;
  invoicedTotal: number;
};

export async function getClientsList(organizationId: string, query?: string): Promise<ClientListRow[]> {
  await dbReady;
  const q = (query ?? "").trim();
  const filters = [eq(clients.organizationId, organizationId), eq(clients.archived, false)];
  if (q) {
    const pattern = `%${q.replace(/[%_]/g, "")}%`;
    filters.push(
      or(
        sql`${clients.name} ilike ${pattern}`,
        sql`${clients.reference} ilike ${pattern}`,
        sql`coalesce(${clients.email}, '') ilike ${pattern}`,
        sql`coalesce(${clients.phone}, '') ilike ${pattern}`,
        sql`coalesce(${clients.city}, '') ilike ${pattern}`,
      )!,
    );
  }
  const [clientRows, invoiceRows] = await Promise.all([
    db
      .select()
      .from(clients)
      .where(and(...filters))
      .orderBy(asc(clients.name)),
    db
      .select({
        clientId: invoices.clientId,
        total: invoices.total,
        amountPaid: invoices.amountPaid,
        dueDate: invoices.dueDate,
        status: invoices.status,
        channel: invoices.channel,
      })
      .from(invoices)
      .where(and(eq(invoices.organizationId, organizationId), eq(invoices.channel, "standard"))),
  ]);

  const today = todayISO();
  const stats = new Map<string, { outstanding: number; overdue: number; invoicedTotal: number }>();
  for (const inv of invoiceRows) {
    if (inv.status === "draft" || inv.status === "cancelled") continue;
    const entry = stats.get(inv.clientId) ?? { outstanding: 0, overdue: 0, invoicedTotal: 0 };
    entry.invoicedTotal += inv.total;
    const balance = inv.total - inv.amountPaid;
    if (balance > 0 && inv.status !== "paid") {
      entry.outstanding += balance;
      if (inv.dueDate && inv.dueDate < today) entry.overdue += balance;
    }
    stats.set(inv.clientId, entry);
  }

  return clientRows.map((client) => {
    const s = stats.get(client.id) ?? { outstanding: 0, overdue: 0, invoicedTotal: 0 };
    return { client, ...s };
  });
}

export type ClientStatementRow = {
  id: string;
  date: string;
  reference: string;
  label: string;
  type: "invoice" | "payment";
  debit: number;
  credit: number;
  balance: number;
  href?: string;
  currency: string;
};

export async function getClientDetail(organizationId: string, clientId: string) {
  if (!isUuid(clientId)) return null;
  await dbReady;
  const [client] = await db
    .select()
    .from(clients)
    .where(and(eq(clients.id, clientId), eq(clients.organizationId, organizationId)))
    .limit(1);
  if (!client) return null;

  const [invoiceRows, paymentRows, quoteRows] = await Promise.all([
    db
      .select()
      .from(invoices)
      .where(and(eq(invoices.organizationId, organizationId), eq(invoices.clientId, clientId)))
      .orderBy(desc(invoices.issueDate), desc(invoices.createdAt)),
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
      .where(and(eq(payments.organizationId, organizationId), eq(payments.clientId, clientId)))
      .orderBy(desc(payments.date), desc(payments.createdAt)),
    db
      .select()
      .from(quotes)
      .where(and(eq(quotes.organizationId, organizationId), eq(quotes.clientId, clientId)))
      .orderBy(desc(quotes.createdAt)),
  ]);

  const today = todayISO();
  const aging: Aging = emptyAging();
  let invoicedTotal = 0;
  let paidTotal = 0;
  let outstanding = 0;
  let overdue = 0;

  type RawEntry = {
    id: string;
    date: string;
    sortKey: string;
    reference: string;
    label: string;
    type: "invoice" | "payment";
    debit: number;
    credit: number;
    href?: string;
    currency: string;
  };
  const rawEntries: RawEntry[] = [];

  for (const inv of invoiceRows) {
    if (inv.status === "draft" || inv.status === "cancelled") continue;
    invoicedTotal += inv.total;
    paidTotal += inv.amountPaid;
    const balance = inv.total - inv.amountPaid;
    if (balance > 0 && inv.status !== "paid") {
      outstanding += balance;
      addToAging(aging, inv.dueDate, today, balance);
      if (inv.dueDate && inv.dueDate < today) overdue += balance;
    }
    rawEntries.push({
      id: inv.id,
      date: inv.issueDate,
      sortKey: `${inv.issueDate}T00:00`,
      reference: inv.reference ?? "Brouillon",
      label: inv.channel === "pos" ? "Ticket de caisse" : inv.type === "credit_note" ? "Avoir" : inv.type === "proforma" ? "Facture pro forma" : "Facture",
      type: "invoice",
      debit: inv.total,
      credit: 0,
      href: `/app/factures/${inv.id}`,
      currency: inv.currency,
    });
  }
  for (const row of paymentRows) {
    rawEntries.push({
      id: row.payment.id,
      date: row.payment.date,
      sortKey: `${row.payment.date}T23:59`,
      reference: row.payment.reference,
      label: `Règlement${row.accountName ? ` · ${row.accountName}` : ""}`,
      type: "payment",
      debit: 0,
      credit: row.payment.amount,
      currency: row.payment.currency,
    });
  }

  rawEntries.sort((a, b) => a.sortKey.localeCompare(b.sortKey) || a.id.localeCompare(b.id));
  let running = 0;
  const statement: ClientStatementRow[] = rawEntries.map((entry) => {
    running += entry.debit - entry.credit;
    return {
      id: entry.id,
      date: entry.date,
      reference: entry.reference,
      label: entry.label,
      type: entry.type,
      debit: entry.debit,
      credit: entry.credit,
      balance: running,
      href: entry.href,
      currency: entry.currency,
    };
  });
  statement.reverse();

  return {
    client,
    invoices: invoiceRows,
    payments: paymentRows,
    quotes: quoteRows,
    statement,
    aging,
    kpis: { invoicedTotal, paidTotal, outstanding, overdue },
  };
}
