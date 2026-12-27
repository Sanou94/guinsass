import Link from "next/link";
import { ArrowDownToLine, ArrowUpFromLine, Boxes, ClipboardCheck, PackageX, Warehouse } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { getStockAlerts, getStockLevels, getStockMovements } from "@/lib/queries/stock";
import { getProductsLite, getWarehouses } from "@/lib/queries/common";
import { StockMovementDialog, WarehouseDialog } from "@/components/stock/stock-dialogs";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { Button, buttonVariants } from "@/components/ui/button";
import { STOCK_MOVEMENT_LABELS } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { cn, formatDate, formatMoney, formatQuantity } from "@/lib/utils";

export const metadata = { title: "Stock" };

const VIEWS = [
  { value: "niveaux", label: "Niveaux de stock" },
  { value: "mouvements", label: "Mouvements" },
  { value: "depots", label: "Dépôts" },
];

export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<{ vue?: string; depot?: string }>;
}) {
  const { organization, role } = await requireAuth();
  const canManage = can(role, "stock:manage");
  const sp = await searchParams;
  const view = VIEWS.some((v) => v.value === sp.vue) ? (sp.vue as string) : "niveaux";
  const depotFilter = sp.depot ?? "";

  const [levels, movements, warehouses, products, alerts] = await Promise.all([
    getStockLevels(organization.id),
    getStockMovements(organization.id, 80),
    getWarehouses(organization.id),
    getProductsLite(organization.id),
    getStockAlerts(organization.id),
  ]);

  const currency = organization.baseCurrency;
  const totalValue = levels.reduce((s, l) => s + l.value, 0);
  const trackedProducts = products.filter((p) => p.trackStock && p.active);
  const productOptions = trackedProducts.map((p) => ({ id: p.id, name: p.name, reference: p.reference, unit: p.unit, costPrice: p.costPrice }));
  const warehouseOptions = warehouses.map((w) => ({ id: w.id, name: w.name, reference: w.reference }));
  const levelOptions = levels.map((l) => ({ productId: l.productId, warehouseId: l.warehouseId, quantity: l.quantity }));
  const defaultWarehouse = warehouses.find((w) => w.isDefault) ?? warehouses[0];
  const filteredLevels = depotFilter ? levels.filter((l) => l.warehouseId === depotFilter) : levels;
  const filteredValue = filteredLevels.reduce((s, l) => s + l.value, 0);

  function viewHref(v: string) {
    const params = new URLSearchParams();
    if (v !== "niveaux") params.set("vue", v);
    const qs = params.toString();
    return qs ? `/app/stock?${qs}` : "/app/stock";
  }

  function levelHref(depotId: string) {
    return depotId ? `/app/stock?depot=${depotId}` : "/app/stock";
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Opérations"
        title="Stock"
        description="Suivez vos quantités par dépôt en coût moyen pondéré, enregistrez entrées, sorties et inventaires."
        actions={
          canManage ? (
            <>
              <WarehouseDialog />
              {trackedProducts.length > 0 ? (
                <StockMovementDialog
                  products={productOptions}
                  warehouses={warehouseOptions}
                  levels={levelOptions}
                  currency={currency}
                  defaultWarehouseId={defaultWarehouse?.id}
                />
              ) : (
                <Link href="/app/produits?nouveau=1" className={cn(buttonVariants())}>
                  Créer un produit stockable
                </Link>
              )}
            </>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Valeur du stock" value={formatMoney(totalValue, currency)} hint="Valorisation au coût moyen pondéré" icon={<Boxes />} tone="brand" />
        <StatCard label="Références suivies" value={trackedProducts.length} hint={`${warehouses.length} dépôt${warehouses.length > 1 ? "s" : ""} actif${warehouses.length > 1 ? "s" : ""}`} icon={<Warehouse />} tone="neutral" />
        <StatCard
          label="Alertes de stock"
          value={alerts.length}
          hint={alerts.length > 0 ? "Produits au seuil ou en rupture" : "Tous les stocks sont au-dessus du seuil"}
          icon={<PackageX />}
          tone={alerts.length > 0 ? "danger" : "accent"}
        />
        <StatCard
          label="Mouvements récents"
          value={movements.length}
          hint={movements[0] ? `Dernier : ${formatDate(movements[0].occurredAt)}` : "Aucun mouvement"}
          icon={<ArrowDownToLine />}
          tone="gold"
        />
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line p-3 sm:p-4">
          {VIEWS.map((v) => {
            const active = view === v.value;
            return (
              <Link
                key={v.value}
                href={viewHref(v.value)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  active ? "bg-brand-700 text-white" : "bg-slate-100 text-ink-soft hover:bg-slate-200 hover:text-ink",
                )}
              >
                {v.label}
              </Link>
            );
          })}
        </div>

        {/* ------------------------------ Niveaux ------------------------------ */}
        {view === "niveaux" && (
          <>
            <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 py-3 sm:px-4">
              <Link
                href={levelHref("")}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  !depotFilter ? "bg-brand-50 text-brand-800" : "text-ink-soft hover:bg-slate-100",
                )}
              >
                Tous les dépôts
              </Link>
              {warehouses.map((w) => (
                <Link
                  key={w.id}
                  href={levelHref(w.id)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                    depotFilter === w.id ? "bg-brand-50 text-brand-800" : "text-ink-soft hover:bg-slate-100",
                  )}
                >
                  {w.name}
                </Link>
              ))}
              <span className="ml-auto text-xs text-ink-muted">
                {filteredLevels.length} ligne{filteredLevels.length > 1 ? "s" : ""} · {formatMoney(filteredValue, currency)}
              </span>
            </div>

            {filteredLevels.length === 0 ? (
              <div className="p-5 sm:p-6">
                <EmptyState
                  icon={<Boxes />}
                  title="Aucun stock enregistré"
                  description="Enregistrez une première entrée de stock (achat, stock initial) pour suivre vos quantités et votre valorisation."
                  action={
                    !canManage ? undefined : trackedProducts.length > 0 && defaultWarehouse ? (
                      <StockMovementDialog
                        products={productOptions}
                        warehouses={warehouseOptions}
                        levels={levelOptions}
                        currency={currency}
                        defaultWarehouseId={defaultWarehouse.id}
                        trigger={
                          <Button>
                            <ArrowDownToLine className="size-4" /> Enregistrer une entrée
                          </Button>
                        }
                      />
                    ) : (
                      <Link href="/app/produits?nouveau=1" className={cn(buttonVariants())}>
                        Créer un produit stockable
                      </Link>
                    )
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-sm">
                  <thead>
                    <tr className="border-b border-line bg-slate-50/60 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      <th className="px-5 py-3 font-semibold sm:px-6">Article</th>
                      <th className="px-3 py-3 font-semibold">Dépôt</th>
                      <th className="px-3 py-3 text-right font-semibold">Quantité</th>
                      <th className="px-3 py-3 text-right font-semibold">Coût moyen (CMP)</th>
                      <th className="px-3 py-3 text-right font-semibold">Valeur</th>
                      <th className="px-5 py-3 text-right font-semibold sm:px-6">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredLevels.map((l) => (
                      <tr key={l.levelId} className="transition-colors hover:bg-brand-50/30">
                        <td className="px-5 py-3.5 sm:px-6">
                          <p className="font-semibold text-ink">{l.productName}</p>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {l.productReference} · {l.unit}
                          </p>
                        </td>
                        <td className="px-3 py-3.5 text-ink-soft">
                          {l.warehouseName}
                          <p className="text-xs text-ink-muted">{l.warehouseReference}</p>
                        </td>
                        <td className="px-3 py-3.5 text-right">
                          <span className={cn("tabular font-semibold", l.alert ? "text-amber-700" : "text-ink")}>
                            {formatQuantity(l.quantity)} {l.unit}
                          </span>
                          <div className="mt-1 flex justify-end">
                            {l.alert && (
                              <Badge tone={l.quantity <= 0 ? "danger" : "warning"}>{l.quantity <= 0 ? "Rupture" : "Seuil bas"}</Badge>
                            )}
                          </div>
                        </td>
                        <td className="tabular whitespace-nowrap px-3 py-3.5 text-right text-ink-soft">{formatMoney(l.avgCost, currency)}</td>
                        <td className="tabular whitespace-nowrap px-3 py-3.5 text-right font-semibold text-ink">{formatMoney(l.value, currency)}</td>
                        <td className="px-5 py-3.5 text-right sm:px-6">
                          {canManage ? (
                            <StockMovementDialog
                              products={productOptions.filter((p) => p.id === l.productId)}
                              warehouses={warehouseOptions}
                              levels={levelOptions}
                              currency={currency}
                              defaultWarehouseId={l.warehouseId}
                              initial={{ productId: l.productId, warehouseId: l.warehouseId, type: "adjustment" }}
                              trigger={
                                <Button variant="ghost" size="sm">
                                  <ClipboardCheck className="size-3.5" /> Ajuster
                                </Button>
                              }
                            />
                          ) : (
                            <span className="text-xs text-ink-muted">Lecture seule</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* ----------------------------- Mouvements ---------------------------- */}
        {view === "mouvements" && (
          <>
            {movements.length === 0 ? (
              <div className="p-5 sm:p-6">
                <EmptyState icon={<ArrowDownToLine />} title="Aucun mouvement" description="Les entrées, sorties, ventes et inventaires apparaîtront ici avec leur référence automatique." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-sm">
                  <thead>
                    <tr className="border-b border-line bg-slate-50/60 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      <th className="px-5 py-3 font-semibold sm:px-6">Date</th>
                      <th className="px-3 py-3 font-semibold">Référence</th>
                      <th className="px-3 py-3 font-semibold">Article</th>
                      <th className="px-3 py-3 font-semibold">Dépôt</th>
                      <th className="px-3 py-3 text-right font-semibold">Quantité</th>
                      <th className="px-3 py-3 font-semibold">Motif</th>
                      <th className="px-5 py-3 text-right font-semibold sm:px-6">Type</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {movements.map((m) => {
                      const qty = Number(m.quantity);
                      const positive = qty > 0;
                      return (
                        <tr key={m.id} className="transition-colors hover:bg-brand-50/30">
                          <td className="whitespace-nowrap px-5 py-3 text-ink-soft sm:px-6">{formatDate(m.occurredAt)}</td>
                          <td className="px-3 py-3">
                            <span className="font-semibold text-ink">{m.reference}</span>
                            {m.sourceReference && <p className="text-xs text-ink-muted">Source : {m.sourceReference}</p>}
                          </td>
                          <td className="px-3 py-3 text-ink-soft">{m.productName}</td>
                          <td className="px-3 py-3 text-ink-soft">{m.warehouseName}</td>
                          <td className={cn("tabular whitespace-nowrap px-3 py-3 text-right font-semibold", positive ? "text-accent-700" : "text-red-600")}>
                            {positive ? "+" : ""}
                            {formatQuantity(qty)} {m.productUnit}
                          </td>
                          <td className="px-3 py-3 text-ink-soft">
                            {m.reason ?? "—"}
                            {m.note && <p className="text-xs text-ink-muted">{m.note}</p>}
                          </td>
                          <td className="px-5 py-3 text-right sm:px-6">
                            <Badge tone={m.type === "in" || m.type === "transfer_in" ? "success" : m.type === "out" || m.type === "transfer_out" ? "warning" : "brand"}>
                              {STOCK_MOVEMENT_LABELS[m.type] ?? m.type}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* -------------------------------- Dépôts ----------------------------- */}
        {view === "depots" && (
          <CardContent className="grid grid-cols-1 gap-4 pt-5 sm:grid-cols-2 xl:grid-cols-3">
            {warehouses.map((w) => {
              const wLevels = levels.filter((l) => l.warehouseId === w.id);
              const wValue = wLevels.reduce((s, l) => s + l.value, 0);
              return (
                <div key={w.id} className="rounded-2xl border border-line bg-slate-50/40 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{w.name}</p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {w.reference}
                        {w.address ? ` · ${w.address}` : ""}
                      </p>
                    </div>
                    {w.isDefault && <Badge tone="brand">Principal</Badge>}
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-ink-muted">Valeur du stock</dt>
                      <dd className="tabular mt-0.5 font-bold text-ink">{formatMoney(wValue, currency)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-ink-muted">Références en stock</dt>
                      <dd className="tabular mt-0.5 font-bold text-ink">{wLevels.filter((l) => l.quantity > 0).length}</dd>
                    </div>
                  </dl>
                  <Link href={levelHref(w.id)} className="mt-4 inline-flex text-xs font-semibold text-brand-700 hover:underline">
                    Voir les niveaux de ce dépôt
                  </Link>
                </div>
              );
            })}
            {canManage && (
              <div className="flex min-h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-line p-4 text-center">
                <Warehouse className="mb-2 size-5 text-ink-muted" />
                <p className="text-sm font-medium text-ink-soft">Ajouter un point de vente ou un entrepôt</p>
                <div className="mt-3">
                  <WarehouseDialog />
                </div>
              </div>
            )}
          </CardContent>
        )}
      </Card>
    </div>
  );
}
