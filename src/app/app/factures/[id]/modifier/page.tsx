import { notFound, redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getEditorData } from "@/lib/queries/editor";
import { getInvoiceDetail } from "@/lib/queries/sales";
import { can } from "@/lib/permissions";
import { amountToInput } from "@/lib/money";
import { DocumentEditor } from "@/components/documents/document-editor";

export const metadata = { title: "Modifier la facture" };

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { organization, role } = await requireAuth();
  const { id } = await params;
  if (!can(role, "sales:manage")) redirect(`/app/factures/${id}`);
  const [detail, data] = await Promise.all([getInvoiceDetail(organization.id, id), getEditorData(organization.id)]);
  if (!detail) notFound();
  if (detail.invoice.status !== "draft") redirect(`/app/factures/${id}`);

  const { invoice, items } = detail;

  return (
    <DocumentEditor
      mode="invoice"
      clients={data.clients}
      products={data.products}
      taxRates={data.taxRates}
      defaultTaxRateBp={data.defaultTaxRateBp}
      baseCurrency={organization.baseCurrency}
      initial={{
        id: invoice.id,
        clientId: invoice.clientId,
        firstDate: invoice.issueDate,
        secondDate: invoice.dueDate ?? "",
        currency: invoice.currency,
        clientReference: invoice.clientReference ?? "",
        notes: invoice.notes ?? "",
        terms: invoice.terms ?? "",
        lines: items.map((item) => ({
          key: item.id,
          productId: item.productId,
          description: item.description,
          quantity: String(Number(item.quantity)),
          unit: item.unit,
          unitPrice: amountToInput(item.unitPrice, invoice.currency),
          taxRateBp: item.taxRateBp,
          discountPercent: String(Number(item.discountPercent)),
        })),
      }}
    />
  );
}
