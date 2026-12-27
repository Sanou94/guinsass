import { and, desc, eq } from "drizzle-orm";
import { db, dbReady } from "@/db";
import { clients, payments, treasuryAccounts } from "@/db/schema";
import { addToAging, emptyAging } from "@/lib/aging";
import { todayISO } from "@/lib/money";
import { getOpenInvoices, getTreasuryAccountsWithBalance } from "./common";

export type FinanceData = Awaited<ReturnType<typeof getFinanceData>>;

export async function getFinanceData(organizationId: string) {
  await dbReady;
  const [accounts, invoiceRows, recentPayments] = await Promise.all([
    getTreasuryAccountsWithBalance(organizationId),
    getOpenInvoices(organizationId),
    db
      .select({
        id: payments.id,
        reference: payments.reference,
        amount: payments.amount,
        currency: payments.currency,
        method: payments.method,
        date: payments.date,
        clientName: clients.name,
        accountName: treasuryAccounts.name,
        invoiceId: payments.invoiceId,
      })
      .from(payments)
      .innerJoin(clients, eq(clients.id, payments.clientId))
      .leftJoin(treasuryAccounts, eq(treasuryAccounts.id, payments.treasuryAccountId))
      .where(eq(payments.organizationId, organizationId))
      .orderBy(desc(payments.date), desc(payments.createdAt))
      .limit(8),
  ]);

  const today = todayISO();
  const aging = emptyAging();
  let receivables = 0;
  let overdue = 0;
  const debtorMap = new Map<string, { clientId: string; clientName: string; outstanding: number; overdue: number; oldestDueDate: string | null }>();
  let paidThisYear = 0;
  const year = String(new Date().getFullYear());
  const allPaid = await db
    .select({ amount: payments.amount, date: payments.date })
    .from(payments)
    .where(eq(payments.organizationId, organizationId));
  for (const p of allPaid) if (p.date.startsWith(year)) paidThisYear += p.amount;

  for (const inv of invoiceRows) {
    if (inv.status === "draft" || inv.status === "cancelled" || inv.status === "paid") continue;
    const balance = inv.total - inv.amountPaid;
    if (balance <= 0) continue;
    receivables += balance;
    addToAging(aging, inv.dueDate, today, balance);
    const isLate = !!inv.dueDate && inv.dueDate < today;
    if (isLate) overdue += balance;
    const entry = debtorMap.get(inv.clientId) ?? {
      clientId: inv.clientId,
      clientName: inv.clientName,
      outstanding: 0,
      overdue: 0,
      oldestDueDate: null,
    };
    entry.outstanding += balance;
    if (isLate) entry.overdue += balance;
    if (inv.dueDate && (!entry.oldestDueDate || inv.dueDate < entry.oldestDueDate)) entry.oldestDueDate = inv.dueDate;
    debtorMap.set(inv.clientId, entry);
  }

  const debtors = [...debtorMap.values()].sort((a, b) => b.outstanding - a.outstanding);
  const treasuryTotal = accounts.reduce((s, a) => s + a.balance, 0);
  const bankTotal = accounts.filter((a) => a.type === "bank").reduce((s, a) => s + a.balance, 0);
  const cashTotal = accounts.filter((a) => a.type === "cash").reduce((s, a) => s + a.balance, 0);
  const mobileTotal = accounts.filter((a) => a.type === "mobile_money").reduce((s, a) => s + a.balance, 0);

  return {
    accounts,
    receivables,
    overdue,
    aging,
    debtors,
    recentPayments,
    paidThisYear,
    treasuryTotal,
    bankTotal,
    cashTotal,
    mobileTotal,
  };
}
