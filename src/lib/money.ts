import { currencyDecimals } from "./constants";

/** Formate un montant exprimé en unité mineure (entier) selon la devise. */
export function formatMoney(minor: number, currency: string): string {
  const decimals = currencyDecimals(currency);
  const value = (minor || 0) / 10 ** decimals;
  try {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(value);
  } catch {
    return `${value.toFixed(decimals)} ${currency}`;
  }
}

/** Formate un montant sans symbole (pour les champs de saisie). */
export function amountToInput(minor: number, currency: string): string {
  const decimals = currencyDecimals(currency);
  const value = (minor || 0) / 10 ** decimals;
  return decimals === 0 ? String(Math.round(value)) : value.toFixed(decimals);
}

/** Transforme une saisie utilisateur en unité mineure. */
export function parseAmount(input: string | number, currency: string): number {
  const decimals = currencyDecimals(currency);
  if (typeof input === "number") return Math.round(input * 10 ** decimals);
  const cleaned = String(input)
    .replace(/\s/g, "")
    .replace(/\u00a0/g, "")
    .replace(",", ".")
    .replace(/[^\d.-]/g, "");
  const value = Number.parseFloat(cleaned);
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10 ** decimals);
}

export function formatQuantity(value: number | string): string {
  const n = typeof value === "string" ? Number.parseFloat(value) : value;
  if (!Number.isFinite(n)) return "0";
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(n);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("fr-FR").format(value);
}

export function formatDate(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const date = typeof iso === "string" ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso) : iso;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric" }).format(date);
}

export function formatDateLong(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
}

export function todayISO(): string {
  const d = new Date();
  return toISODate(d);
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysISO(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00`);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export function daysBetween(fromISO: string, toISO: string): number {
  const a = new Date(`${fromISO}T00:00:00`).getTime();
  const b = new Date(`${toISO}T00:00:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}

export type LineInput = {
  quantity: number;
  unitPrice: number; // mineur
  taxRateBp: number;
  discountPercent: number;
};

export type LineTotals = {
  lineSubtotal: number;
  lineTax: number;
  lineTotal: number;
};

export function computeLine(line: LineInput): LineTotals {
  const gross = line.quantity * line.unitPrice;
  const lineSubtotal = Math.round(gross * (1 - (line.discountPercent || 0) / 100));
  const lineTax = Math.round((lineSubtotal * line.taxRateBp) / 10000);
  return { lineSubtotal, lineTax, lineTotal: lineSubtotal + lineTax };
}

export function computeTotals(lines: LineInput[]): { subtotal: number; taxTotal: number; total: number } {
  let subtotal = 0;
  let taxTotal = 0;
  for (const line of lines) {
    const t = computeLine(line);
    subtotal += t.lineSubtotal;
    taxTotal += t.lineTax;
  }
  return { subtotal, taxTotal, total: subtotal + taxTotal };
}

/** Convertit un montant d'une devise vers une autre (taux = 1 devise source = exchangeRate devise cible). */
export function convertAmount(minor: number, fromCurrency: string, toCurrency: string, exchangeRate: number): number {
  if (fromCurrency === toCurrency) return minor;
  const from = minor / 10 ** currencyDecimals(fromCurrency);
  const to = from * exchangeRate;
  return Math.round(to * 10 ** currencyDecimals(toCurrency));
}

const UNITS = [
  "zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix",
  "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf",
];
const TENS = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];

function belowHundred(n: number): string {
  if (n < 20) return UNITS[n];
  const t = Math.floor(n / 10);
  const u = n % 10;
  if (t === 7 || t === 9) {
    const rest = n - (t - 1) * 10;
    return `${TENS[t]}-${belowHundred(rest)}`;
  }
  if (u === 0) return TENS[t];
  if (u === 1 && t !== 8) return `${TENS[t]} et un`;
  return `${TENS[t]}-${UNITS[u]}`;
}

function belowThousand(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  let out = "";
  if (h === 1) out = "cent";
  else if (h > 1) out = `${UNITS[h]} cent${rest === 0 ? "s" : ""}`;
  if (rest > 0) out = out ? `${out} ${belowHundred(rest)}` : belowHundred(rest);
  return out;
}

/** Écrit un entier en toutes lettres en français. */
export function numberToFrenchWords(value: number): string {
  let n = Math.abs(Math.round(value));
  if (n === 0) return "zéro";
  const parts: string[] = [];
  const scales: Array<[number, string, string]> = [
    [1_000_000_000, "milliard", "milliards"],
    [1_000_000, "million", "millions"],
    [1_000, "mille", "mille"],
  ];
  for (const [scale, singular, plural] of scales) {
    if (n >= scale) {
      const count = Math.floor(n / scale);
      n = n % scale;
      if (scale === 1000) {
        parts.push(count === 1 ? "mille" : `${belowThousand(count)} mille`);
      } else {
        parts.push(`${belowThousand(count)} ${count === 1 ? singular : plural}`);
      }
    }
  }
  if (n > 0) parts.push(belowThousand(n));
  return parts.join(" ");
}

export function amountInWords(minor: number, currency: string): string {
  const decimals = currencyDecimals(currency);
  const major = Math.floor(Math.abs(minor) / 10 ** decimals);
  const cents = Math.abs(minor) % 10 ** decimals;
  const names: Record<string, [string, string]> = {
    XOF: ["franc CFA", "francs CFA"],
    XAF: ["franc CFA", "francs CFA"],
    GNF: ["franc guinéen", "francs guinéens"],
    CDF: ["franc congolais", "francs congolais"],
    KMF: ["franc comorien", "francs comoriens"],
    EUR: ["euro", "euros"],
    USD: ["dollar américain", "dollars américains"],
    MAD: ["dirham", "dirhams"],
    GHS: ["cedi", "cedis"],
    NGN: ["naira", "nairas"],
  };
  const [singular, plural] = names[currency] ?? [currency, currency];
  let text = `${numberToFrenchWords(major)} ${major > 1 ? plural : singular}`;
  if (decimals > 0 && cents > 0) {
    text += ` et ${numberToFrenchWords(cents)} ${cents > 1 ? "centimes" : "centime"}`;
  }
  return text;
}
