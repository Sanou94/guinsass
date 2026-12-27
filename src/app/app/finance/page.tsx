import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  Building2,
  CircleDollarSign,
  Landmark,
  Smartphone,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { getFinanceData } from "@/lib/queries/finance";
import { AGING_LABELS } from "@/lib/aging";
import { TreasuryAccountDialog } from "@/components/finance/treasury-dialog";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { PAYMENT_METHODS, TREASURY_TYPE_LABELS } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { cn, formatDate, formatMoney } from "@/lib/utils";

export const metadata = { title: "Finance" };

const ACCOUNT_ICONS: Record<string, typeof Landmark> = {
  bank: Landmark,
  cash: Building2,
  mobile_money: Smartphone,
};

export default async function FinancePage() {
  const { organization, role } = await requireAuth();
  const canManageAccounts = can(role, "treasury:manage");
  const data = await getFinanceData(organization.id);
  const currency = organization.baseCurrency;
  const {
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
  } = data;
  const maxAging = Math.max(aging.current, aging.d1_30, aging.d31_60, aging.d61_90, aging.d90plus, 1);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance"
        title="Trésorerie & créances"
        description="Vos soldes bancaires, caisses et Mobile Money, vos encours clients et la balance âgée — en un coup d'œil."
        actions={canManageAccounts ? <TreasuryAccountDialog defaultCurrency={currency} /> : undefined}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Trésorerie disponible"
          value={formatMoney(treasuryTotal, currency)}
          hint={`Banque ${formatMoney(bankTotal, currency)} · Caisse ${formatMoney(cashTotal, currency)}${mobileTotal > 0 ? ` · Mobile ${formatMoney(mobileTotal, currency)}` : ""}`}
          icon={<Landmark />}
          tone="brand"
        />
        <StatCard
          label="Créances clients"
          value={formatMoney(receivables, currency)}
          hint={debtors.length > 0 ? `${debtors.length} client${debtors.length > 1 ? "s" : ""} débiteur${debtors.length > 1 ? "s" : ""}` : "Aucun encours client"}
          icon={<Wallet />}
          tone="gold"
        />
        <StatCard
          label="Retards de paiement"
          value={formatMoney(overdue, currency)}
          hint={overdue > 0 ? <span className="font-medium text-red-600">À relancer sans attendre</span> : "Aucune facture échue"}
          icon={<AlertTriangle />}
          tone={overdue > 0 ? "danger" : "accent"}
        />
        <StatCard
          label={`Encaissements ${new Date().getFullYear()}`}
          value={formatMoney(paidThisYear, currency)}
          hint={
            <span className="inline-flex items-center gap-1 text-accent-700">
              <TrendingUp className="size-3.5" /> Tous modes de paiement
            </span>
          }
          icon={<CircleDollarSign />}
          tone="accent"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {/* Comptes de trésorerie */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Comptes de trésorerie</CardTitle>
                <p className="mt-0.5 text-sm text-ink-soft">Soldes calculés à partir des soldes d&apos;ouverture et des encaissements.</p>
              </div>
              {canManageAccounts && (
                <span className="hidden sm:inline-flex">
                  <TreasuryAccountDialog defaultCurrency={currency} />
                </span>
              )}
            </CardHeader>
            <CardContent>
              {accounts.length === 0 ? (
                <EmptyState
                  icon={<Landmark />}
                  title="Aucun compte de trésorerie"
                  description="Ajoutez votre compte bancaire, votre caisse ou votre compte Mobile Money pour suivre vos soldes."
                  action={canManageAccounts ? <TreasuryAccountDialog defaultCurrency={currency} /> : undefined}
                  className="py-8"
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {accounts.map((account) => {
                    const Icon = ACCOUNT_ICONS[account.type] ?? Landmark;
                    return (
                      <div key={account.id} className="flex flex-col justify-between rounded-2xl border border-line bg-gradient-to-br from-slate-50/80 to-white p-4">
                        <div className="flex items-start gap-3">
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                            <Icon className="size-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">{account.name}</p>
                            <p className="mt-0.5 text-xs text-ink-muted">
                              {account.reference} · {TREASURY_TYPE_LABELS[account.type] ?? account.type}
                            </p>
                          </div>
                        </div>
                        <div className="mt-4">
                          <p className="tabular font-display text-xl font-extrabold text-ink">{formatMoney(account.balance, currency)}</p>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <p className="truncate text-[11px] text-ink-muted">
                              {account.bankName || account.accountNumber
                                ? [account.bankName, account.accountNumber].filter(Boolean).join(" · ")
                                : account.currency}
                            </p>
                            {account.isDefault && <Badge tone="brand">Principal</Badge>}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Derniers règlements */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Derniers règlements</CardTitle>
                <p className="mt-0.5 text-sm text-ink-soft">Encaissements reçus, toutes factures confondues.</p>
              </div>
              <Link href="/app/factures?statut=a_encaisser" className="text-xs font-semibold text-brand-700 hover:underline">
                Factures à encaisser
              </Link>
            </CardHeader>
            <CardContent className="px-0 pb-0 sm:px-0">
              {recentPayments.length === 0 ? (
                <div className="px-5 pb-5 sm:px-6 sm:pb-6">
                  <EmptyState icon={<ArrowDownLeft />} title="Aucun règlement" description="Les paiements enregistrés sur vos factures apparaîtront ici." className="py-8" />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead>
                      <tr className="border-y border-line bg-slate-50/60 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        <th className="px-5 py-2.5 font-semibold sm:px-6">Date</th>
                        <th className="px-3 py-2.5 font-semibold">Référence</th>
                        <th className="px-3 py-2.5 font-semibold">Client</th>
                        <th className="px-3 py-2.5 font-semibold">Mode</th>
                        <th className="px-3 py-2.5 font-semibold">Compte</th>
                        <th className="px-5 py-2.5 text-right font-semibold sm:px-6">Montant</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {recentPayments.map((p) => (
                        <tr key={p.id} className="transition-colors hover:bg-brand-50/30">
                          <td className="whitespace-nowrap px-5 py-3 text-ink-soft sm:px-6">{formatDate(p.date)}</td>
                          <td className="px-3 py-3">
                            {p.invoiceId ? (
                              <Link href={`/app/factures/${p.invoiceId}`} className="font-semibold text-brand-700 hover:underline">
                                {p.reference}
                              </Link>
                            ) : (
                              <span className="font-semibold text-ink">{p.reference}</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-ink-soft">{p.clientName}</td>
                          <td className="px-3 py-3 text-ink-soft">{PAYMENT_METHODS[p.method] ?? p.method}</td>
                          <td className="px-3 py-3 text-ink-soft">{p.accountName ?? "—"}</td>
                          <td className="tabular whitespace-nowrap px-5 py-3 text-right font-semibold text-accent-700 sm:px-6">
                            +{formatMoney(p.amount, p.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Colonne latérale */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Balance âgée</CardTitle>
                <p className="mt-0.5 text-sm text-ink-soft">Encours clients par ancienneté d&apos;échéance</p>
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
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn("h-full rounded-full", bucket.key === "current" ? "bg-accent-500" : bucket.key === "d1_30" ? "bg-gold-400" : "bg-red-500")}
                        style={{ width: `${value > 0 ? Math.max(4, Math.round((value / maxAging) * 100)) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              <div className="flex items-center justify-between border-t border-line pt-3 text-sm">
                <span className="font-semibold text-ink">Total créances</span>
                <span className="tabular font-bold text-ink">{formatMoney(aging.total, currency)}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Users className="size-4.5 text-brand-700" />
                <CardTitle>Principaux débiteurs</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {debtors.length === 0 ? (
                <div className="rounded-xl bg-accent-50 px-4 py-3 text-sm text-accent-800">Aucun client ne vous doit d&apos;argent. 🎉</div>
              ) : (
                <ul className="divide-y divide-line">
                  {debtors.slice(0, 6).map((d) => (
                    <li key={d.clientId} className="py-3 first:pt-0 last:pb-0">
                      <Link href={`/app/clients/${d.clientId}`} className="group flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink group-hover:text-brand-700">{d.clientName}</p>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {d.overdue > 0 ? (
                              <span className="font-medium text-red-600">Dont {formatMoney(d.overdue, currency)} en retard</span>
                            ) : d.oldestDueDate ? (
                              `Échéance la plus proche : ${formatDate(d.oldestDueDate)}`
                            ) : (
                              "Sans échéance"
                            )}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="tabular text-sm font-bold text-ink">{formatMoney(d.outstanding, currency)}</p>
                          {d.overdue > 0 && <Badge tone="danger" className="mt-1">En retard</Badge>}
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <div className="rounded-2xl bg-gradient-to-br from-brand-900 to-brand-950 p-5 text-white">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">Lecture rapide</p>
            <p className="mt-2 text-2xl font-extrabold">
              {receivables > 0 ? `${Math.round((overdue / receivables) * 100)} %` : "0 %"}
            </p>
            <p className="mt-1 text-sm text-white/65">de vos créances sont échues. Priorisez les relances sur les tranches + 60 jours.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
