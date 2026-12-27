import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db, dbReady } from "@/db";
import {
  cashSessions,
  clients,
  invoices,
  payments,
  products,
  taxRates,
  treasuryAccounts,
  warehouses,
} from "@/db/schema";

export type TreasuryAccountWithBalance = typeof treasuryAccounts.$inferSelect & { balance: number };

export async function getTaxRates(organizationId: string) {
  await dbReady;
  return db
    .select()
    .from(taxRates)
    .where(eq(taxRates.organizationId, organizationId))
    .orderBy(desc(taxRates.isDefault), asc(taxRates.rateBp));
}

export async function getClientsLite(organizationId: string) {
  await dbReady;
  return db
    .select({
      id: clients.id,
      name: clients.name,
      reference: clients.reference,
      currency: clients.currency,
      paymentTermsDays: clients.paymentTermsDays,
      creditLimit: clients.creditLimit,
    })
    .from(clients)
    .where(and(eq(clients.organizationId, organizationId), eq(clients.archived, false)))
    .orderBy(asc(clients.name));
}

export async function getProductsLite(organizationId: string) {
  await dbReady;
  return db
    .select()
    .from(products)
    .where(and(eq(products.organizationId, organizationId), eq(products.active, true)))
    .orderBy(asc(products.reference));
}

export async function getWarehouses(organizationId: string) {
  await dbReady;
  return db
    .select()
    .from(warehouses)
    .where(and(eq(warehouses.organizationId, organizationId), eq(warehouses.archived, false)))
    .orderBy(desc(warehouses.isDefault), asc(warehouses.reference));
}

export async function getTreasuryAccountsWithBalance(organizationId: string): Promise<TreasuryAccountWithBalance[]> {
  await dbReady;
  const [accounts, paidRows, openSessionRows] = await Promise.all([
    db
      .select()
      .from(treasuryAccounts)
      .where(and(eq(treasuryAccounts.organizationId, organizationId), eq(treasuryAccounts.archived, false)))
      .orderBy(asc(treasuryAccounts.reference)),
    db
      .select({ accountId: payments.treasuryAccountId, total: sql<string>`coalesce(sum(${payments.amount}), 0)` })
      .from(payments)
      .where(eq(payments.organizationId, organizationId))
      .groupBy(payments.treasuryAccountId),
    db
      .select({ accountId: cashSessions.treasuryAccountId, float: cashSessions.openingFloat })
      .from(cashSessions)
      .where(and(eq(cashSessions.organizationId, organizationId), eq(cashSessions.status, "open"))),
  ]);
  const paidByAccount = new Map(paidRows.map((r) => [r.accountId, Number(r.total)]));
  const floatByAccount = new Map<string, number>();
  for (const row of openSessionRows) {
    floatByAccount.set(row.accountId, (floatByAccount.get(row.accountId) ?? 0) + row.float);
  }
  return accounts.map((account) => ({
    ...account,
    balance: account.openingBalance + (paidByAccount.get(account.id) ?? 0) + (floatByAccount.get(account.id) ?? 0),
  }));
}

export async function getActiveCashSession(organizationId: string) {
  await dbReady;
  const rows = await db
    .select({
      session: cashSessions,
      accountName: treasuryAccounts.name,
      accountReference: treasuryAccounts.reference,
    })
    .from(cashSessions)
    .innerJoin(treasuryAccounts, eq(treasuryAccounts.id, cashSessions.treasuryAccountId))
    .where(and(eq(cashSessions.organizationId, organizationId), eq(cashSessions.status, "open")))
    .orderBy(desc(cashSessions.openedAt))
    .limit(1);
  return rows[0] ?? null;
}

/** Factures émises non soldées (créances clients). */
export async function getOpenInvoices(organizationId: string) {
  await dbReady;
  return db
    .select({
      id: invoices.id,
      reference: invoices.reference,
      clientId: invoices.clientId,
      clientName: clients.name,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      currency: invoices.currency,
      total: invoices.total,
      amountPaid: invoices.amountPaid,
      status: invoices.status,
      channel: invoices.channel,
    })
    .from(invoices)
    .innerJoin(clients, eq(clients.id, invoices.clientId))
    .where(and(eq(invoices.organizationId, organizationId), eq(invoices.channel, "standard")));
}
