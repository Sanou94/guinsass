import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Vrai si la valeur est un UUID bien formé (à vérifier avant toute requête par identifiant). */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/** Statut affiché d'une facture (ajoute « en retard » / « partielle » calculés). */
export function invoiceDisplayStatus(invoice: {
  status: string;
  dueDate?: string | null;
  issueDate?: string | null;
  amountPaid: number;
  total: number;
}): { label: string; tone: "neutral" | "info" | "brand" | "success" | "warning" | "danger" | "outline" } {
  if (invoice.status === "draft") return { label: "Brouillon", tone: "neutral" };
  if (invoice.status === "cancelled") return { label: "Annulée", tone: "outline" };
  if (invoice.status === "paid" || (invoice.total > 0 && invoice.amountPaid >= invoice.total)) {
    return { label: "Payée", tone: "success" };
  }
  const today = new Date().toISOString().slice(0, 10);
  if (invoice.status === "partial" || invoice.amountPaid > 0) {
    if (invoice.dueDate && invoice.dueDate < today) return { label: "En retard", tone: "danger" };
    return { label: "Partielle", tone: "warning" };
  }
  if (invoice.dueDate && invoice.dueDate < today) return { label: "En retard", tone: "danger" };
  return { label: "Envoyée", tone: "info" };
}

export function quoteDisplayStatus(quote: { status: string; validUntil?: string | null }): {
  label: string;
  tone: "neutral" | "info" | "brand" | "success" | "warning" | "danger" | "outline";
} {
  const today = new Date().toISOString().slice(0, 10);
  switch (quote.status) {
    case "draft":
      return { label: "Brouillon", tone: "neutral" };
    case "sent":
      if (quote.validUntil && quote.validUntil < today) return { label: "Expiré", tone: "warning" };
      return { label: "Envoyé", tone: "info" };
    case "accepted":
      return { label: "Accepté", tone: "success" };
    case "declined":
      return { label: "Refusé", tone: "danger" };
    case "converted":
      return { label: "Facturé", tone: "brand" };
    default:
      return { label: quote.status, tone: "neutral" };
  }
}

export function isOverdue(invoice: { status: string; dueDate?: string | null; amountPaid: number; total: number }): boolean {
  const today = new Date().toISOString().slice(0, 10);
  return (
    !["draft", "cancelled", "paid"].includes(invoice.status) &&
    invoice.amountPaid < invoice.total &&
    !!invoice.dueDate &&
    invoice.dueDate < today
  );
}

export {
  formatMoney,
  formatDate,
  formatDateLong,
  formatQuantity,
  formatNumber,
  todayISO,
  toISODate,
  addDaysISO,
  daysBetween,
  amountToInput,
  parseAmount,
  amountInWords,
} from "./money";
