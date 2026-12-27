import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, dbReady } from "@/db";
import { cashSessions, payments, products, treasuryAccounts, users } from "@/db/schema";

export async function getCaisseData(organizationId: string) {
  await dbReady;
  const openedUser = alias(users, "opened_user");
  const closedUser = alias(users, "closed_user");

  const [openRows, accounts, productRows, closedRows] = await Promise.all([
    db
      .select({
        session: cashSessions,
        accountName: treasuryAccounts.name,
        accountReference: treasuryAccounts.reference,
        openedByName: openedUser.name,
      })
      .from(cashSessions)
      .innerJoin(treasuryAccounts, eq(treasuryAccounts.id, cashSessions.treasuryAccountId))
      .leftJoin(openedUser, eq(openedUser.id, cashSessions.openedBy))
      .where(and(eq(cashSessions.organizationId, organizationId), eq(cashSessions.status, "open")))
      .orderBy(desc(cashSessions.openedAt))
      .limit(1),
    db
      .select()
      .from(treasuryAccounts)
      .where(and(eq(treasuryAccounts.organizationId, organizationId), eq(treasuryAccounts.archived, false)))
      .orderBy(asc(treasuryAccounts.reference)),
    db
      .select({
        id: products.id,
        reference: products.reference,
        name: products.name,
        unit: products.unit,
        salePrice: products.salePrice,
        taxRateBp: products.taxRateBp,
        barcode: products.barcode,
        type: products.type,
        trackStock: products.trackStock,
      })
      .from(products)
      .where(and(eq(products.organizationId, organizationId), eq(products.active, true)))
      .orderBy(asc(products.name)),
    db
      .select({
        session: cashSessions,
        accountName: treasuryAccounts.name,
        openedByName: openedUser.name,
        closedByName: closedUser.name,
      })
      .from(cashSessions)
      .innerJoin(treasuryAccounts, eq(treasuryAccounts.id, cashSessions.treasuryAccountId))
      .leftJoin(openedUser, eq(openedUser.id, cashSessions.openedBy))
      .leftJoin(closedUser, eq(closedUser.id, cashSessions.closedBy))
      .where(and(eq(cashSessions.organizationId, organizationId), eq(cashSessions.status, "closed")))
      .orderBy(desc(cashSessions.closedAt))
      .limit(12),
  ]);

  const open = openRows[0] ?? null;
  let stats = { cash: 0, mobile_money: 0, card: 0, other: 0, total: 0, count: 0, expectedCash: 0 };

  if (open) {
    const rows = await db
      .select({
        method: payments.method,
        total: sql<string>`coalesce(sum(${payments.amount}), 0)`,
        count: sql<string>`count(*)`,
      })
      .from(payments)
      .where(
        and(
          eq(payments.organizationId, organizationId),
          eq(payments.treasuryAccountId, open.session.treasuryAccountId),
          gte(payments.createdAt, open.session.openedAt),
        ),
      )
      .groupBy(payments.method);

    for (const row of rows) {
      const total = Number(row.total);
      if (row.method === "cash") stats.cash = total;
      else if (row.method === "mobile_money") stats.mobile_money = total;
      else if (row.method === "card") stats.card = total;
      else stats.other += total;
      stats.total += total;
      stats.count += Number(row.count);
    }
    stats.expectedCash = open.session.openingFloat + stats.cash;
  }

  return {
    open,
    cashAccounts: accounts.filter((a) => a.type === "cash"),
    allAccounts: accounts,
    products: productRows,
    closedSessions: closedRows,
    stats,
  };
}
