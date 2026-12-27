import type { clients, organizations } from "@/db/schema";
import { amountInWords, formatDate, formatMoney, formatQuantity } from "@/lib/money";
import type { PreviewItem } from "./document-preview";

export function PrintDocument({
  org,
  client,
  title,
  reference,
  issueDate,
  secondDate,
  secondDateLabel,
  clientReference,
  items,
  subtotal,
  taxTotal,
  total,
  currency,
  amountPaid,
  notes,
  terms,
  draftLabel,
  approval,
  showWords = true,
}: {
  org: typeof organizations.$inferSelect;
  client: typeof clients.$inferSelect;
  title: string;
  reference: string | null;
  issueDate: string;
  secondDate: string | null;
  secondDateLabel: string;
  clientReference: string | null;
  items: PreviewItem[];
  subtotal: number;
  taxTotal: number;
  total: number;
  currency: string;
  amountPaid?: number;
  notes?: string | null;
  terms?: string | null;
  draftLabel?: string;
  approval?: boolean;
  showWords?: boolean;
}) {
  const byRate = new Map<number, { base: number; tax: number }>();
  for (const item of items) {
    const entry = byRate.get(item.taxRateBp) ?? { base: 0, tax: 0 };
    entry.base += item.lineSubtotal;
    entry.tax += item.lineTax;
    byRate.set(item.taxRateBp, entry);
  }
  const breakdown = [...byRate.entries()].sort((a, b) => a[0] - b[0]);
  const balance = amountPaid !== undefined ? Math.max(0, total - amountPaid) : undefined;

  return (
    <div className="print-page mx-auto my-6 max-w-[820px] bg-white px-6 py-8 text-[13px] leading-relaxed text-slate-800 shadow-card sm:my-8 sm:px-12 sm:py-12">
      {draftLabel && (
        <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-bold uppercase tracking-[0.2em] text-amber-800">
          {draftLabel}
        </div>
      )}

      {/* En-tête */}
      <div className="flex flex-col gap-6 border-b-2 border-brand-900 pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-900 font-display text-lg font-extrabold text-white">G</span>
            <div>
              <p className="font-display text-xl font-extrabold leading-tight text-ink">{org.name}</p>
              {org.legalForm && <p className="text-xs text-ink-muted">{org.legalForm}</p>}
            </div>
          </div>
          <div className="mt-4 space-y-0.5 text-xs text-ink-soft">
            {org.address && <p>{org.address}</p>}
            {(org.city || org.countryCode) && <p>{[org.city, org.countryCode].filter(Boolean).join(" · ")}</p>}
            {org.phone && <p>Tél. : {org.phone}</p>}
            {org.email && <p>{org.email}</p>}
            {(org.taxId || org.tradeRegister) && (
              <p className="pt-1 text-ink-muted">
                {org.taxId ? `NIF / IFU : ${org.taxId}` : ""}
                {org.taxId && org.tradeRegister ? " · " : ""}
                {org.tradeRegister ? `RCCM / RC : ${org.tradeRegister}` : ""}
              </p>
            )}
          </div>
        </div>
        <div className="shrink-0 sm:text-right">
          <p className="font-display text-3xl font-extrabold uppercase tracking-tight text-brand-900">{title}</p>
          <p className="mt-1 font-mono text-base font-bold text-ink">{reference ?? "Brouillon"}</p>
          <dl className="mt-4 space-y-1 text-xs text-ink-soft">
            <div className="flex justify-between gap-6 sm:justify-end">
              <dt>Date :</dt>
              <dd className="font-semibold text-ink">{formatDate(issueDate)}</dd>
            </div>
            {secondDate && (
              <div className="flex justify-between gap-6 sm:justify-end">
                <dt>{secondDateLabel} :</dt>
                <dd className="font-semibold text-ink">{formatDate(secondDate)}</dd>
              </div>
            )}
            {clientReference && (
              <div className="flex justify-between gap-6 sm:justify-end">
                <dt>Réf. client :</dt>
                <dd className="font-semibold text-ink">{clientReference}</dd>
              </div>
            )}
            <div className="flex justify-between gap-6 sm:justify-end">
              <dt>Devise :</dt>
              <dd className="font-semibold text-ink">{currency}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Client */}
      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:justify-between">
        <div className="max-w-xs">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-ink-muted">Adressé à</p>
          <p className="mt-1.5 font-display text-base font-bold text-ink">{client.name}</p>
          <div className="mt-1 space-y-0.5 text-xs text-ink-soft">
            {client.contactName && <p>{client.contactName}</p>}
            {client.address && <p>{client.address}</p>}
            {client.city && <p>{client.city}</p>}
            {client.phone && <p>{client.phone}</p>}
            {client.email && <p>{client.email}</p>}
            {client.taxId && <p className="pt-1 text-ink-muted">NIF / IFU : {client.taxId}</p>}
            {client.tradeRegister && <p className="text-ink-muted">RCCM / RC : {client.tradeRegister}</p>}
          </div>
        </div>
      </div>

      {/* Lignes */}
      <table className="mt-7 w-full border-collapse text-[12.5px]">
        <thead>
          <tr className="bg-brand-900 text-left text-[10.5px] font-bold uppercase tracking-wider text-white">
            <th className="rounded-l-md px-3 py-2.5">Désignation</th>
            <th className="px-2 py-2.5 text-right">Qté</th>
            <th className="px-2 py-2.5 text-right">P.U. HT</th>
            <th className="px-2 py-2.5 text-right">Remise</th>
            <th className="px-2 py-2.5 text-right">TVA</th>
            <th className="rounded-r-md px-3 py-2.5 text-right">Total HT</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} className="border-b border-slate-200 align-top">
              <td className="px-3 py-2.5 font-medium text-ink">{item.description}</td>
              <td className="tabular whitespace-nowrap px-2 py-2.5 text-right">
                {formatQuantity(item.quantity)} {item.unit}
              </td>
              <td className="tabular whitespace-nowrap px-2 py-2.5 text-right">{formatMoney(item.unitPrice, currency)}</td>
              <td className="tabular whitespace-nowrap px-2 py-2.5 text-right">
                {Number(item.discountPercent) > 0 ? `${formatQuantity(Number(item.discountPercent))} %` : "—"}
              </td>
              <td className="tabular whitespace-nowrap px-2 py-2.5 text-right">{formatQuantity(item.taxRateBp / 100)} %</td>
              <td className="tabular whitespace-nowrap px-3 py-2.5 text-right font-semibold text-ink">{formatMoney(item.lineSubtotal, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Totaux */}
      <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-3 text-[11.5px] leading-relaxed text-ink-soft">
          {notes && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-muted">Notes</p>
              <p className="mt-1 whitespace-pre-line">{notes}</p>
            </div>
          )}
          {terms && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-muted">Conditions de règlement</p>
              <p className="mt-1 whitespace-pre-line">{terms}</p>
            </div>
          )}
        </div>
        <div className="w-full shrink-0 sm:w-72">
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <dt className="text-ink-soft">Sous-total HT</dt>
              <dd className="tabular font-semibold text-ink">{formatMoney(subtotal, currency)}</dd>
            </div>
            {breakdown.map(([rateBp, entry]) => (
              <div key={rateBp} className="flex justify-between">
                <dt className="text-ink-soft">TVA {formatQuantity(rateBp / 100)} %</dt>
                <dd className="tabular text-ink">{formatMoney(entry.tax, currency)}</dd>
              </div>
            ))}
            <div className="flex justify-between border-t border-slate-200 pt-1.5">
              <dt className="text-ink-soft">Total TVA</dt>
              <dd className="tabular font-semibold text-ink">{formatMoney(taxTotal, currency)}</dd>
            </div>
          </dl>
          <div className="mt-2.5 flex items-center justify-between rounded-lg bg-brand-900 px-4 py-3 text-white">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gold-300">Total TTC</span>
            <span className="tabular font-display text-lg font-extrabold">{formatMoney(total, currency)}</span>
          </div>
          {amountPaid !== undefined && amountPaid > 0 && (
            <dl className="mt-2.5 space-y-1.5 rounded-lg bg-slate-50 px-4 py-3 text-xs">
              <div className="flex justify-between">
                <dt className="text-ink-soft">Déjà réglé</dt>
                <dd className="tabular font-semibold text-accent-700">{formatMoney(amountPaid, currency)}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5">
                <dt className="font-semibold text-ink">Solde restant dû</dt>
                <dd className="tabular font-bold text-ink">{formatMoney(balance ?? 0, currency)}</dd>
              </div>
            </dl>
          )}
        </div>
      </div>

      {showWords && (
        <p className="mt-6 rounded-lg bg-slate-50 px-4 py-2.5 text-[11.5px] italic text-ink-soft">
          Arrêté{title.startsWith("F") ? "e" : ""} à la somme de : <span className="font-semibold not-italic text-ink">{amountInWords(total, currency)}</span> TTC.
        </p>
      )}

      {approval && (
        <div className="mt-7 flex justify-end">
          <div className="w-full sm:w-64">
            <p className="border-b border-slate-300 pb-1 text-center text-[10.5px] font-bold uppercase tracking-[0.16em] text-ink">
              Bon pour accord
            </p>
            <p className="mt-2 text-center text-[10px] text-ink-muted">Date, cachet et signature du client</p>
            <div className="mt-2 h-20 rounded-lg border border-dashed border-slate-300" />
          </div>
        </div>
      )}

      <div className="mt-8 flex flex-col gap-1 border-t border-slate-200 pt-4 text-center text-[10.5px] text-ink-muted">
        <p>
          {org.name}
          {org.legalForm ? ` · ${org.legalForm}` : ""}
          {org.tradeRegister ? ` · RCCM ${org.tradeRegister}` : ""}
          {org.taxId ? ` · NIF ${org.taxId}` : ""}
        </p>
        <p>Document généré avec Guinsass — gestion simplifiée pour PME.</p>
      </div>
    </div>
  );
}
