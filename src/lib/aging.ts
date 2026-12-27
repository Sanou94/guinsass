import { daysBetween } from "./money";

export type Aging = {
  current: number;
  d1_30: number;
  d31_60: number;
  d61_90: number;
  d90plus: number;
  total: number;
};

export function emptyAging(): Aging {
  return { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90plus: 0, total: 0 };
}

/** Ajoute un montant dû dans la tranche d'ancienneté correspondant à son échéance. */
export function addToAging(aging: Aging, dueDate: string | null, today: string, amount: number): void {
  if (amount <= 0) return;
  aging.total += amount;
  if (!dueDate) {
    aging.current += amount;
    return;
  }
  const daysLate = daysBetween(dueDate, today);
  if (daysLate <= 0) aging.current += amount;
  else if (daysLate <= 30) aging.d1_30 += amount;
  else if (daysLate <= 60) aging.d31_60 += amount;
  else if (daysLate <= 90) aging.d61_90 += amount;
  else aging.d90plus += amount;
}

export const AGING_LABELS: Array<{ key: keyof Omit<Aging, "total">; label: string }> = [
  { key: "current", label: "Non échu" },
  { key: "d1_30", label: "1 – 30 j" },
  { key: "d31_60", label: "31 – 60 j" },
  { key: "d61_90", label: "61 – 90 j" },
  { key: "d90plus", label: "+ 90 j" },
];
