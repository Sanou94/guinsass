"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  GripVertical,
  Loader2,
  Plus,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { issueInvoiceAction, issueQuoteAction, saveInvoiceAction, saveQuoteAction } from "@/app/app/ventes/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/misc";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CURRENCIES } from "@/lib/constants";
import { amountToInput, addDaysISO, computeLine, formatMoney, formatQuantity, parseAmount } from "@/lib/money";
import { cn } from "@/lib/utils";

export type EditorClient = {
  id: string;
  name: string;
  reference: string;
  currency: string;
  paymentTermsDays: number;
};

export type EditorProduct = {
  id: string;
  reference: string;
  name: string;
  description: string | null;
  unit: string;
  salePrice: number;
  taxRateBp: number;
  trackStock: boolean;
};

export type EditorTaxRate = { id: string; name: string; rateBp: number };

export type EditorLine = {
  key: string;
  productId: string | null;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string; // en unité majeure de la devise du document
  taxRateBp: number;
  discountPercent: string;
};

export type EditorInitial = {
  id?: string;
  clientId: string;
  firstDate: string;
  secondDate: string;
  currency: string;
  clientReference: string;
  notes: string;
  terms: string;
  lines: EditorLine[];
};

function newLine(partial: Partial<EditorLine> = {}): EditorLine {
  return {
    key: Math.random().toString(36).slice(2, 10),
    productId: null,
    description: "",
    quantity: "1",
    unit: "unité",
    unitPrice: "",
    taxRateBp: 0,
    discountPercent: "0",
    ...partial,
  };
}

