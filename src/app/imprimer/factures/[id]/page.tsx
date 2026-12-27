import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getInvoiceDetail } from "@/lib/queries/sales";
import { PrintToolbar } from "@/components/print-toolbar";
import { PrintDocument } from "@/components/documents/print-document";

export const metadata = { title: "Impression — Facture" };

export default async function PrintInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { organization } = await requireAuth();
  const { id } = await params;
  const detail = await getInvoiceDetail(organization.id, id);
  if (!detail || !detail.client) notFound();

  const { invoice, items, client } = detail;
  const isTicket = invoice.channel === "pos";
  const title = isTicket ? "TICKET DE CAISSE" : invoice.type === "credit_note" ? "AVOIR" : "FACTURE";
  const isDraft = invoice.status === "draft" || !invoice.reference;

  return (
    <>
      <PrintToolbar backHref={`/app/factures/${invoice.id}`} />
      <PrintDocument
        org={organization}
        client={client}
        title={title}
        reference={invoice.reference}
        issueDate={invoice.issueDate}
        secondDate={isTicket ? null : invoice.dueDate}
        secondDateLabel="Échéance"
        clientReference={isTicket ? null : invoice.clientReference}
        items={items}
        subtotal={invoice.subtotal}
        taxTotal={invoice.taxTotal}
        total={invoice.total}
        currency={invoice.currency}
        amountPaid={!isTicket && invoice.amountPaid > 0 ? invoice.amountPaid : undefined}
        notes={invoice.notes}
        terms={isTicket ? null : invoice.terms}
        draftLabel={isDraft ? "Brouillon — non émis" : undefined}
        showWords={!isTicket}
      />
    </>
  );
}
