import Link from "next/link";
import { ArrowRight, FileText, Plus } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { getQuotesList } from "@/lib/queries/sales";
import { can } from "@/lib/permissions";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/misc";
import { buttonVariants } from "@/components/ui/button";
import { cn, formatDate, formatMoney, quoteDisplayStatus, todayISO } from "@/lib/utils";

export const metadata = { title: "Devis" };

const FILTERS: Array<{ value: string; label: string }> = [
  { value: "tous", label: "Tous" },
  { value: "brouillon", label: "Brouillons" },
  { value: "envoye", label: "Envoyés" },
  { value: "accepte", label: "Acceptés" },
  { value: "facture", label: "Facturés" },
  { value: "refuse", label: "Refusés" },
];

function matchesFilter(status: string, filter: string): boolean {
  switch (filter) {
    case "brouillon":
      return status === "draft";
    case "envoye":
      return status === "sent";
    case "accepte":
      return status === "accepted";
    case "facture":
      return status === "converted";
    case "refuse":
      return status === "declined";
    default:
      return true;
  }
}

export default async function QuotesPage({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  const { organization, role } = await requireAuth();
  const canManage = can(role, "sales:manage");
  const sp = await searchParams;
  const filter = FILTERS.some((f) => f.value === sp.statut) ? (sp.statut as string) : "tous";
  const all = await getQuotesList(organization.id);
  const rows = all.filter((q) => matchesFilter(q.status, filter));
  const currency = organization.baseCurrency;
  const today = todayISO();

  const pending = all.filter((q) => q.status === "sent");
  const pendingTotal = pending.reduce((s, q) => s + q.total, 0);
  const accepted = all.filter((q) => q.status === "accepted");
  const acceptedTotal = accepted.reduce((s, q) => s + q.total, 0);
  const converted = all.filter((q) => q.status === "converted");
  const issued = all.filter((q) => q.status !== "draft");
  const conversionRate = issued.length > 0 ? Math.round((converted.length / issued.length) * 100) : 0;

  function countFor(value: string): number {
    if (value === "tous") return all.length;
    return all.filter((q) => matchesFilter(q.status, value)).length;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Commercial"
        title="Devis"
        description="Préparez vos propositions, suivez leur statut et transformez un devis accepté en facture en un clic."
        actions={
          canManage ? (
            <Link href="/app/devis/nouveau" className={cn(buttonVariants())}>
              <Plus className="size-4" /> Nouveau devis
            </Link>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-soft">En attente de réponse</p>
          <p className="tabular mt-1 font-display text-2xl font-extrabold text-ink">{formatMoney(pendingTotal, currency)}</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {pending.length} devis envoyé{pending.length > 1 ? "s" : ""}
          </p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-soft">Acceptés à facturer</p>
          <p className="tabular mt-1 font-display text-2xl font-extrabold text-accent-700">{formatMoney(acceptedTotal, currency)}</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {accepted.length} devis accepté{accepted.length > 1 ? "s" : ""}
          </p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-soft">Taux de conversion</p>
          <p className="tabular mt-1 font-display text-2xl font-extrabold text-ink">{conversionRate} %</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {converted.length} devis facturé{converted.length > 1 ? "s" : ""} sur {issued.length} émis
          </p>
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line p-3 sm:p-4">
          {FILTERS.map((f) => {
            const active = filter === f.value;
            return (
              <Link
                key={f.value}
                href={f.value === "tous" ? "/app/devis" : `/app/devis?statut=${f.value}`}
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
              icon={<FileText />}
              title={all.length === 0 ? "Aucun devis pour le moment" : "Aucun devis dans cette vue"}
              description={
                all.length === 0
                  ? "Créez votre premier devis : il sera numéroté automatiquement à l'émission et convertible en facture."
                  : "Changez de filtre pour afficher d'autres devis."
              }
              action={
                all.length === 0 ? (
                  canManage ? (
                    <Link href="/app/devis/nouveau" className={cn(buttonVariants())}>
                      <Plus className="size-4" /> Nouveau devis
                    </Link>
                  ) : undefined
                ) : (
                  <Link href="/app/devis" className={cn(buttonVariants({ variant: "outline" }))}>
                    Voir tous les devis
                  </Link>
                )
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-line bg-slate-50/60 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-5 py-3 font-semibold sm:px-6">Référence</th>
                  <th className="px-3 py-3 font-semibold">Client</th>
                  <th className="px-3 py-3 font-semibold">Date</th>
                  <th className="px-3 py-3 font-semibold">Validité</th>
                  <th className="px-3 py-3 text-right font-semibold">Montant TTC</th>
                  <th className="px-3 py-3 text-right font-semibold">Statut</th>
                  <th className="px-5 py-3 text-right font-semibold sm:px-6" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((q) => {
                  const st = quoteDisplayStatus(q);
                  const expired = q.status === "sent" && !!q.validUntil && q.validUntil < today;
                  return (
                    <tr key={q.id} className="group transition-colors hover:bg-brand-50/30">
                      <td className="px-5 py-3.5 sm:px-6">
                        <Link href={`/app/devis/${q.id}`} className="font-semibold text-ink group-hover:text-brand-700">
                          {q.reference ?? "Brouillon"}
                        </Link>
                        {q.clientReference && <p className="mt-0.5 text-xs text-ink-muted">Réf. client : {q.clientReference}</p>}
                      </td>
                      <td className="px-3 py-3.5 text-ink-soft">{q.clientName}</td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-ink-soft">{formatDate(q.issueDate)}</td>
                      <td className={cn("whitespace-nowrap px-3 py-3.5", expired ? "font-medium text-amber-700" : "text-ink-soft")}>
                        {formatDate(q.validUntil)}
                      </td>
                      <td className="tabular px-3 py-3.5 text-right font-semibold text-ink">{formatMoney(q.total, q.currency)}</td>
                      <td className="px-3 py-3.5 text-right">
                        <Badge tone={st.tone}>{st.label}</Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right sm:px-6">
                        <Link
                          href={`/app/devis/${q.id}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
                        >
                          Ouvrir <ArrowRight className="size-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
