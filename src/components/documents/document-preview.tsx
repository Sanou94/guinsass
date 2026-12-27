import { formatMoney, formatQuantity } from "@/lib/money";
import { cn } from "@/lib/utils";

export type PreviewItem = {
  id: string;
  description: string;
  quantity: string | number;
  unit: string;
  unitPrice: number;
  taxRateBp: number;
  discountPercent: string | number;
  lineSubtotal: number;
  lineTax: number;
  lineTotal: number;
};

export function DocumentPreview({
  items,
  currency,
  subtotal,
  taxTotal,
  total,
  notes,
  terms,
  className,
}: {
  items: PreviewItem[];
  currency: string;
  subtotal: number;
  taxTotal: number;
  total: number;
  notes?: string | null;
  terms?: string | null;
  className?: string;
}) {
  const byRate = new Map<number, { base: number; tax: number }>();
  for (const item of items) {
    const entry = byRate.get(item.taxRateBp) ?? { base: 0, tax: 0 };
    entry.base += item.lineSubtotal;
    entry.tax += item.lineTax;
    byRate.set(item.taxRateBp, entry);
  }
  const breakdown = [...byRate.entries()].sort((a, b) => a[0] - b[0]);

  return (
    <div className={cn("space-y-5", className)}>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[620px] text-sm">
          <thead>
            <tr className="border-b border-line bg-slate-50/70 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <th className="px-4 py-2.5 font-semibold">Désignation</th>
              <th className="px-3 py-2.5 text-right font-semibold">Qté</th>
              <th className="px-3 py-2.5 text-right font-semibold">P.U. HT</th>
              <th className="px-3 py-2.5 text-right font-semibold">Remise</th>
              <th className="px-3 py-2.5 text-right font-semibold">TVA</th>
              <th className="px-4 py-2.5 text-right font-semibold">Total HT</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-ink">{item.description}</p>
                </td>
                <td className="tabular whitespace-nowrap px-3 py-3 text-right text-ink-soft">
                  {formatQuantity(item.quantity)} {item.unit}
                </td>
                <td className="tabular whitespace-nowrap px-3 py-3 text-right text-ink-soft">{formatMoney(item.unitPrice, currency)}</td>
                <td className="tabular whitespace-nowrap px-3 py-3 text-right text-ink-soft">
                  {Number(item.discountPercent) > 0 ? `${formatQuantity(Number(item.discountPercent))} %` : "—"}
                </td>
                <td className="tabular whitespace-nowrap px-3 py-3 text-right text-ink-soft">{formatQuantity(item.taxRateBp / 100)} %</td>
                <td className="tabular whitespace-nowrap px-4 py-3 text-right font-semibold text-ink">{formatMoney(item.lineSubtotal, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-3 text-sm">
          {notes && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Notes</p>
              <p className="mt-1 whitespace-pre-line text-ink-soft">{notes}</p>
            </div>
          )}
          {terms && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Conditions de règlement</p>
              <p className="mt-1 whitespace-pre-line text-ink-soft">{terms}</p>
            </div>
          )}
        </div>

        <div className="w-full shrink-0 rounded-2xl bg-slate-50 p-4 sm:w-72">
          <dl className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-ink-soft">Sous-total HT</dt>
              <dd className="tabular font-semibold text-ink">{formatMoney(subtotal, currency)}</dd>
            </div>
            {breakdown.map(([rateBp, entry]) => (
              <div key={rateBp} className="flex items-center justify-between text-xs">
                <dt className="text-ink-muted">TVA {formatQuantity(rateBp / 100)} %</dt>
                <dd className="tabular font-medium text-ink-soft">{formatMoney(entry.tax, currency)}</dd>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-dashed border-line pt-2">
              <dt className="text-ink-soft">Total TVA</dt>
              <dd className="tabular font-semibold text-ink">{formatMoney(taxTotal, currency)}</dd>
            </div>
          </dl>
          <div className="mt-3 flex items-baseline justify-between rounded-xl bg-brand-900 px-3.5 py-3 text-white">
            <span className="text-xs font-semibold uppercase tracking-wider text-gold-300">Total TTC</span>
            <span className="tabular font-display text-lg font-extrabold">{formatMoney(total, currency)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
