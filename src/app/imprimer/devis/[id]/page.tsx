import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getQuoteDetail } from "@/lib/queries/sales";
import { PrintToolbar } from "@/components/print-toolbar";
import { PrintDocument } from "@/components/documents/print-document";

export const metadata = { title: "Impression — Devis" };

export default async function PrintQuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { organization } = await requireAuth();
  const { id } = await params;
  const detail = await getQuoteDetail(organization.id, id);
  if (!detail || !detail.client) notFound();

  const { quote, items, client } = detail;
  const isDraft = quote.status === "draft" || !quote.reference;

  return (
    <>
      <PrintToolbar backHref={`/app/devis/${quote.id}`} />
      <PrintDocument
        org={organization}
        client={client}
        title="DEVIS"
        reference={quote.reference}
        issueDate={quote.issueDate}
        secondDate={quote.validUntil}
        secondDateLabel="Validité"
        clientReference={quote.clientReference}
        items={items}
        subtotal={quote.subtotal}
        taxTotal={quote.taxTotal}
        total={quote.total}
        currency={quote.currency}
        notes={quote.notes}
        terms={quote.terms}
        draftLabel={isDraft ? "Brouillon — non émis" : undefined}
        approval={!isDraft}
      />
    </>
  );
}
