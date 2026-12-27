import Link from "next/link";
import { redirect } from "next/navigation";
import { UserPlus } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getEditorData } from "@/lib/queries/editor";
import { addDaysISO, todayISO } from "@/lib/money";
import { DocumentEditor } from "@/components/documents/document-editor";
import { EmptyState } from "@/components/ui/misc";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata = { title: "Nouveau devis" };

export default async function NewQuotePage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { organization, role } = await requireAuth();
  if (!can(role, "sales:manage")) redirect("/app/devis");
  const sp = await searchParams;
  const data = await getEditorData(organization.id);

  if (data.clients.length === 0) {
    return (
      <EmptyState
        icon={<UserPlus />}
        title="Créez d'abord un client"
        description="Un devis doit être adressé à un client. Ajoutez votre premier client, puis revenez créer votre devis."
        action={
          <Link href="/app/clients?nouveau=1" className={cn(buttonVariants())}>
            Ajouter un client
          </Link>
        }
        className="bg-white"
      />
    );
  }

  const client = data.clients.find((c) => c.id === sp.client) ?? null;
  const today = todayISO();

  return (
    <DocumentEditor
      mode="quote"
      clients={data.clients}
      products={data.products}
      taxRates={data.taxRates}
      defaultTaxRateBp={data.defaultTaxRateBp}
      baseCurrency={organization.baseCurrency}
      initial={{
        clientId: client?.id ?? "",
        firstDate: today,
        secondDate: addDaysISO(today, 30),
        currency: client?.currency ?? organization.baseCurrency,
        clientReference: "",
        notes: "",
        terms: "Devis valable 30 jours. Paiement à réception de facture.",
        lines: [],
      }}
    />
  );
}
