import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CircleDollarSign,
  Clock,
  FileText,
  PackageX,
  Plus,
  ReceiptText,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getDashboardData } from "@/lib/queries/dashboard";
import { formatDate, formatDateLong, formatMoney, formatNumber, formatQuantity, invoiceDisplayStatus } from "@/lib/utils";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata = { title: "Tableau de bord" };

export default async function DashboardPage() {
  const { organization, user, role } = await requireAuth();
  const canOperateCash = can(role, "cash:operate");
  const canManageSales = can(role, "sales:manage");
  const data = await getDashboardData(organization.id);
  const { kpis, chart, recentInvoices, dueInvoices, aging, alerts } = data;
  const currency = organization.baseCurrency;
  const maxChart = Math.max(...chart.map((c) => Math.max(c.invoiced, c.collected)), 1);
  const collectionRate = kpis.yearInvoiced > 0 ? Math.round((kpis.yearCollected / kpis.yearInvoiced) * 100) : 0;
  const firstName = user.name.split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tableau de bord"
        title={`Bonjour ${firstName} 👋`}
        description={`Voici l'activité de ${organization.name} — ${formatDateLong()}.`}
        actions={
          canOperateCash || canManageSales ? (
            <>
              {canOperateCash && (
                <Link href="/app/caisse" className={cn(buttonVariants({ variant: "outline" }))}>
                  <Wallet className="size-4" /> Vente comptoir
                </Link>
              )}
              {canManageSales && (
                <Link href="/app/factures/nouvelle" className={cn(buttonVariants())}>
                  <Plus className="size-4" /> Nouvelle facture
                </Link>
              )}
            </>
          ) : undefined
        }
      />

      {/* Indicateurs clés */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={`Chiffre d'affaires ${data.year}`}
          value={formatMoney(kpis.yearInvoiced, currency)}
          hint={
            <span className="inline-flex items-center gap-1 text-accent-700">
              <TrendingUp className="size-3.5" /> Factures émises sur l&apos;exercice
            </span>
          }
          icon={<ReceiptText />}
          tone="brand"
          href="/app/factures"
        />
        <StatCard
          label="Encaissé cette année"
          value={formatMoney(kpis.yearCollected, currency)}
          hint={`${collectionRate} % du chiffre d'affaires facturé`}
          icon={<CircleDollarSign />}
          tone="accent"
          href="/app/finance"
        />
        <StatCard
          label="Créances clients"
          value={formatMoney(kpis.receivables, currency)}
          hint={
            kpis.overdue > 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-red-600">
                <AlertTriangle className="size-3.5" /> dont {formatMoney(kpis.overdue, currency)} en retard
              </span>
            ) : (
              "Aucune facture échue"
            )
          }
          icon={<Wallet />}
          tone={kpis.overdue > 0 ? "danger" : "gold"}
          href="/app/finance"
        />
        <StatCard
          label="Valeur du stock"
          value={formatMoney(kpis.stockValue, currency)}
          hint={
            alerts.length > 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                <PackageX className="size-3.5" /> {alerts.length} alerte{alerts.length > 1 ? "s" : ""} de stock
              </span>
            ) : (
              `${formatNumber(kpis.trackedProductsCount)} produits suivis`
            )
          }
          icon={<Boxes />}
          tone="gold"
          href="/app/stock"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Graphique */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Chiffre d&apos;affaires</CardTitle>
              <p className="mt-0.5 text-sm text-ink-soft">Facturé et encaissé sur les 6 derniers mois</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-ink-soft">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-brand-600" /> Facturé
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-accent-500" /> Encaissé
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex h-56 items-end gap-3 sm:gap-5">
              {chart.map((month) => {
                const hInvoiced = Math.max(4, Math.round((month.invoiced / maxChart) * 100));
                const hCollected = Math.max(4, Math.round((month.collected / maxChart) * 100));
                return (
                  <div key={month.key} className="flex h-full flex-1 flex-col justify-end gap-2">
                    <div className="flex h-full items-end justify-center gap-1.5 sm:gap-2">
                      <div
                        className="group relative w-4 rounded-t-lg bg-brand-600 transition-all hover:bg-brand-700 sm:w-6"
                        style={{ height: `${month.invoiced > 0 ? hInvoiced : 2}%` }}
                        title={`Facturé : ${formatMoney(month.invoiced, currency)}`}
                      >
                        {month.invoiced > 0 && (
                          <span className="tabular absolute -top-6 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-1.5 py-0.5 text-[10px] font-semibold text-white group-hover:block">
                            {formatMoney(month.invoiced, currency)}
                          </span>
                        )}
                      </div>
                      <div
                        className="w-4 rounded-t-lg bg-accent-500/85 transition-all hover:bg-accent-600 sm:w-6"
                        style={{ height: `${month.collected > 0 ? hCollected : 2}%` }}
                        title={`Encaissé : ${formatMoney(month.collected, currency)}`}
                      />
                    </div>
                    <span className="text-center text-[11px] font-medium capitalize text-ink-muted">{month.label}</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-ink-muted">Devis en attente</p>
                <p className="mt-0.5 text-sm font-bold text-ink">
                  {kpis.pendingQuotesCount} · {formatMoney(kpis.pendingQuotesTotal, currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Clients actifs</p>
                <p className="mt-0.5 text-sm font-bold text-ink">{formatNumber(kpis.clientsCount)}</p>
              </div>
              <div className="hidden sm:block">
                <p className="text-xs text-ink-muted">Taux d&apos;encaissement</p>
                <p className="mt-0.5 text-sm font-bold text-ink">{collectionRate} %</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* À encaisser */}
        <Card className="flex flex-col">
          <CardHeader>
            <div>
              <CardTitle>À encaisser</CardTitle>
              <p className="mt-0.5 text-sm text-ink-soft">Échéances les plus proches</p>
            </div>
            <Link href="/app/finance" className="text-xs font-semibold text-brand-700 hover:underline">
              Tout voir
            </Link>
          </CardHeader>
          <CardContent className="flex-1">
            {dueInvoices.length === 0 ? (
              <EmptyState icon={<Wallet />} title="Tout est encaissé" description="Aucune facture en attente de règlement." className="py-8" />
            ) : (
              <ul className="divide-y divide-line">
                {dueInvoices.map((inv) => {
                  const late = !!inv.dueDate && inv.dueDate < new Date().toISOString().slice(0, 10);
                  return (
                    <li key={inv.id}>
                      <Link href={`/app/factures/${inv.id}`} className="group flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink group-hover:text-brand-700">{inv.clientName}</p>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {inv.reference ?? "Brouillon"} · échéance {formatDate(inv.dueDate)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="tabular text-sm font-bold text-ink">{formatMoney(inv.total - inv.amountPaid, inv.currency)}</p>
                          <span className={cn("mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold", late ? "text-red-600" : "text-ink-muted")}>
                            {late ? <AlertTriangle className="size-3" /> : <Clock className="size-3" />}
                            {late ? "En retard" : `Échéance ${formatDate(inv.dueDate)}`}
                          </span>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Dernières factures */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Dernières factures</CardTitle>
              <p className="mt-0.5 text-sm text-ink-soft">Les documents récemment créés</p>
            </div>
            <Link href="/app/factures" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
              Toutes les factures <ArrowRight className="size-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="px-0 pb-2 sm:px-0">
            {recentInvoices.length === 0 ? (
              <div className="px-5 sm:px-6">
                <EmptyState
                  icon={<FileText />}
                  title="Aucune facture pour le moment"
                  description="Créez votre première facture : elle sera numérotée automatiquement."
                  action={
                    canManageSales ? (
                      <Link href="/app/factures/nouvelle" className={cn(buttonVariants())}>
                        <Plus className="size-4" /> Nouvelle facture
                      </Link>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead>
                    <tr className="border-y border-line bg-slate-50/60 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      <th className="px-5 py-2.5 font-semibold sm:px-6">Référence</th>
                      <th className="px-3 py-2.5 font-semibold">Client</th>
                      <th className="px-3 py-2.5 font-semibold">Date</th>
                      <th className="px-5 py-2.5 text-right font-semibold sm:px-6">Montant</th>
                      <th className="px-5 py-2.5 text-right font-semibold sm:px-6">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {recentInvoices.map((inv) => {
                      const st = invoiceDisplayStatus(inv);
                      return (
                        <tr key={inv.id} className="group transition-colors hover:bg-brand-50/30">
                          <td className="px-5 py-3 sm:px-6">
                            <Link href={`/app/factures/${inv.id}`} className="font-semibold text-ink group-hover:text-brand-700">
                              {inv.reference ?? "Brouillon"}
                            </Link>
                          </td>
                          <td className="px-3 py-3 text-ink-soft">{inv.clientName}</td>
                          <td className="px-3 py-3 text-ink-soft">{formatDate(inv.issueDate)}</td>
                          <td className="tabular px-5 py-3 text-right font-semibold text-ink sm:px-6">{formatMoney(inv.total, inv.currency)}</td>
                          <td className="px-5 py-3 text-right sm:px-6">
                            <Badge tone={st.tone}>{st.label}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Alertes & raccourcis */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Alertes de stock</CardTitle>
                <p className="mt-0.5 text-sm text-ink-soft">Produits au seuil ou en rupture</p>
              </div>
              <Link href="/app/stock" className="text-xs font-semibold text-brand-700 hover:underline">
                Gérer
              </Link>
            </CardHeader>
            <CardContent>
              {alerts.length === 0 ? (
                <div className="flex items-center gap-3 rounded-xl bg-accent-50 px-4 py-3 text-sm text-accent-800">
                  <Boxes className="size-4.5 shrink-0" /> Tous les stocks sont au-dessus du seuil.
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {alerts.slice(0, 4).map((a) => (
                    <li key={a.productId} className="flex items-center justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50/60 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{a.productName}</p>
                        <p className="text-xs text-ink-muted">
                          {a.reference} · seuil {formatQuantity(a.reorderPoint)} {a.unit}
                        </p>
                      </div>
                      <Badge tone={a.quantity <= 0 ? "danger" : "warning"}>
                        {formatQuantity(a.quantity)} {a.unit}
                      </Badge>
                    </li>
                  ))}
                  {alerts.length > 4 && (
                    <li className="pt-1 text-center text-xs text-ink-muted">
                      + {alerts.length - 4} autre{alerts.length - 4 > 1 ? "s" : ""} alerte{alerts.length - 4 > 1 ? "s" : ""}
                    </li>
                  )}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="overflow-hidden bg-gradient-to-br from-brand-900 to-brand-950 text-white">
            <div className="p-5 sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-300">Balance âgée</p>
              <p className="mt-2 font-display text-2xl font-extrabold">{formatMoney(aging.total, currency)}</p>
              <p className="mt-1 text-sm text-white/65">Encours clients à recouvrer</p>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-white/10 px-3 py-2.5">
                  <p className="text-white/60">En retard</p>
                  <p className="tabular mt-0.5 font-bold">{formatMoney(aging.d1_30 + aging.d31_60 + aging.d61_90 + aging.d90plus, currency)}</p>
                </div>
                <div className="rounded-xl bg-white/10 px-3 py-2.5">
                  <p className="text-white/60">+ de 60 jours</p>
                  <p className="tabular mt-0.5 font-bold">{formatMoney(aging.d61_90 + aging.d90plus, currency)}</p>
                </div>
              </div>
              <Link href="/app/finance" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-gold-300 hover:text-gold-200">
                Analyser les impayés <ArrowUpRight className="size-4" />
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
