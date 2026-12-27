import Link from "next/link";
import { Plus, ReceiptText } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { getInvoicesList } from "@/lib/queries/sales";
import { can } from "@/lib/permissions";
import { Badge, Card, CardHeader, CardTitle, CardContent, EmptyState, PageHeader } from "@/components/ui/misc";
import { buttonVariants } from "@/components/ui/button";
import { AGING_LABELS, addToAging, emptyAging } from "@/lib/aging";
import { cn, formatDate, formatMoney, invoiceDisplayStatus, isOverdue, todayISO } from "@/lib/utils";

export const metadata = { title: "Factures" };

const FILTERS: Array<{ value: string; label: string }> = [
  { value: "toutes", label: "Toutes" },
  { value: "brouillon", label: "Brouillons" },
  { value: "a_encaisser", label: "À encaisser" },
  { value: "retard", label: "En retard" },
  { value: "payee", label: "Payées" },
];

function matchesFilter(inv: { status: string; dueDate: string | null; amountPaid: number; total: number }, filter: string): boolean {
  const overdue = isOverdue(inv);
  switch (filter) {
    case "brouillon":
      return inv.status === "draft";
    case "a_encaisser":
      return inv.status === "issued" || inv.status === "partial";
    case "retard":
      return overdue;
    case "payee":
      return inv.status === "paid";
    default:
      return true;
  }
}

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  const { organization, role } = await requireAuth();
  const canManage = can(role, "sales:manage");
  const sp = await searchParams;
  const filter = FILTERS.some((f) => f.value === sp.statut) ? (sp.statut as string) : "toutes";
  const all = await getInvoicesList(organization.id);
  const rows = all.filter((inv) => inv.status !== "cancelled" && matchesFilter(inv, filter));
  const currency = organization.baseCurrency;
  const today = todayISO();

  const standard = all.filter((inv) => inv.channel === "standard" && inv.status !== "draft" && inv.status !== "cancelled");
  const invoicedTotal = standard.reduce((s, inv) => s + inv.total, 0);
  const paidTotal = all.filter((inv) => inv.status !== "draft" && inv.status !== "cancelled").reduce((s, inv) => s + inv.amountPaid, 0);
  const receivables = standard.reduce((s, inv) => s + Math.max(0, inv.total - inv.amountPaid), 0);
  const overdueTotal = standard.reduce((s, inv) => s + (isOverdue(inv) ? inv.total - inv.amountPaid : 0), 0);

  const aging = emptyAging();
  for (const inv of standard) {
    const balance = inv.total - inv.amountPaid;
    if (balance > 0 && inv.status !== "paid") addToAging(aging, inv.dueDate, today, balance);
  }
  const maxAging = Math.max(aging.current, aging.d1_30, aging.d31_60, aging.d61_90, aging.d90plus, 1);

  function countFor(value: string): number {
    return all.filter((inv) => inv.status !== "cancelled" && matchesFilter(inv, value)).length;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Commercial"
        title="Factures"
        description="Émettez vos factures numérotées automatiquement, suivez les règlements et relancez les impayés."
        actions={
          canManage ? (
            <Link href="/app/factures/nouvelle" className={cn(buttonVariants())}>
              <Plus className="size-4" /> Nouvelle facture
            </Link>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-soft">Total facturé</p>
          <p className="tabular mt-1 font-display text-xl font-extrabold text-ink sm:text-2xl">{formatMoney(invoicedTotal, currency)}</p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-soft">Encaissé</p>
          <p className="tabular mt-1 font-display text-xl font-extrabold text-accent-700 sm:text-2xl">{formatMoney(paidTotal, currency)}</p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-soft">Reste à encaisser</p>
          <p className="tabular mt-1 font-display text-xl font-extrabold text-ink sm:text-2xl">{formatMoney(receivables, currency)}</p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-soft">En retard</p>
          <p className={cn("tabular mt-1 font-display text-xl font-extrabold sm:text-2xl", overdueTotal > 0 ? "text-red-600" : "text-accent-700")}>
            {formatMoney(overdueTotal, currency)}
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-line p-3 sm:p-4">
            {FILTERS.map((f) => {
              const active = filter === f.value;
              return (
                <Link
                  key={f.value}
                  href={f.value === "toutes" ? "/app/factures" : `/app/factures?statut=${f.value}`}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    active ? "bg-brand-700 text-white" : "bg-slate-100 text-ink-soft hover:bg-slate-200 hover:text-ink",
                  )}
                >
                  {f.label}
                  <span className={cn("tabular text-[11px]", active ? "text-white/70" : "text-ink-muted")}>{countFor(f.value)}</span>
                </Link>
              );
            })}
          </div>

          {rows.length === 0 ? (
            <div className="p-5 sm:p-6">
              <EmptyState
                icon={<ReceiptText />}
                title={all.length === 0 ? "Aucune facture pour le moment" : "Aucune facture dans cette vue"}
                description={
                  all.length === 0
                    ? "Créez votre première facture : la référence est générée automatiquement à l'émission."
                    : "Changez de filtre pour afficher d'autres factures."
                }
                action={
                  all.length === 0 ? (
                    canManage ? (
                      <Link href="/app/factures/nouvelle" className={cn(buttonVariants())}>
                        <Plus className="size-4" /> Nouvelle facture
                      </Link>
                    ) : undefined
                  ) : (
                    <Link href="/app/factures" className={cn(buttonVariants({ variant: "outline" }))}>
                      Voir toutes les factures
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
                    <th className="px-5 py-3 font-semibold sm:px-6">Référence</th>
                    <th className="px-3 py-3 font-semibold">Client</th>
                    <th className="px-3 py-3 font-semibold">Date</th>
                    <th className="px-3 py-3 font-semibold">Échéance</th>
                    <th className="px-3 py-3 text-right font-semibold">Montant TTC</th>
                    <th className="px-3 py-3 text-right font-semibold">Solde dû</th>
                    <th className="px-5 py-3 text-right font-semibold sm:px-6">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((inv) => {
                    const st = invoiceDisplayStatus(inv);
                    const late = isOverdue(inv);
                    const balance = Math.max(0, inv.total - inv.amountPaid);
                    return (
                      <tr key={inv.id} className="group transition-colors hover:bg-brand-50/30">
                        <td className="px-5 py-3.5 sm:px-6">
                          <Link href={`/app/factures/${inv.id}`} className="font-semibold text-ink group-hover:text-brand-700">
                            {inv.reference ?? "Brouillon"}
                          </Link>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-muted">
                            {inv.channel === "pos" && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold">Comptoir</span>}
                            {inv.type === "credit_note" && <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">Avoir</span>}
                            {inv.clientReference && <span>Réf. {inv.clientReference}</span>}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-ink-soft">{inv.clientName}</td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-ink-soft">{formatDate(inv.issueDate)}</td>
                        <td className={cn("whitespace-nowrap px-3 py-3.5", late ? "font-semibold text-red-600" : "text-ink-soft")}>
                          {formatDate(inv.dueDate)}
                        </td>
                        <td className="tabular whitespace-nowrap px-3 py-3.5 text-right font-semibold text-ink">{formatMoney(inv.total, inv.currency)}</td>
                        <td className={cn("tabular whitespace-nowrap px-3 py-3.5 text-right", balance > 0 ? "font-semibold text-ink" : "text-ink-muted")}>
                          {formatMoney(balance, inv.currency)}
                        </td>
                        <td className="px-5 py-3.5 text-right sm:px-6">
                          <Badge tone={st.tone}>{st.label}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Balance âgée</CardTitle>
                <p className="mt-0.5 text-sm text-ink-soft">Encours clients par ancienneté</p>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {AGING_LABELS.map((bucket) => {
                const value = aging[bucket.key];
                return (
                  <div key={bucket.key}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-ink-soft">{bucket.label}</span>
                      <span className={cn("tabular font-semibold", value > 0 ? "text-ink" : "text-ink-muted")}>{formatMoney(value, currency)}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn("h-full rounded-full", bucket.key === "current" ? "bg-accent-500" : bucket.key === "d1_30" ? "bg-gold-400" : "bg-red-500")}
                        style={{ width: `${value > 0 ? Math.max(4, Math.round((value / maxAging) * 100)) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              <div className="flex items-center justify-between border-t border-line pt-3 text-sm">
                <span className="font-semibold text-ink">Total dû</span>
                <span className="tabular font-bold text-ink">{formatMoney(aging.total, currency)}</span>
              </div>
            </CardContent>
          </Card>

          <div className="rounded-2xl bg-gradient-to-br from-brand-900 to-brand-950 p-5 text-white">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">Bon à savoir</p>
            <p className="mt-2 text-sm leading-relaxed text-white/80">
              À l&apos;émission d&apos;une facture, le stock des articles stockables est automatiquement déduit du dépôt principal.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
