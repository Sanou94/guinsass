import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FilePlus2, FileText, Mail, MapPin, Phone, Plus, ReceiptText, Wallet } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { getClientDetail } from "@/lib/queries/clients";
import { AGING_LABELS } from "@/lib/aging";
import { ClientDialog } from "@/components/clients/client-dialog";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { buttonVariants } from "@/components/ui/button";
import { CLIENT_TYPES, PAYMENT_METHODS } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { cn, formatDate, formatMoney, invoiceDisplayStatus, quoteDisplayStatus, todayISO } from "@/lib/utils";

export const metadata = { title: "Fiche client" };

export default async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { organization, role } = await requireAuth();
  const canManageClients = can(role, "clients:manage");
  const canManageSales = can(role, "sales:manage");
  const { id } = await params;
  const detail = await getClientDetail(organization.id, id);
  if (!detail) notFound();

  const { client, statement, aging, kpis, quotes, invoices, payments } = detail;
  const currency = client.currency;
  const limitUsage = client.creditLimit > 0 ? Math.min(100, Math.round((kpis.outstanding / client.creditLimit) * 100)) : 0;
  const today = todayISO();
  const maxAging = Math.max(aging.current, aging.d1_30, aging.d31_60, aging.d61_90, aging.d90plus, 1);

  return (
    <div className="space-y-6">
      <Link href="/app/clients" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-brand-700">
        <ArrowLeft className="size-4" /> Tous les clients
      </Link>

      <PageHeader
        eyebrow={`${client.reference} · ${CLIENT_TYPES[client.type] ?? client.type}`}
        title={client.name}
        description={[client.contactName, client.city].filter(Boolean).join(" · ") || "Fiche client"}
        actions={
          canManageClients || canManageSales ? (
            <>
              {canManageClients && <ClientDialog client={client} defaultCurrency={organization.baseCurrency} />}
              {canManageSales && (
                <Link href={`/app/devis/nouveau?client=${client.id}`} className={cn(buttonVariants({ variant: "outline" }))}>
                  <FilePlus2 className="size-4" /> Devis
                </Link>
              )}
              {canManageSales && (
                <Link href={`/app/factures/nouvelle?client=${client.id}`} className={cn(buttonVariants())}>
                  <Plus className="size-4" /> Nouvelle facture
                </Link>
              )}
            </>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Solde dû"
          value={formatMoney(kpis.outstanding, currency)}
          hint={kpis.overdue > 0 ? <span className="font-medium text-red-600">dont {formatMoney(kpis.overdue, currency)} en retard</span> : "Compte à jour"}
          icon={<Wallet />}
          tone={kpis.overdue > 0 ? "danger" : "accent"}
        />
        <StatCard label="Total facturé" value={formatMoney(kpis.invoicedTotal, currency)} hint={`${invoices.filter((i) => i.reference).length} facture(s) émise(s)`} icon={<ReceiptText />} tone="brand" />
        <StatCard label="Total encaissé" value={formatMoney(kpis.paidTotal, currency)} hint={`${payments.length} règlement(s)`} icon={<FileText />} tone="accent" />
        <Card className="p-5 sm:p-6">
          <p className="text-[13px] font-medium text-ink-soft">Plafond de crédit</p>
          <p className="tabular mt-3 font-display text-2xl font-extrabold text-ink">
            {client.creditLimit > 0 ? formatMoney(client.creditLimit, currency) : "Illimité"}
          </p>
          {client.creditLimit > 0 ? (
            <div className="mt-3">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div className={cn("h-full rounded-full transition-all", limitUsage >= 100 ? "bg-red-500" : limitUsage >= 80 ? "bg-amber-500" : "bg-accent-500")} style={{ width: `${limitUsage}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-ink-muted">
                {limitUsage} % utilisé{limitUsage >= 100 ? " — plafond atteint" : ""}
              </p>
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-ink-muted">Aucune limite définie pour ce client</p>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Relevé de compte */}
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Relevé de compte</CardTitle>
              <p className="mt-0.5 text-sm text-ink-soft">Factures, règlements et solde courant — {client.reference}</p>
            </div>
            <Badge tone={kpis.outstanding > 0 ? "warning" : "success"}>
              Solde : {formatMoney(kpis.outstanding, currency)}
            </Badge>
          </CardHeader>
          <CardContent className="px-0 pb-0 sm:px-0">
            {statement.length === 0 ? (
              <div className="px-5 pb-5 sm:px-6 sm:pb-6">
                <EmptyState icon={<ReceiptText />} title="Aucun mouvement" description="Les factures et règlements de ce client apparaîtront ici automatiquement." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-y border-line bg-slate-50/60 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      <th className="px-5 py-2.5 font-semibold sm:px-6">Date</th>
                      <th className="px-3 py-2.5 font-semibold">Pièce</th>
                      <th className="px-3 py-2.5 font-semibold">Libellé</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Débit</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Crédit</th>
                      <th className="px-5 py-2.5 text-right font-semibold sm:px-6">Solde</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {statement.map((row) => (
                      <tr key={`${row.type}-${row.id}`} className="transition-colors hover:bg-brand-50/30">
                        <td className="whitespace-nowrap px-5 py-3 text-ink-soft sm:px-6">{formatDate(row.date)}</td>
                        <td className="px-3 py-3">
                          {row.href ? (
                            <Link href={row.href} className="font-semibold text-brand-700 hover:underline">
                              {row.reference}
                            </Link>
                          ) : (
                            <span className="font-semibold text-ink">{row.reference}</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-ink-soft">{row.label}</td>
                        <td className="tabular px-3 py-3 text-right text-ink">{row.debit > 0 ? formatMoney(row.debit, row.currency) : "—"}</td>
                        <td className="tabular px-3 py-3 text-right text-accent-700">{row.credit > 0 ? formatMoney(row.credit, row.currency) : "—"}</td>
                        <td className="tabular px-5 py-3 text-right font-semibold text-ink sm:px-6">{formatMoney(row.balance, row.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Colonne latérale */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Balance âgée</CardTitle>
                <p className="mt-0.5 text-sm text-ink-soft">Répartition de l&apos;encours par ancienneté</p>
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
                      <div className={cn("h-full rounded-full", bucket.key === "current" ? "bg-accent-500" : bucket.key === "d1_30" ? "bg-gold-400" : "bg-red-500")} style={{ width: `${value > 0 ? Math.max(4, Math.round((value / maxAging) * 100)) : 0}%` }} />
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

          <Card>
            <CardHeader>
              <CardTitle>Coordonnées</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-start gap-2.5">
                <Mail className="mt-0.5 size-4 shrink-0 text-ink-muted" />
                <span className="break-all text-ink-soft">{client.email || "—"}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Phone className="mt-0.5 size-4 shrink-0 text-ink-muted" />
                <span className="text-ink-soft">{client.phone || "—"}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-ink-muted" />
                <span className="text-ink-soft">{[client.address, client.city].filter(Boolean).join(", ") || "—"}</span>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-line pt-3 text-xs">
                <div>
                  <dt className="text-ink-muted">NIF / IFU</dt>
                  <dd className="mt-0.5 font-medium text-ink">{client.taxId || "—"}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">RCCM / RC</dt>
                  <dd className="mt-0.5 font-medium text-ink">{client.tradeRegister || "—"}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Conditions</dt>
                  <dd className="mt-0.5 font-medium text-ink">{client.paymentTermsDays === 0 ? "Comptant" : `${client.paymentTermsDays} jours`}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Devise</dt>
                  <dd className="mt-0.5 font-medium text-ink">{client.currency}</dd>
                </div>
              </dl>
              {client.notes && <p className="rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-ink-soft">{client.notes}</p>}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Documents liés */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Devis du client</CardTitle>
            {canManageSales && (
              <Link href={`/app/devis/nouveau?client=${client.id}`} className="text-xs font-semibold text-brand-700 hover:underline">
                Nouveau devis
              </Link>
            )}
          </CardHeader>
          <CardContent>
            {quotes.length === 0 ? (
              <p className="rounded-xl bg-slate-50 px-4 py-4 text-sm text-ink-soft">Aucun devis pour ce client.</p>
            ) : (
              <ul className="divide-y divide-line">
                {quotes.slice(0, 5).map((q) => {
                  const st = quoteDisplayStatus(q);
                  return (
                    <li key={q.id}>
                      <Link href={`/app/devis/${q.id}`} className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:text-brand-700">
                        <div>
                          <p className="text-sm font-semibold">{q.reference ?? "Brouillon"}</p>
                          <p className="text-xs text-ink-muted">{formatDate(q.issueDate)}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="tabular text-sm font-semibold">{formatMoney(q.total, q.currency)}</span>
                          <Badge tone={st.tone}>{st.label}</Badge>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Factures du client</CardTitle>
            {canManageSales && (
              <Link href={`/app/factures/nouvelle?client=${client.id}`} className="text-xs font-semibold text-brand-700 hover:underline">
                Nouvelle facture
              </Link>
            )}
          </CardHeader>
          <CardContent>
            {invoices.length === 0 ? (
              <p className="rounded-xl bg-slate-50 px-4 py-4 text-sm text-ink-soft">Aucune facture pour ce client.</p>
            ) : (
              <ul className="divide-y divide-line">
                {invoices.slice(0, 6).map((inv) => {
                  const st = invoiceDisplayStatus(inv);
                  return (
                    <li key={inv.id}>
                      <Link href={`/app/factures/${inv.id}`} className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:text-brand-700">
                        <div>
                          <p className="text-sm font-semibold">{inv.reference ?? "Brouillon"}</p>
                          <p className="text-xs text-ink-muted">
                            {formatDate(inv.issueDate)} · échéance {inv.dueDate && inv.dueDate < today && inv.status !== "paid" ? <span className="font-medium text-red-600">{formatDate(inv.dueDate)}</span> : formatDate(inv.dueDate)}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="tabular text-sm font-semibold">{formatMoney(inv.total, inv.currency)}</span>
                          <Badge tone={st.tone}>{st.label}</Badge>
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

      {payments.length > 0 && (
        <p className="text-center text-xs text-ink-muted">
          Dernier règlement : {formatDate(payments[0].payment.date)} · {formatMoney(payments[0].payment.amount, payments[0].payment.currency)} · {PAYMENT_METHODS[payments[0].payment.method] ?? payments[0].payment.method}
        </p>
      )}
    </div>
  );
}
