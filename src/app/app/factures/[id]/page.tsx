import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Printer,
  Wallet,
} from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { getInvoiceDetail } from "@/lib/queries/sales";
import { getTreasuryAccountsWithBalance } from "@/lib/queries/common";
import { can } from "@/lib/permissions";
import { IssueInvoiceButton } from "@/components/documents/document-actions";
import { DocumentPreview } from "@/components/documents/document-preview";
import { PaymentDialog } from "@/components/documents/payment-dialog";
import { Badge, Card, CardContent, CardHeader, CardTitle, PageHeader } from "@/components/ui/misc";
import { buttonVariants } from "@/components/ui/button";
import { CLIENT_TYPES, PAYMENT_METHODS, TREASURY_TYPE_LABELS } from "@/lib/constants";
import { cn, formatDate, formatDateLong, formatMoney, invoiceDisplayStatus, isOverdue } from "@/lib/utils";

export const metadata = { title: "Facture" };

export default async function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { organization, role } = await requireAuth();
  const canManageSales = can(role, "sales:manage");
  const canRecordPayments = can(role, "payments:record");
  const { id } = await params;
  const [detail, accounts] = await Promise.all([getInvoiceDetail(organization.id, id), getTreasuryAccountsWithBalance(organization.id)]);
  if (!detail) notFound();

  const { invoice, items, client, payments } = detail;
  const isDraft = invoice.status === "draft" || !invoice.reference;
  const balance = Math.max(0, invoice.total - invoice.amountPaid);
  const st = invoiceDisplayStatus(invoice);
  const late = isOverdue(invoice);
  const isTicket = invoice.channel === "pos";
  const paidPct = invoice.total > 0 ? Math.min(100, Math.round((invoice.amountPaid / invoice.total) * 100)) : 0;
  const canPay = canRecordPayments && !isDraft && invoice.status !== "cancelled" && balance > 0;

  return (
    <div className="space-y-6">
      <Link href="/app/factures" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-brand-700">
        <ArrowLeft className="size-4" /> Toutes les factures
      </Link>

      <PageHeader
        eyebrow={`${isTicket ? "Ticket de caisse" : "Facture"} ${invoice.reference ?? "brouillon"}`}
        title={client?.name ?? "Client"}
        description={`Émise le ${formatDateLong(new Date(`${invoice.issueDate}T00:00:00`))}${invoice.dueDate ? ` · échéance le ${formatDate(invoice.dueDate)}` : ""}`}
        actions={
          <>
            <Link href={`/imprimer/factures/${invoice.id}`} target="_blank" className={cn(buttonVariants({ variant: "outline" }))}>
              <Printer className="size-4" /> Imprimer / PDF
            </Link>
            {isDraft ? (
              canManageSales && (
                <>
                  <Link href={`/app/factures/${invoice.id}/modifier`} className={cn(buttonVariants({ variant: "outline" }))}>
                    <Pencil className="size-4" /> Modifier
                  </Link>
                  <IssueInvoiceButton invoiceId={invoice.id} />
                </>
              )
            ) : (
              canPay && (
                <PaymentDialog
                  invoiceId={invoice.id}
                  currency={invoice.currency}
                  balance={balance}
                  accounts={accounts.map((a) => ({ id: a.id, name: a.name, type: a.type, reference: a.reference }))}
                />
              )
            )}
          </>
        }
      />

      {isDraft && (
        <div className="flex flex-col gap-3 rounded-2xl border border-brand-100 bg-brand-50/70 px-4 py-3.5 text-sm text-brand-900 sm:flex-row sm:items-center sm:justify-between">
          <p>
            <span className="font-semibold">Brouillon non émise.</span> L&apos;émission attribue la référence définitive et déduit du stock les biens stockables.
          </p>
          {canManageSales && (
            <Link href={`/app/factures/${invoice.id}/modifier`} className="shrink-0 text-sm font-semibold text-brand-700 hover:underline">
              Modifier le brouillon
            </Link>
          )}
        </div>
      )}

      {!isDraft && invoice.status === "paid" && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-accent-200 bg-accent-50 px-4 py-3.5 text-sm font-medium text-accent-800">
          <CheckCircle2 className="size-4.5 shrink-0" />
          Facture entièrement réglée. Merci !
        </div>
      )}

      {late && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm font-medium text-red-700">
          <AlertTriangle className="size-4.5 shrink-0" />
          Facture échue depuis le {formatDate(invoice.dueDate)} — solde de {formatMoney(balance, invoice.currency)} à recouvrer.
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="min-w-0">
          <CardHeader className="flex-wrap gap-2">
            <div>
              <CardTitle>Détail de la facture</CardTitle>
              <p className="mt-0.5 text-sm text-ink-soft">
                {items.length} ligne{items.length > 1 ? "s" : ""} · {invoice.currency}
              </p>
            </div>
            <Badge tone={st.tone} className="px-3 py-1 text-xs">
              {st.label}
            </Badge>
          </CardHeader>
          <CardContent>
            <DocumentPreview
              items={items}
              currency={invoice.currency}
              subtotal={invoice.subtotal}
              taxTotal={invoice.taxTotal}
              total={invoice.total}
              notes={invoice.notes}
              terms={invoice.terms}
            />
          </CardContent>
        </Card>

        <div className="space-y-6">
          {/* Règlement */}
          <Card>
            <CardHeader>
              <CardTitle>Règlement</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-ink-soft">Total TTC</span>
                <span className="tabular font-semibold text-ink">{formatMoney(invoice.total, invoice.currency)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-ink-soft">Déjà encaissé</span>
                <span className="tabular font-semibold text-accent-700">{formatMoney(invoice.amountPaid, invoice.currency)}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div className={cn("h-full rounded-full transition-all", paidPct >= 100 ? "bg-accent-500" : "bg-brand-600")} style={{ width: `${paidPct}%` }} />
              </div>
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-3">
                <span className="text-sm font-semibold text-ink">Solde restant dû</span>
                <span className={cn("tabular font-display text-lg font-extrabold", balance > 0 ? (late ? "text-red-600" : "text-ink") : "text-accent-700")}>
                  {formatMoney(balance, invoice.currency)}
                </span>
              </div>
              {canPay && (
                <div className="pt-1 [&>button]:w-full">
                  <PaymentDialog
                    invoiceId={invoice.id}
                    currency={invoice.currency}
                    balance={balance}
                    accounts={accounts.map((a) => ({ id: a.id, name: a.name, type: a.type, reference: a.reference }))}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Règlements enregistrés */}
          {payments.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Paiements reçus</CardTitle>
                <span className="text-xs text-ink-muted">{payments.length}</span>
              </CardHeader>
              <CardContent>
                <ul className="divide-y divide-line">
                  {payments.map(({ payment, accountName }) => (
                    <li key={payment.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">{formatMoney(payment.amount, payment.currency)}</p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {formatDate(payment.date)} · {PAYMENT_METHODS[payment.method] ?? payment.method}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {payment.reference}
                          {accountName ? ` · ${accountName}` : ""}
                        </p>
                        {payment.note && <p className="mt-1 text-xs text-ink-soft">{payment.note}</p>}
                      </div>
                      <Wallet className="mt-0.5 size-4 shrink-0 text-accent-600" />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {/* Client */}
          {client && (
            <Card>
              <CardHeader>
                <CardTitle>Client</CardTitle>
                <Link href={`/app/clients/${client.id}`} className="text-xs font-semibold text-brand-700 hover:underline">
                  Fiche client
                </Link>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-start gap-2.5">
                  <Building2 className="mt-0.5 size-4 shrink-0 text-ink-muted" />
                  <div>
                    <p className="font-semibold text-ink">{client.name}</p>
                    <p className="text-xs text-ink-muted">
                      {client.reference} · {CLIENT_TYPES[client.type] ?? client.type}
                    </p>
                  </div>
                </div>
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
                {invoice.clientReference && (
                  <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-ink-soft">
                    Référence client : <span className="font-semibold text-ink">{invoice.clientReference}</span>
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
