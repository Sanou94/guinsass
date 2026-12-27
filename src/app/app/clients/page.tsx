import Link from "next/link";
import { ArrowRight, Search, Users, X } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { getClientsList } from "@/lib/queries/clients";
import { ClientDialog } from "@/components/clients/client-dialog";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/misc";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CLIENT_TYPES } from "@/lib/constants";
import { can } from "@/lib/permissions";
import { cn, formatMoney } from "@/lib/utils";

export const metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; nouveau?: string }> }) {
  const { organization, role } = await requireAuth();
  const canManage = can(role, "clients:manage");
  const sp = await searchParams;
  const query = sp.q ?? "";
  const rows = await getClientsList(organization.id, query);
  const totalOutstanding = rows.reduce((s, r) => s + r.outstanding, 0);
  const totalOverdue = rows.reduce((s, r) => s + r.overdue, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Commercial"
        title="Clients"
        description="Votre répertoire clients, leurs encours et leurs échéances. Chaque client reçoit une référence automatique."
        actions={
          canManage ? (
            <ClientDialog defaultOpen={sp.nouveau === "1"} defaultCurrency={organization.baseCurrency} />
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-soft">Clients actifs</p>
          <p className="tabular mt-1 font-display text-2xl font-extrabold text-ink">{rows.length}</p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-soft">Encours total</p>
          <p className="tabular mt-1 font-display text-2xl font-extrabold text-ink">{formatMoney(totalOutstanding, organization.baseCurrency)}</p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-soft">Dont en retard</p>
          <p className={cn("tabular mt-1 font-display text-2xl font-extrabold", totalOverdue > 0 ? "text-red-600" : "text-accent-700")}>
            {formatMoney(totalOverdue, organization.baseCurrency)}
          </p>
        </Card>
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <form action="/app/clients" className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
            <Input name="q" defaultValue={query} placeholder="Rechercher un client, une ville, un e-mail…" className="pl-10 pr-10" aria-label="Rechercher un client" />
            {query && (
              <Link href="/app/clients" className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted hover:bg-slate-100" aria-label="Effacer la recherche">
                <X className="size-3.5" />
              </Link>
            )}
          </form>
          <p className="text-xs text-ink-muted">
            {rows.length} client{rows.length > 1 ? "s" : ""} {query ? `pour « ${query} »` : ""}
          </p>
        </div>

        {rows.length === 0 ? (
          <div className="p-5 sm:p-6">
            <EmptyState
              icon={<Users />}
              title={query ? "Aucun client trouvé" : "Aucun client pour le moment"}
              description={query ? "Essayez avec un autre nom, une ville ou une référence." : "Ajoutez votre premier client pour commencer à établir devis et factures."}
              action={
                query ? (
                  <Link href="/app/clients" className={buttonVariants({ variant: "outline" })}>
                    Effacer la recherche
                  </Link>
                ) : canManage ? (
                  <ClientDialog defaultCurrency={organization.baseCurrency} />
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-line bg-slate-50/60 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-5 py-3 font-semibold sm:px-6">Client</th>
                  <th className="px-3 py-3 font-semibold">Coordonnées</th>
                  <th className="px-3 py-3 font-semibold">Conditions</th>
                  <th className="px-3 py-3 text-right font-semibold">Encours</th>
                  <th className="px-5 py-3 text-right font-semibold sm:px-6">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ client, outstanding, overdue }) => (
                  <tr key={client.id} className="group transition-colors hover:bg-brand-50/30">
                    <td className="px-5 py-3.5 sm:px-6">
                      <Link href={`/app/clients/${client.id}`} className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-xs font-bold text-brand-700">
                          {client.name.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-ink group-hover:text-brand-700">{client.name}</span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-muted">
                            {client.reference}
                            <span className="text-line">•</span>
                            {CLIENT_TYPES[client.type] ?? client.type}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-3.5">
                      <p className="text-ink-soft">{client.phone || "—"}</p>
                      <p className="text-xs text-ink-muted">{client.email || client.city || "—"}</p>
                    </td>
                    <td className="px-3 py-3.5">
                      <p className="text-ink-soft">{client.paymentTermsDays === 0 ? "Comptant" : `${client.paymentTermsDays} jours`}</p>
                      <p className="text-xs text-ink-muted">
                        {client.creditLimit > 0 ? `Plafond ${formatMoney(client.creditLimit, client.currency)}` : "Pas de plafond"}
                      </p>
                    </td>
                    <td className="px-3 py-3.5 text-right">
                      <p className={cn("tabular font-semibold", outstanding > 0 ? "text-ink" : "text-ink-muted")}>{formatMoney(outstanding, client.currency)}</p>
                      {overdue > 0 ? (
                        <Badge tone="danger" className="mt-1">
                          {formatMoney(overdue, client.currency)} en retard
                        </Badge>
                      ) : outstanding > 0 ? (
                        <p className="mt-0.5 text-xs text-ink-muted">À jour</p>
                      ) : null}
                    </td>
                    <td className="px-5 py-3.5 sm:px-6">
                      <div className="flex items-center justify-end gap-2">
                        {canManage && <ClientDialog client={client} defaultCurrency={organization.baseCurrency} />}
                        <Link href={`/app/clients/${client.id}`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
                          Fiche <ArrowRight className="size-3.5" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="text-center text-xs text-ink-muted">
        Astuce : la référence de chaque client est générée automatiquement et ne change jamais.
      </p>
    </div>
  );
}
