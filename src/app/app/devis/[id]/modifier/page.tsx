import { notFound, redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getEditorData } from "@/lib/queries/editor";
import { getQuoteDetail } from "@/lib/queries/sales";
import { can } from "@/lib/permissions";
import { amountToInput } from "@/lib/money";
import { DocumentEditor } from "@/components/documents/document-editor";

export const metadata = { title: "Modifier le devis" };

export default async function EditQuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { organization, role } = await requireAuth();
  const { id } = await params;
  if (!can(role, "sales:manage")) redirect(`/app/devis/${id}`);
  const [detail, data] = await Promise.all([getQuoteDetail(organization.id, id), getEditorData(organization.id)]);
  if (!detail) notFound();
  if (detail.quote.status !== "draft") redirect(`/app/devis/${id}`);

  const { quote, items } = detail;

  return (
    <DocumentEditor
      mode="quote"
      clients={data.clients}
      products={data.products}
      taxRates={data.taxRates}
      defaultTaxRateBp={data.defaultTaxRateBp}
      baseCurrency={organization.baseCurrency}
      initial={{
        id: quote.id,
        clientId: quote.clientId,
        firstDate: quote.issueDate,
        secondDate: quote.validUntil ?? "",
        currency: quote.currency,
        clientReference: quote.clientReference ?? "",
        notes: quote.notes ?? "",
        terms: quote.terms ?? "",
        lines: items.map((item) => ({
          key: item.id,
          productId: item.productId,
          description: item.description,
          quantity: String(Number(item.quantity)),
          unit: item.unit,
          unitPrice: amountToInput(item.unitPrice, quote.currency),
          taxRateBp: item.taxRateBp,
          discountPercent: String(Number(item.discountPercent)),
        })),
      }}
    />
  );
}