function toNumber(value: string): number {
  const n = Number.parseFloat(String(value).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function DocumentEditor({
  mode,
  initial,
  clients,
  products,
  taxRates,
  defaultTaxRateBp,
  baseCurrency,
}: {
  mode: "quote" | "invoice";
  initial: EditorInitial;
  clients: EditorClient[];
  products: EditorProduct[];
  taxRates: EditorTaxRate[];
  defaultTaxRateBp: number;
  baseCurrency: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [intent, setIntent] = useState<"save" | "issue" | null>(null);
  const idRef = useRef<string | undefined>(initial.id);

  const [clientId, setClientId] = useState(initial.clientId);
  const [firstDate, setFirstDate] = useState(initial.firstDate);
  const [secondDate, setSecondDate] = useState(initial.secondDate);
  const [currency, setCurrency] = useState(initial.currency);
  const [clientReference, setClientReference] = useState(initial.clientReference);
  const [notes, setNotes] = useState(initial.notes);
  const [terms, setTerms] = useState(initial.terms);
  const [lines, setLines] = useState<EditorLine[]>(
    initial.lines.length > 0
      ? initial.lines
      : [newLine({ taxRateBp: defaultTaxRateBp })],
  );

  const isQuote = mode === "quote";
  const basePath = isQuote ? "/app/devis" : "/app/factures";
  const selectedClient = clients.find((c) => c.id === clientId);

  /* --------------------------- Calculs temps réel -------------------------- */

  const computed = useMemo(() => {
    const rows = lines.map((line) => {
      const quantity = toNumber(line.quantity);
      const unitPrice = parseAmount(line.unitPrice || "0", currency);
      const taxRateBp = line.taxRateBp || 0;
      const discountPercent = Math.min(100, Math.max(0, toNumber(line.discountPercent || "0")));
      const totals = computeLine({ quantity, unitPrice, taxRateBp, discountPercent });
      return { ...line, quantityNum: quantity, unitPriceMinor: unitPrice, discountNum: discountPercent, ...totals };
    });
    const subtotal = rows.reduce((s, l) => s + l.lineSubtotal, 0);
    const taxTotal = rows.reduce((s, l) => s + l.lineTax, 0);
    const byRate = new Map<number, { base: number; tax: number }>();
    for (const row of rows) {
      const entry = byRate.get(row.taxRateBp) ?? { base: 0, tax: 0 };
      entry.base += row.lineSubtotal;
      entry.tax += row.lineTax;
      byRate.set(row.taxRateBp, entry);
    }
    const taxBreakdown = [...byRate.entries()]
      .filter(([, v]) => v.base !== 0 || v.tax !== 0)
      .sort((a, b) => a[0] - b[0])
      .map(([rateBp, v]) => ({ rateBp, ...v }));
    return { rows, subtotal, taxTotal, total: subtotal + taxTotal, taxBreakdown };
  }, [lines, currency]);

  /* ------------------------------- Mutations ------------------------------- */

  function updateLine(key: string, patch: Partial<EditorLine>) {
    setLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function removeLine(key: string) {
    setLines((prev) => (prev.length <= 1 ? prev : prev.filter((line) => line.key !== key)));
  }

  function addLine() {
    setLines((prev) => [...prev, newLine({ taxRateBp: defaultTaxRateBp })]);
  }

  function handleClientChange(nextClientId: string) {
    setClientId(nextClientId);
    const client = clients.find((c) => c.id === nextClientId);
    if (!client) return;
    // Pour un document existant, on ne touche ni à la devise ni à l'échéance.
    if (idRef.current) return;
    if (!isQuote) {
      setSecondDate(addDaysISO(firstDate, client.paymentTermsDays));
    }
    const untouched = lines.every((l) => !l.productId && !l.unitPrice.trim() && l.description.trim() === "");
    if (untouched && client.currency !== currency) setCurrency(client.currency);
  }

  function handleFirstDateChange(value: string) {
    setFirstDate(value);
    if (value && !idRef.current) {
      if (isQuote) setSecondDate(addDaysISO(value, 30));
      else if (selectedClient) setSecondDate(addDaysISO(value, selectedClient.paymentTermsDays));
    }
  }

  function handleCurrencyChange(next: string) {
    setCurrency(next);
  }

  function handleProductChange(key: string, productId: string) {
    if (productId === "free") {
      updateLine(key, { productId: null });
      return;
    }
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    updateLine(key, {
      productId: product.id,
      description: product.name,
      unit: product.unit,
      unitPrice: amountToInput(product.salePrice, currency),
      taxRateBp: product.taxRateBp,
    });
  }

  /* -------------------------------- Soumission ------------------------------ */

  function buildPayload() {
    const cleanLines = lines
      .filter((line) => line.description.trim().length > 0)
      .map((line) => ({
        productId: line.productId,
        description: line.description.trim(),
        quantity: toNumber(line.quantity),
        unit: line.unit.trim() || "unité",
        unitPrice: parseAmount(line.unitPrice || "0", currency),
        taxRateBp: line.taxRateBp || 0,
        discountPercent: Math.min(100, Math.max(0, toNumber(line.discountPercent || "0"))),
      }));
    return {
      id: idRef.current,
      clientId,
      issueDate: firstDate,
      currency,
      clientReference: clientReference.trim(),
      notes: notes.trim(),
      terms: terms.trim(),
      lines: cleanLines,
    };
  }

  function validate(): string | null {
    if (!clientId) return "Choisissez un client pour ce document.";
    if (!firstDate) return "Indiquez la date du document.";
    const clean = lines.filter((line) => line.description.trim().length > 0);
    if (clean.length === 0) return "Ajoutez au moins une ligne avec une désignation.";
    for (const line of clean) {
      if (!(toNumber(line.quantity) > 0)) return `Quantité invalide pour « ${line.description.trim()} ».`;
      if (toNumber(line.unitPrice) < 0) return `Prix unitaire invalide pour « ${line.description.trim()} ».`;
    }
    if (isQuote && secondDate && secondDate < firstDate) return "La date de validité doit être postérieure à la date du devis.";
    if (!isQuote && secondDate && secondDate < firstDate) return "La date d'échéance doit être postérieure à la date de facture.";
    return null;
  }

  function submit(shouldIssue: boolean) {
    const error = validate();
    if (error) {
      toast.error(error);
      return;
    }
    const payload = buildPayload();
    setIntent(shouldIssue ? "issue" : "save");

    startTransition(async () => {
      try {
        let savedId: string | undefined;
        let reference: string | undefined;

        if (isQuote) {
          const saved = await saveQuoteAction({ ...payload, validUntil: secondDate || undefined });
          if (!saved.ok) {
            toast.error(saved.error);
            return;
          }
          savedId = saved.id;
          if (shouldIssue && savedId) {
            const issued = await issueQuoteAction(savedId);
            if (!issued.ok) {
              toast.error(`Devis enregistré en brouillon, mais l'émission a échoué : ${issued.error}`);
              idRef.current = savedId;
              return;
            }
            reference = issued.reference;
          }
        } else {
          const saved = await saveInvoiceAction({ ...payload, dueDate: secondDate || undefined });
          if (!saved.ok) {
            toast.error(saved.error);
            return;
          }
          savedId = saved.id;
          if (shouldIssue && savedId) {
            const issued = await issueInvoiceAction(savedId);
            if (!issued.ok) {
              toast.error(`Facture enregistrée en brouillon, mais l'émission a échoué : ${issued.error}`);
              idRef.current = savedId;
              return;
            }
            reference = issued.reference;
          }
        }

        if (!savedId) {
          toast.error("Enregistrement impossible.");
          return;
        }
        idRef.current = savedId;
        if (shouldIssue) {
          toast.success(isQuote ? `Devis ${reference} émis` : `Facture ${reference} émise`);
        } else {
          toast.success(isQuote ? "Devis enregistré en brouillon" : "Facture enregistrée en brouillon");
        }
        router.push(`${basePath}/${savedId}`);
        router.refresh();
      } catch (err) {
        console.error(err);
        toast.error("Une erreur inattendue est survenue. Réessayez.");
      }
    });
  }

  const documentWord = isQuote ? "devis" : "facture";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <Link href={basePath} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-brand-700">
            <ArrowLeft className="size-4" /> {isQuote ? "Tous les devis" : "Toutes les factures"}
          </Link>
          <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
            {idRef.current ? `Modifier le ${documentWord}` : isQuote ? "Nouveau devis" : "Nouvelle facture"}
          </h1>
          <p className="mt-1 text-sm text-ink-soft">
            {idRef.current
              ? "Le document est encore en brouillon : modifiez-le librement."
              : `La référence définitive est attribuée automatiquement à l'émission du ${documentWord}.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" onClick={() => router.push(basePath)} disabled={pending}>
            Annuler
          </Button>
          <Button type="button" variant="outline" onClick={() => submit(false)} disabled={pending}>
            {pending && intent === "save" ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Enregistrer le brouillon
          </Button>
          <Button type="button" onClick={() => submit(true)} disabled={pending}>
            {pending && intent === "issue" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            Enregistrer et émettre
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          {/* Client & dates */}
          <Card>
            <CardHeader>
              <CardTitle>Client & dates</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Client" htmlFor="doc-client" required className="sm:col-span-2">
                <Select value={clientId || undefined} onValueChange={handleClientChange}>
                  <SelectTrigger id="doc-client">
                    <SelectValue placeholder="Choisir un client…" />
                  </SelectTrigger>
                  <SelectContent>
                    {clients.length === 0 && (
                      <div className="px-3 py-2 text-sm text-ink-muted">
                        Aucun client. Créez-en un depuis l&apos;onglet Clients.
                      </div>
                    )}
                    {clients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} · {c.reference}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label={isQuote ? "Date du devis" : "Date de facture"} htmlFor="doc-date" required>
                <Input id="doc-date" type="date" value={firstDate} onChange={(e) => handleFirstDateChange(e.target.value)} />
              </Field>
              <Field
                label={isQuote ? "Valable jusqu'au" : "Date d'échéance"}
                htmlFor="doc-second-date"
                hint={selectedClient ? `${selectedClient.paymentTermsDays === 0 ? "Comptant" : `Paiement à ${selectedClient.paymentTermsDays} jours`}` : undefined}
              >
                <Input id="doc-second-date" type="date" value={secondDate} onChange={(e) => setSecondDate(e.target.value)} min={firstDate} />
              </Field>

              <Field label="Référence client (bon de commande…)" htmlFor="doc-client-ref">
                <Input
                  id="doc-client-ref"
                  value={clientReference}
                  onChange={(e) => setClientReference(e.target.value)}
                  placeholder="BC-2026-045"
                />
              </Field>
              <Field label="Devise" htmlFor="doc-currency" hint={isQuote ? "Devise du devis" : "Devise de facturation"}>
                <Select value={currency} onValueChange={handleCurrencyChange}>
                  <SelectTrigger id="doc-currency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.values(CURRENCIES).map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </CardContent>
          </Card>

          {/* Lignes */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Lignes du {documentWord}</CardTitle>
                <p className="mt-0.5 text-sm text-ink-soft">
                  Choisissez un article du catalogue ou saisissez une ligne libre.
                </p>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {computed.rows.map((row, index) => (
                <div key={row.key} className="rounded-2xl border border-line bg-slate-50/50 p-3.5 sm:p-4">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-2.5 hidden items-center text-ink-muted sm:flex">
                      <GripVertical className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                        <Select value={row.productId ?? "free"} onValueChange={(value) => handleProductChange(row.key, value)}>
                          <SelectTrigger aria-label={`Article de la ligne ${index + 1}`}>
                            <SelectValue placeholder="Article…" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="free">Ligne libre (sans article)</SelectItem>
                            {products.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.reference} · {p.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Input
                          value={row.description}
                          onChange={(e) => updateLine(row.key, { description: e.target.value })}
                          placeholder="Désignation (obligatoire)"
                          aria-label={`Désignation de la ligne ${index + 1}`}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-12">
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[11px] font-medium text-ink-muted">Quantité</label>
                          <Input
                            value={row.quantity}
                            onChange={(e) => updateLine(row.key, { quantity: e.target.value })}
                            inputMode="decimal"
                            className="text-right tabular"
                            aria-label={`Quantité ligne ${index + 1}`}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[11px] font-medium text-ink-muted">Unité</label>
                          <Input
                            value={row.unit}
                            onChange={(e) => updateLine(row.key, { unit: e.target.value })}
                            aria-label={`Unité ligne ${index + 1}`}
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="mb-1 block text-[11px] font-medium text-ink-muted">Prix unitaire HT ({currency})</label>
                          <Input
                            value={row.unitPrice}
                            onChange={(e) => updateLine(row.key, { unitPrice: e.target.value })}
                            inputMode="decimal"
                            placeholder="0"
                            className="text-right tabular"
                            aria-label={`Prix unitaire ligne ${index + 1}`}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[11px] font-medium text-ink-muted">Remise %</label>
                          <Input
                            value={row.discountPercent}
                            onChange={(e) => updateLine(row.key, { discountPercent: e.target.value })}
                            inputMode="decimal"
                            className="text-right tabular"
                            aria-label={`Remise ligne ${index + 1}`}
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="mb-1 block text-[11px] font-medium text-ink-muted">TVA</label>
                          <Select
                            value={String(row.taxRateBp)}
                            onValueChange={(value) => updateLine(row.key, { taxRateBp: Number(value) })}
                          >
                            <SelectTrigger aria-label={`TVA ligne ${index + 1}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {!taxRates.some((r) => r.rateBp === row.taxRateBp) && (
                                <SelectItem value={String(row.taxRateBp)}>{row.taxRateBp / 100} %</SelectItem>
                              )}
                              {taxRates.map((rate) => (
                                <SelectItem key={rate.id} value={String(rate.rateBp)}>
                                  {rate.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 border-t border-line/80 pt-2.5">
                        <span className="text-xs text-ink-muted">
                          {formatQuantity(row.quantityNum)} {row.unit} × {formatMoney(row.unitPriceMinor, currency)}
                          {row.discountNum > 0 ? ` · remise ${formatQuantity(row.discountNum)} %` : ""}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="tabular text-sm font-bold text-ink">{formatMoney(row.lineTotal, currency)}</span>
                          <button
                            type="button"
                            onClick={() => removeLine(row.key)}
                            disabled={lines.length <= 1}
                            className="flex size-8 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-red-50 hover:text-red-600 disabled:pointer-events-none disabled:opacity-30"
                            aria-label={`Supprimer la ligne ${index + 1}`}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={addLine}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-brand-200 bg-brand-50/40 px-4 py-3 text-sm font-semibold text-brand-700 transition-colors hover:border-brand-300 hover:bg-brand-50"
              >
                <Plus className="size-4" /> Ajouter une ligne
              </button>
            </CardContent>
          </Card>

          {/* Notes & conditions */}
          <Card>
            <CardHeader>
              <CardTitle>Notes & conditions</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Notes (visibles sur le document)" htmlFor="doc-notes">
                <Textarea
                  id="doc-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={isQuote ? "Conditions particulières, délais de livraison…" : "Détails, mention de la commande…"}
                />
              </Field>
              <Field label="Conditions de règlement" htmlFor="doc-terms">
                <Textarea
                  id="doc-terms"
                  rows={3}
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  placeholder={isQuote ? "Devis valable 30 jours." : "Paiement à 30 jours. Pénalités de retard : 1 % par mois."}
                />
              </Field>
            </CardContent>
          </Card>
        </div>

        {/* Récapitulatif */}
        <div className="xl:sticky xl:top-24 xl:self-start">
          <Card className="overflow-hidden">
            <CardHeader className="border-b border-line bg-slate-50/60">
              <div>
                <CardTitle>Récapitulatif</CardTitle>
                <p className="mt-0.5 text-xs text-ink-soft">Calcul automatique en {currency}</p>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-5">
              <dl className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-ink-soft">Sous-total HT</dt>
                  <dd className="tabular font-semibold text-ink">{formatMoney(computed.subtotal, currency)}</dd>
                </div>
                {computed.taxBreakdown.length > 0 && (
                  <div className="space-y-1.5 border-t border-dashed border-line pt-2.5">
                    {computed.taxBreakdown.map((t) => (
                      <div key={t.rateBp} className="flex items-center justify-between text-xs">
                        <dt className="text-ink-muted">
                          TVA {formatQuantity(t.rateBp / 100)} % sur {formatMoney(t.base, currency)}
                        </dt>
                        <dd className="tabular font-medium text-ink-soft">{formatMoney(t.tax, currency)}</dd>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-dashed border-line pt-2.5">
                  <dt className="text-ink-soft">Total TVA</dt>
                  <dd className="tabular font-semibold text-ink">{formatMoney(computed.taxTotal, currency)}</dd>
                </div>
              </dl>

              <div className="rounded-2xl bg-gradient-to-br from-brand-900 to-brand-950 px-4 py-4 text-white">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">Total TTC</p>
                <p className="tabular mt-1 font-display text-2xl font-extrabold">{formatMoney(computed.total, currency)}</p>
                <p className="mt-1 text-xs text-white/60">
                  {computed.rows.filter((r) => r.description.trim()).length} ligne(s) · {currency}
                </p>
              </div>

              <div className="space-y-2">
                <Button type="button" className="w-full" onClick={() => submit(true)} disabled={pending}>
                  {pending && intent === "issue" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  Enregistrer et émettre
                </Button>
                <Button type="button" variant="outline" className="w-full" onClick={() => submit(false)} disabled={pending}>
                  {pending && intent === "save" ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                  Enregistrer le brouillon
                </Button>
              </div>

              <div className={cn("flex gap-2.5 rounded-xl px-3.5 py-3 text-xs leading-relaxed", "bg-brand-50 text-brand-900")}>
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-600" />
                <p>
                  {isQuote
                    ? "À l'émission, le devis reçoit sa référence automatique (ex. DEV-2026-0007) et devient envoyable au client."
                    : "À l'émission, la facture reçoit sa référence automatique (ex. FAC-2026-0008) et le stock des biens stockables est déduit."}
                </p>
              </div>
              {baseCurrency !== currency && (
                <p className="text-[11px] leading-relaxed text-ink-muted">
                  Document libellé en {currency} alors que la devise de base de l&apos;entreprise est {baseCurrency}.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
