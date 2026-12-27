import { Banknote, History, Lock, ShieldCheck, Store, Wallet } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { getCaisseData } from "@/lib/queries/caisse";
import { getClientsLite } from "@/lib/queries/common";
import { can } from "@/lib/permissions";
import { CloseSessionDialog, OpenSessionForm, PosTerminal } from "@/components/pos/caisse-client";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState, PageHeader } from "@/components/ui/misc";
import { cn, formatMoney } from "@/lib/utils";

export const metadata = { title: "Caisse" };

function formatDateTime(date: Date | null | undefined): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(date);
}

export default async function CaissePage() {
  const { organization, user, role } = await requireAuth();
  const canOperate = can(role, "cash:operate");
  const canCloseAny = can(role, "cash:close_any");
  const [data, clients] = await Promise.all([getCaisseData(organization.id), getClientsLite(organization.id)]);
  const { open, cashAccounts, products, closedSessions, stats } = data;
  const currency = organization.baseCurrency;
  // Un caissier ne peut clôturer que la session qu'il a lui-même ouverte.
  const canCloseOpenSession = canOperate && Boolean(open) && (canCloseAny || open?.session.openedBy === user.id);

  const history = (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <History className="size-4.5 text-brand-700" />
          <CardTitle>Historique des sessions</CardTitle>
        </div>
        <span className="text-xs text-ink-muted">{closedSessions.length} clôturée{closedSessions.length > 1 ? "s" : ""}</span>
      </CardHeader>
      <CardContent className="px-0 pb-0 sm:px-0">
        {closedSessions.length === 0 ? (
          <div className="px-5 pb-5 sm:px-6 sm:pb-6">
            <EmptyState icon={<Store />} title="Aucune session clôturée" description="Les sessions de caisse clôturées avec leur écart apparaîtront ici." className="py-8" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-y border-line bg-slate-50/60 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-5 py-2.5 font-semibold sm:px-6">Session</th>
                  <th className="px-3 py-2.5 font-semibold">Caisse</th>
                  <th className="px-3 py-2.5 font-semibold">Clôturée le</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Fond</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Attendu</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Compté</th>
                  <th className="px-5 py-2.5 text-right font-semibold sm:px-6">Écart</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {closedSessions.map(({ session, accountName, openedByName, closedByName }) => {
                  const diff = session.difference ?? 0;
                  return (
                    <tr key={session.id} className="transition-colors hover:bg-brand-50/30">
                      <td className="px-5 py-3 sm:px-6">
                        <p className="font-semibold text-ink">{session.reference}</p>
                        <p className="text-xs text-ink-muted">
                          {openedByName ? `Ouverte par ${openedByName}` : "Session"}
                          {closedByName ? ` · clôturée par ${closedByName}` : ""}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-ink-soft">{accountName}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-ink-soft">{formatDateTime(session.closedAt)}</td>
                      <td className="tabular px-3 py-3 text-right text-ink-soft">{formatMoney(session.openingFloat, currency)}</td>
                      <td className="tabular px-3 py-3 text-right text-ink-soft">{formatMoney(session.expectedAmount ?? 0, currency)}</td>
                      <td className="tabular px-3 py-3 text-right text-ink">{formatMoney(session.countedAmount ?? 0, currency)}</td>
                      <td className="px-5 py-3 text-right sm:px-6">
                        <Badge tone={diff === 0 ? "success" : diff > 0 ? "info" : "danger"}>
                          {diff > 0 ? "+" : ""}
                          {formatMoney(diff, currency)}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );

  if (!canOperate) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Opérations"
          title="Caisse"
          description="Suivi des sessions de caisse et des ventes comptoir de l'entreprise."
        />
        <Card>
          <CardContent className="flex items-start gap-3 pt-5 sm:pt-5">
            <Lock className="mt-0.5 size-5 shrink-0 text-ink-muted" />
            <p className="text-sm leading-relaxed text-ink-soft">
              Votre rôle ne permet pas d&apos;opérer la caisse. Vous pouvez consulter l&apos;historique des sessions ci-dessous ; demandez à un
              administrateur de vous accorder le droit « Caisse » si nécessaire.
            </p>
          </CardContent>
        </Card>
        {history}
      </div>
    );
  }

  if (!open) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Opérations"
          title="Caisse"
          description="Encaissez vos ventes comptoir, suivez le tiroir-caisse et clôturez votre journée en toute confiance."
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Card className="overflow-hidden">
            <CardHeader className="border-b border-line bg-slate-50/60">
              <div className="flex items-center gap-2">
                <Lock className="size-4.5 text-brand-700" />
                <CardTitle>Ouvrir une session de caisse</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-5">
              <OpenSessionForm accounts={cashAccounts} currency={currency} />
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card className="overflow-hidden bg-gradient-to-br from-brand-900 to-brand-950 text-white">
              <div className="p-5 sm:p-6">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">Vente comptoir</p>
                <p className="mt-2 font-display text-xl font-extrabold">Encaissez en 3 clics</p>
                <ul className="mt-4 space-y-3 text-sm text-white/75">
                  <li className="flex gap-2.5">
                    <span className="tabular flex size-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-bold text-white">1</span>
                    Ouvrez la session avec votre fond de caisse.
                  </li>
                  <li className="flex gap-2.5">
                    <span className="tabular flex size-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-bold text-white">2</span>
                    Sélectionnez les articles et le mode de paiement.
                  </li>
                  <li className="flex gap-2.5">
                    <span className="tabular flex size-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-bold text-white">3</span>
                    Encaissement : le ticket est numéroté et le stock déduit automatiquement.
                  </li>
                </ul>
              </div>
            </Card>
            <Card>
              <CardContent className="flex items-start gap-3 pt-5 sm:pt-5">
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-accent-600" />
                <p className="text-sm leading-relaxed text-ink-soft">
                  Chaque vente génère un ticket de caisse numéroté (TCK-…), un règlement (REG-…) et une sortie de stock traçable.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>

        {history}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Caisse · Session ${open.session.reference}`}
        title="Vente comptoir"
        description={`${open.accountName} · ouverte le ${formatDateTime(open.session.openedAt)} par ${open.openedByName ?? "un utilisateur"} · fond de caisse ${formatMoney(open.session.openingFloat, currency)}`}
        actions={
          canCloseOpenSession ? (
            <CloseSessionDialog sessionId={open.session.id} expectedCash={stats.expectedCash} currency={currency} />
          ) : (
            <span className="text-xs text-ink-muted">Clôture réservée à l&apos;utilisateur qui a ouvert la session ou à un superviseur.</span>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-accent-200 bg-accent-50/70 px-4 py-3 text-sm text-accent-800">
        <Wallet className="size-4.5 shrink-0" />
        <span className="font-semibold">Caisse ouverte.</span>
        <span className="text-accent-700">
          {stats.count} vente{stats.count > 1 ? "s" : ""} · {formatMoney(stats.total, currency)} encaissés · attendu en espèces {formatMoney(stats.expectedCash, currency)}.
        </span>
        <span className={cn("ml-auto inline-flex items-center gap-1.5 rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-semibold text-accent-800")}>
          <Banknote className="size-3.5" /> {open.accountReference}
        </span>
      </div>

      <PosTerminal
        sessionId={open.session.id}
        currency={currency}
        products={products}
        clients={clients.map((c) => ({ id: c.id, name: c.name }))}
        stats={stats}
      />

      {history}
    </div>
  );
}
