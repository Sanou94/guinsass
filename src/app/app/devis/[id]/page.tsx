import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Printer,
  ReceiptText,
} from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { getQuoteDetail } from "@/lib/queries/sales";
import { can } from "@/lib/permissions";
import { QuoteStatusActions, IssueQuoteButton } from "@/components/documents/document-actions";
import { DocumentPreview } from "@/components/documents/document-preview";
import { Badge, Card, CardContent, CardHeader, CardTitle, PageHeader } from "@/components/ui/misc";
import { buttonVariants } from "@/components/ui/button";
import { CLIENT_TYPES } from "@/lib/constants";
import { cn, formatDate, formatDateLong, formatMoney, quoteDisplayStatus } from "@/lib/utils";

export const metadata = { title: "Devis" };

export default async function QuoteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { organization, role } = await requireAuth();
  const canManage = can(role, "sales:manage");
  const { id } = await params;
  const detail = await getQuoteDetail(organization.id, id);
  if (!detail) notFound();

  const { quote, items, client, convertedInvoice } = detail;
  const isDraft = quote.status === "draft" || !quote.reference;
  const st = quoteDisplayStatus(quote);

  return (
    <div className="space-y-6">
      <Link href="/app/devis" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-brand-700">
        <ArrowLeft className="size-4" /> Tous les devis
      </Link>

      <PageHeader
        eyebrow={`Devis ${quote.reference ?? "brouillon"}`}
        title={client?.name ?? "Client"}
        description={`Établi le ${formatDateLong(new Date(`${quote.issueDate}T00:00:00`))}${quote.validUntil ? ` · valable jusqu'au ${formatDate(quote.validUntil)}` : ""}`}
        actions={
          <>
            <Link href={`/imprimer/devis/${quote.id}`} target="_blank" className={cn(buttonVariants({ variant: "outline" }))}>
              <Printer className="size-4" /> Imprimer / PDF
            </Link>
            {isDraft ? (
              canManage && (
                <>
                  <Link href={`/app/devis/${quote.id}/modifier`} className={cn(buttonVariants({ variant: "outline" }))}>
                    <Pencil className="size-4" /> Modifier
                  </Link>
                  <IssueQuoteButton quoteId={quote.id} />
                </>
              )
            ) : canManage ? (
              <QuoteStatusActions quoteId={quote.id} status={quote.status} />
            ) : null}
          </>
        }
      />

      {isDraft && (
        <div className="flex flex-col gap-3 rounded-2xl border border-brand-100 bg-brand-50/70 px-4 py-3.5 text-sm text-brand-900 sm:flex-row sm:items-center sm:justify-between">
          <p>
            <span className="font-semibold">Brouillon non émis.</span> Modifiez librement le devis, puis émettez-le pour lui attribuer sa référence automatique.
          </p>
          {canManage && (
            <Link href={`/app/devis/${quote.id}/modifier`} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
              Modifier le brouillon <ArrowRight className="size-4" />
            </Link>
          )}
        </div>
      )}

      {convertedInvoice && (
        <div className="flex flex-col gap-3 rounded-2xl border border-accent-200 bg-accent-50 px-4 py-3.5 text-sm text-accent-800 sm:flex-row sm:items-center sm:justify-between">
          <p className="inline-flex items-center gap-2">
            <ReceiptText className="size-4.5 shrink-0" />
            Ce devis a été converti en facture{convertedInvoice.reference ? ` ${convertedInvoice.reference}` : " (brouillon)"}.
          </p>
          <Link href={`/app/factures/${convertedInvoice.id}`} className={cn(buttonVariants({ size: "sm", variant: "outline" }), "border-accent-200")}>
            Voir la facture <ArrowRight className="size-3.5" />
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <Card>
          <CardHeader className="flex-wrap gap-2">
            <div>
              <CardTitle>Détail du devis</CardTitle>
              <p className="mt-0.5 text-sm text-ink-soft">
                {items.length} ligne{items.length > 1 ? "s" : ""} · {quote.currency}
              </p>
            </div>
            <Badge tone={st.tone} className="px-3 py-1 text-xs">
              {st.label}
            </Badge>
          </CardHeader>
          <CardContent>
            <DocumentPreview
              items={items}
              currency={quote.currency}
              subtotal={quote.subtotal}
              taxTotal={quote.taxTotal}
              total={quote.total}
              notes={quote.notes}
              terms={quote.terms}
            />
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Suivi</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="relative space-y-5 border-l border-line pl-5">
                <li className="relative">
                  <span className="absolute -left-[26px] top-1 size-2.5 rounded-full border-2 border-white bg-brand-600 ring-2 ring-brand-100" />
                  <p className="text-sm font-semibold text-ink">Créé</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{formatDate(quote.createdAt)}</p>
                </li>
                <li className="relative">
                  <span className={cn("absolute -left-[26px] top-1 size-2.5 rounded-full border-2 border-white ring-2", quote.issuedAt ? "bg-brand-600 ring-brand-100" : "bg-slate-200 ring-slate-100")} />
                  <p className={cn("text-sm font-semibold", quote.issuedAt ? "text-ink" : "text-ink-muted")}>Émis</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{quote.issuedAt ? `${formatDate(quote.issuedAt)} · ${quote.reference}` : "En attente d'émission"}</p>
                </li>
                <li className="relative">
                  <span className={cn("absolute -left-[26px] top-1 size-2.5 rounded-full border-2 border-white ring-2", quote.acceptedAt ? "bg-accent-500 ring-accent-100" : "bg-slate-200 ring-slate-100")} />
                  <p className={cn("text-sm font-semibold", quote.acceptedAt ? "text-ink" : "text-ink-muted")}>Accepté par le client</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{quote.acceptedAt ? formatDate(quote.acceptedAt) : "En attente de réponse"}</p>
                </li>
                <li className="relative">
                  <span className={cn("absolute -left-[26px] top-1 size-2.5 rounded-full border-2 border-white ring-2", convertedInvoice ? "bg-accent-500 ring-accent-100" : "bg-slate-200 ring-slate-100")} />
                  <p className={cn("text-sm font-semibold", convertedInvoice ? "text-ink" : "text-ink-muted")}>Facturé</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{convertedInvoice ? (convertedInvoice.reference ?? "Facture brouillon") : "Pas encore converti"}</p>
                </li>
              </ol>
              {quote.validUntil && (
                <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-ink-soft">
                  <CalendarDays className="size-4 text-ink-muted" />
                  Valable jusqu&apos;au <span className="font-semibold text-ink">{formatDate(quote.validUntil)}</span>
                </div>
              )}
            </CardContent>
          </Card>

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
                {client.contactName && <p className="pl-6.5 text-ink-soft">{client.contactName}</p>}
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
                {quote.clientReference && (
                  <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-ink-soft">
                    Référence client : <span className="font-semibold text-ink">{quote.clientReference}</span>
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          <div className="rounded-2xl bg-gradient-to-br from-brand-900 to-brand-950 p-5 text-white">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">Montant du devis</p>
            <p className="tabular mt-1.5 font-display text-2xl font-extrabold">{formatMoney(quote.total, quote.currency)}</p>
            <p className="mt-1 text-xs text-white/60">TTC · TVA {formatMoney(quote.taxTotal, quote.currency)}</p>
            <p className="mt-3 text-xs text-white/70">Émis par {organization.name}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
