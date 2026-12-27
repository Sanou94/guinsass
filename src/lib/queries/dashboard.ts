import { and, desc, eq, sql } from "drizzle-orm";
import { db, dbReady } from "@/db";
import { clients, invoices, payments, products, quotes, stockLevels } from "@/db/schema";
import { addToAging, emptyAging } from "@/lib/aging";
import { todayISO } from "@/lib/money";
import { getStockAlerts } from "./stock";

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;

export async function getDashboardData(organizationId: string) {
  await dbReady;
  const now = new Date();
  const year = String(now.getFullYear());
  const today = todayISO();

  const [invoiceRows, paymentRows, clientCountRows, quoteRows, alertList, stockValueRows] = await Promise.all([
    db
      .select({
        id: invoices.id,
        reference: invoices.reference,
        status: invoices.status,
        channel: invoices.channel,
        type: invoices.type,
        issueDate: invoices.issueDate,
        dueDate: invoices.dueDate,
        currency: invoices.currency,
        total: invoices.total,
        amountPaid: invoices.amountPaid,
        clientId: invoices.clientId,
        clientName: clients.name,
        createdAt: invoices.createdAt,
      })
      .from(invoices)
      .innerJoin(clients, eq(clients.id, invoices.clientId))
      .where(and(eq(invoices.organizationId, organizationId), eq(invoices.channel, "standard")))
      .orderBy(desc(invoices.createdAt)),
    db.select({ amount: payments.amount, date: payments.date }).from(payments).where(eq(payments.organizationId, organizationId)),
    db
      .select({ count: sql<string>`count(*)` })
      .from(clients)
      .where(and(eq(clients.organizationId, organizationId), eq(clients.archived, false))),
    db
      .select({ status: quotes.status, total: quotes.total })
      .from(quotes)
      .where(eq(quotes.organizationId, organizationId)),
    getStockAlerts(organizationId),
    db
      .select({ value: sql<string>`coalesce(sum(${stockLevels.quantity} * ${stockLevels.avgCost}), 0)` })
      .from(stockLevels)
      .where(eq(stockLevels.organizationId, organizationId)),
  ]);

  let yearInvoiced = 0;
  let receivables = 0;
  let overdue = 0;
  const aging = emptyAging();
  const openInvoices: Array<{
    id: string;
    reference: string | null;
    clientName: string;
    dueDate: string | null;
    total: number;
    amountPaid: number;
    currency: string;
    status: string;
    issueDate: string;
  }> = [];

  const monthBuckets = new Map<string, { invoiced: number; collected: number }>();
  const monthKeys: Array<{ key: string; label: string }> = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    monthKeys.push({
      key,
      label: new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(d).replace(".", ""),
    });
    monthBuckets.set(key, { invoiced: 0, collected: 0 });
  }

  for (const inv of invoiceRows) {
    if (inv.status === "draft" || inv.status === "cancelled") continue;
    if (inv.issueDate.startsWith(year)) yearInvoiced += inv.total;
    const monthKey = inv.issueDate.slice(0, 7);
    const bucket = monthBuckets.get(monthKey);
    if (bucket) bucket.invoiced += inv.total;

    const balance = inv.total - inv.amountPaid;
    if (balance > 0 && inv.status !== "paid") {
      receivables += balance;
      addToAging(aging, inv.dueDate, today, balance);
      if (inv.dueDate && inv.dueDate < today) overdue += balance;
      openInvoices.push({
        id: inv.id,
        reference: inv.reference,
        clientName: inv.clientName,
        dueDate: inv.dueDate,
        total: inv.total,
        amountPaid: inv.amountPaid,
        currency: inv.currency,
        status: inv.status,
        issueDate: inv.issueDate,
      });
    }
  }

  let yearCollected = 0;
  for (const p of paymentRows) {
    if (p.date.startsWith(year)) yearCollected += p.amount;
    const bucket = monthBuckets.get(p.date.slice(0, 7));
    if (bucket) bucket.collected += p.amount;
  }

  openInvoices.sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));

  const chart = monthKeys.map((m) => ({
    ...m,
    invoiced: monthBuckets.get(m.key)?.invoiced ?? 0,
    collected: monthBuckets.get(m.key)?.collected ?? 0,
  }));

  const pendingQuotes = quoteRows.filter((q) => q.status === "sent");
  const trackedProducts = await db
    .select({ count: sql<string>`count(*)` })
    .from(products)
    .where(and(eq(products.organizationId, organizationId), eq(products.trackStock, true), eq(products.active, true)));

  return {
    kpis: {
      yearInvoiced,
      yearCollected,
      receivables,
      overdue,
      clientsCount: Number(clientCountRows[0]?.count ?? 0),
      stockValue: Number(stockValueRows[0]?.value ?? 0),
      pendingQuotesCount: pendingQuotes.length,
      pendingQuotesTotal: pendingQuotes.reduce((s, q) => s + q.total, 0),
      trackedProductsCount: Number(trackedProducts[0]?.count ?? 0),
    },
    chart,
    recentInvoices: invoiceRows.slice(0, 6).map((inv) => ({
      id: inv.id,
      reference: inv.reference,
      clientName: inv.clientName,
      issueDate: inv.issueDate,
      total: inv.total,
      amountPaid: inv.amountPaid,
      currency: inv.currency,
      status: inv.status,
      dueDate: inv.dueDate,
      channel: inv.channel,
      type: inv.type,
    })),
    dueInvoices: openInvoices.slice(0, 5),
    aging,
    alerts: alertList,
    year,
  };
}
