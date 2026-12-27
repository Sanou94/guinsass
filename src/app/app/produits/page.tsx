import Link from "next/link";
import { Package, PackageX, Search, Wrench, X } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { getProductsList } from "@/lib/queries/products";
import { getTaxRates } from "@/lib/queries/common";
import { ProductDialog } from "@/components/products/product-dialog";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/misc";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PRODUCT_TYPES } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { cn, formatMoney, formatQuantity } from "@/lib/utils";

export const metadata = { title: "Produits & services" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; nouveau?: string }> }) {
  const { organization, role } = await requireAuth();
  const canManage = can(role, "products:manage");
  const sp = await searchParams;
  const query = (sp.q ?? "").toLowerCase();
  const [allRows, taxRates] = await Promise.all([getProductsList(organization.id), getTaxRates(organization.id)]);
  const rows = query
    ? allRows.filter(({ product }) => `${product.name} ${product.reference} ${product.barcode ?? ""}`.toLowerCase().includes(query))
    : allRows;
  const currency = organization.baseCurrency;
  const stockables = allRows.filter((r) => r.product.trackStock).length;
  const alerts = allRows.filter((r) => r.alert).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Commercial"
        title="Produits & services"
        description="Votre catalogue : prix, TVA, unités et suivi de stock. Chaque article reçoit une référence automatique."
        actions={
          canManage ? <ProductDialog defaultOpen={sp.nouveau === "1"} taxRates={taxRates} currency={currency} /> : undefined
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-soft">Articles au catalogue</p>
          <p className="tabular mt-1 font-display text-2xl font-extrabold text-ink">{allRows.length}</p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-soft">Biens stockables</p>
          <p className="tabular mt-1 font-display text-2xl font-extrabold text-ink">{stockables}</p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-soft">Alertes de stock</p>
          <p className={cn("tabular mt-1 font-display text-2xl font-extrabold", alerts > 0 ? "text-amber-600" : "text-accent-700")}>{alerts}</p>
        </Card>
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <form action="/app/produits" className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
            <Input name="q" defaultValue={sp.q ?? ""} placeholder="Rechercher un article, une référence…" className="pl-10 pr-10" aria-label="Rechercher un article" />
            {sp.q && (
              <Link href="/app/produits" className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted hover:bg-slate-100" aria-label="Effacer la recherche">
                <X className="size-3.5" />
              </Link>
            )}
          </form>
          <p className="text-xs text-ink-muted">{rows.length} article{rows.length > 1 ? "s" : ""}</p>
        </div>

        {rows.length === 0 ? (
          <div className="p-5 sm:p-6">
            <EmptyState
              icon={<Package />}
              title={sp.q ? "Aucun article trouvé" : "Votre catalogue est vide"}
              description={sp.q ? "Essayez un autre mot-clé." : "Ajoutez vos produits et services pour les retrouver en un clic dans vos devis, factures et ventes comptoir."}
              action={
                sp.q ? (
                  <Link href="/app/produits" className={buttonVariants({ variant: "outline" })}>
                    Effacer la recherche
                  </Link>
                ) : canManage ? (
                  <ProductDialog taxRates={taxRates} currency={currency} />
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-line bg-slate-50/60 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-5 py-3 font-semibold sm:px-6">Article</th>
                  <th className="px-3 py-3 font-semibold">Type</th>
                  <th className="px-3 py-3 text-right font-semibold">Prix de vente HT</th>
                  <th className="px-3 py-3 text-right font-semibold">TVA</th>
                  <th className="px-3 py-3 text-right font-semibold">Stock</th>
                  <th className="px-5 py-3 text-right font-semibold sm:px-6">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ product, stockQty, alert }) => (
                  <tr key={product.id} className="transition-colors hover:bg-brand-50/30">
                    <td className="px-5 py-3.5 sm:px-6">
                      <div className="flex items-center gap-3">
                        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", product.type === "service" ? "bg-brand-50 text-brand-700" : alert ? "bg-amber-50 text-amber-600" : "bg-accent-50 text-accent-700")}>
                          {product.type === "service" ? <Wrench className="size-4" /> : alert ? <PackageX className="size-4" /> : <Package className="size-4" />}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{product.name}</p>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {product.reference} · {product.unit}
                            {product.barcode ? ` · ${product.barcode}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <Badge tone={product.type === "service" ? "brand" : "neutral"}>{PRODUCT_TYPES[product.type] ?? product.type}</Badge>
                    </td>
                    <td className="tabular px-3 py-3.5 text-right font-semibold text-ink">{formatMoney(product.salePrice, currency)}</td>
                    <td className="tabular px-3 py-3.5 text-right text-ink-soft">{new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(product.taxRateBp / 100)} %</td>
                    <td className="px-3 py-3.5 text-right">
                      {product.trackStock ? (
                        <span className={cn("tabular font-semibold", alert ? "text-amber-700" : "text-ink")}>
                          {formatQuantity(stockQty)} {product.unit}
                          {alert && (
                            <Badge tone={stockQty <= 0 ? "danger" : "warning"} className="ml-2">
                              {stockQty <= 0 ? "Rupture" : "Seuil bas"}
                            </Badge>
                          )}
                        </span>
                      ) : (
                        <span className="text-ink-muted">Non suivi</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 sm:px-6">
                      <div className="flex justify-end">
                        {canManage && <ProductDialog product={product} taxRates={taxRates} currency={currency} />}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
