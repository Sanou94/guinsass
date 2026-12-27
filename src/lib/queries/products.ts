import { and, asc, eq, sql } from "drizzle-orm";
import { db, dbReady } from "@/db";
import { products, stockLevels } from "@/db/schema";

export type ProductListRow = {
  product: typeof products.$inferSelect;
  stockQty: number;
  stockValue: number;
  alert: boolean;
};

export async function getProductsList(organizationId: string): Promise<ProductListRow[]> {
  await dbReady;
  const [productRows, stockRows] = await Promise.all([
    db
      .select()
      .from(products)
      .where(eq(products.organizationId, organizationId))
      .orderBy(asc(products.reference)),
    db
      .select({
        productId: stockLevels.productId,
        quantity: sql<string>`coalesce(sum(${stockLevels.quantity}), 0)`,
        value: sql<string>`coalesce(sum(${stockLevels.quantity} * ${stockLevels.avgCost}), 0)`,
      })
      .from(stockLevels)
      .where(eq(stockLevels.organizationId, organizationId))
      .groupBy(stockLevels.productId),
  ]);
  const stockByProduct = new Map(stockRows.map((r) => [r.productId, { qty: Number(r.quantity), value: Number(r.value) }]));
  return productRows.map((product) => {
    const stock = stockByProduct.get(product.id) ?? { qty: 0, value: 0 };
    const alert = product.trackStock && product.active && stock.qty <= Number(product.reorderPoint);
    return { product, stockQty: stock.qty, stockValue: stock.value, alert };
  });
}
