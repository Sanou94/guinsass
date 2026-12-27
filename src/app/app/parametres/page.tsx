import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity, Building2, Hash, Percent, Users } from "lucide-react";
import { canManageSettings, requireAuth } from "@/lib/auth";
import { getSettingsData } from "@/lib/queries/settings";
import {
  MembersManager,
  NumberingManager,
  OrganizationForm,
  TaxRatesManager,
  type NumberingRow,
} from "@/components/settings/settings-client";
import { Card, CardContent, CardHeader, CardTitle, EmptyState, PageHeader } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

export const metadata = { title: "Paramètres" };

const TABS = [
  { value: "entreprise", label: "Entreprise", icon: Building2 },
  { value: "facturation", label: "TVA & numérotation", icon: Hash },
  { value: "equipe", label: "Équipe", icon: Users },
  { value: "activite", label: "Journal d'activité", icon: Activity },
];

function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ onglet?: string }> }) {
  const { organization, user, role } = await requireAuth();
  const sp = await searchParams;
  const tab = TABS.some((t) => t.value === sp.onglet) ? (sp.onglet as string) : "entreprise";
  const canManage = canManageSettings(role);
  const data = await getSettingsData(organization.id);
  const org = data.org;
  if (!org) notFound();

  const numberingRows: NumberingRow[] = data.numbering.map((n) => ({
    docType: n.docType,
    label: n.label,
    prefix: n.template.prefix,
    separator: n.template.separator,
    padding: n.template.padding,
    resetPolicy: n.template.resetPolicy,
    includeYear: n.template.includeYear,
    includeMonth: n.template.includeMonth,
    preview: n.preview,
  }));

  const members = data.members.map((m) => ({
    membershipId: m.membershipId,
    role: m.role,
    name: m.name,
    email: m.email,
    since: m.since.toISOString(),
    isSelf: m.userId === user.id,
  }));

  const mainDocTypes = new Set(["quote", "invoice", "proforma", "credit_note", "ticket", "payment"]);
  const stockDocTypes = new Set(["stock_movement", "stock_transfer", "inventory", "cash_session"]);
  const entityDocTypes = new Set(["client", "product", "warehouse", "treasury_bank", "treasury_cash", "treasury_mobile"]);
  const docNumbering = numberingRows.filter((r) => mainDocTypes.has(r.docType));
  const stockNumbering = numberingRows.filter((r) => stockDocTypes.has(r.docType));
  const entityNumbering = numberingRows.filter((r) => entityDocTypes.has(r.docType));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Configuration"
        title="Paramètres"
        description="Informations légales, taux de TVA, règles de numérotation automatique, équipe et journal d'activité."
      />

      <div className="flex flex-wrap items-center gap-1.5">
        {TABS.map((t) => {
          const active = tab === t.value;
          return (
            <Link
              key={t.value}
              href={t.value === "entreprise" ? "/app/parametres" : `/app/parametres?onglet=${t.value}`}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors",
                active ? "bg-brand-700 text-white shadow-sm" : "bg-white text-ink-soft ring-1 ring-line hover:bg-slate-50 hover:text-ink",
              )}
            >
              <t.icon className="size-4" />
              {t.label}
            </Link>
          );
        })}
      </div>

      {tab === "entreprise" && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Identité de l&apos;entreprise</CardTitle>
              <p className="mt-0.5 text-sm text-ink-soft">Ces informations figurent sur vos devis, factures et tickets de caisse.</p>
            </div>
          </CardHeader>
          <CardContent>
            <OrganizationForm
              canManage={canManage}
              org={{
                name: org.name,
                legalForm: org.legalForm ?? "",
                taxId: org.taxId ?? "",
                tradeRegister: org.tradeRegister ?? "",
                email: org.email ?? "",
                phone: org.phone ?? "",
                address: org.address ?? "",
                city: org.city ?? "",
                countryCode: org.countryCode,
                baseCurrency: org.baseCurrency,
              }}
            />
          </CardContent>
        </Card>
      )}

      {tab === "facturation" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Percent className="size-4.5 text-brand-700" />
                <CardTitle>Taux de TVA</CardTitle>
              </div>
              <p className="text-xs text-ink-muted">Proposés lors de la création d&apos;articles et sur les lignes de documents.</p>
            </CardHeader>
            <CardContent>
              <TaxRatesManager rates={data.rates.map((r) => ({ id: r.id, name: r.name, rateBp: r.rateBp, isDefault: r.isDefault }))} canManage={canManage} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Références automatiques</CardTitle>
                <p className="mt-0.5 text-sm text-ink-soft">
                  Chaque document reçoit un numéro séquentiel sans trou, attribué à l&apos;émission. L&apos;aperçu montre la prochaine référence.
                </p>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.1em] text-ink-muted">Ventes</h3>
                <NumberingManager rows={docNumbering} canManage={canManage} />
              </div>
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.1em] text-ink-muted">Stock & caisse</h3>
                <NumberingManager rows={stockNumbering} canManage={canManage} />
              </div>
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.1em] text-ink-muted">Référentiel (numérotation continue)</h3>
                <NumberingManager rows={entityNumbering} canManage={canManage} />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "equipe" && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Membres de l&apos;équipe</CardTitle>
              <p className="mt-0.5 text-sm text-ink-soft">Les rôles contrôlent l&apos;accès aux paramètres et aux opérations sensibles.</p>
            </div>
            <span className="text-xs text-ink-muted">{members.length} membre{members.length > 1 ? "s" : ""}</span>
          </CardHeader>
          <CardContent>
            <MembersManager members={members} canManage={canManage} />
          </CardContent>
        </Card>
      )}

      {tab === "activite" && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Journal d&apos;activité</CardTitle>
              <p className="mt-0.5 text-sm text-ink-soft">Les 40 dernières actions réalisées dans l&apos;espace de travail.</p>
            </div>
          </CardHeader>
          <CardContent>
            {data.activity.length === 0 ? (
              <EmptyState icon={<Activity />} title="Aucune activité" description="Les créations, émissions, paiements et mouvements apparaîtront ici." className="py-8" />
            ) : (
              <ol className="relative space-y-4 border-l border-line pl-5">
                {data.activity.map((a) => (
                  <li key={a.id} className="relative">
                    <span className="absolute -left-[25px] top-1.5 size-2 rounded-full bg-brand-500 ring-4 ring-white" />
                    <p className="text-sm text-ink">
                      {a.summary}
                      {a.reference && <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-ink-soft">{a.reference}</span>}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {formatDateTime(a.createdAt)}
                      {a.userName ? ` · ${a.userName}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
