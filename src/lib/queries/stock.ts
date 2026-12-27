import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db, dbReady } from "@/db";
import { products, stockLevels, stockMovements, warehouses } from "@/db/schema";

export type StockLevelRow = {
  levelId: string;
  productId: string;
  productReference: string;
  productName: string;
  unit: string;
  warehouseId: string;
  warehouseName: string;
  warehouseReference: string;
  quantity: number;
  avgCost: number;
  value: number;
  reorderPoint: number;
  trackStock: boolean;
  alert: boolean;
};

export async function getStockLevels(organizationId: string): Promise<StockLevelRow[]> {
  await dbReady;
  const rows = await db
    .select({
      levelId: stockLevels.id,
      productId: products.id,
      productReference: products.reference,
      productName: products.name,
      unit: products.unit,
      warehouseId: warehouses.id,
      warehouseName: warehouses.name,
      warehouseReference: warehouses.reference,
      quantity: stockLevels.quantity,
      avgCost: stockLevels.avgCost,
      reorderPoint: products.reorderPoint,
      trackStock: products.trackStock,
      active: products.active,
    })
    .from(stockLevels)
    .innerJoin(products, eq(products.id, stockLevels.productId))
    .innerJoin(warehouses, eq(warehouses.id, stockLevels.warehouseId))
    .where(eq(stockLevels.organizationId, organizationId))
    .orderBy(asc(products.name), asc(warehouses.reference));

  return rows.map((r) => {
    const quantity = Number(r.quantity);
    const avgCost = Number(r.avgCost);
    const reorderPoint = Number(r.reorderPoint);
    return {
      levelId: r.levelId,
      productId: r.productId,
      productReference: r.productReference,
      productName: r.productName,
      unit: r.unit,
      warehouseId: r.warehouseId,
      warehouseName: r.warehouseName,
      warehouseReference: r.warehouseReference,
      quantity,
      avgCost,
      value: quantity * avgCost,
      reorderPoint,
      trackStock: r.trackStock,
      alert: r.trackStock && r.active && quantity <= reorderPoint,
    };
  });
}

export async function getStockMovements(organizationId: string, limit = 60) {
  await dbReady;
  return db
    .select({
      id: stockMovements.id,
      reference: stockMovements.reference,
      type: stockMovements.type,
      quantity: stockMovements.quantity,
      unitCost: stockMovements.unitCost,
      reason: stockMovements.reason,
      sourceReference: stockMovements.sourceReference,
      note: stockMovements.note,
      occurredAt: stockMovements.occurredAt,
      productName: products.name,
      productUnit: products.unit,
      warehouseName: warehouses.name,
    })
    .from(stockMovements)
    .innerJoin(products, eq(products.id, stockMovements.productId))
    .innerJoin(warehouses, eq(warehouses.id, stockMovements.warehouseId))
    .where(eq(stockMovements.organizationId, organizationId))
    .orderBy(desc(stockMovements.occurredAt), desc(stockMovements.createdAt))
    .limit(limit);
}

export type StockAlert = {
  productId: string;
  productName: string;
  reference: string;
  unit: string;
  quantity: number;
  reorderPoint: number;
};

export async function getStockAlerts(organizationId: string): Promise<StockAlert[]> {
  await dbReady;
  const tracked = await db
    .select({
      productId: products.id,
      productName: products.name,
      reference: products.reference,
      unit: products.unit,
      reorderPoint: products.reorderPoint,
      quantity: sql<string>`coalesce((select sum(${stockLevels.quantity}) from ${stockLevels} where ${stockLevels.productId} = ${products.id}), 0)`,
    })
    .from(products)
    .where(and(eq(products.organizationId, organizationId), eq(products.trackStock, true), eq(products.active, true)))
    .orderBy(asc(products.name));

  return tracked
    .map((p) => ({
      productId: p.productId,
      productName: p.productName,
      reference: p.reference,
      unit: p.unit,
      quantity: Number(p.quantity),
      reorderPoint: Number(p.reorderPoint),
    }))
    .filter((p) => p.quantity <= p.reorderPoint)
    .sort((a, b) => a.quantity - b.quantity);
}
