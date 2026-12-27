"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Building2, Landmark, Loader2, Plus, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { createTreasuryAccountAction } from "@/app/app/ventes/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormGrid, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CURRENCIES, TREASURY_TYPE_LABELS } from "@/lib/constants";
import { parseAmount, todayISO } from "@/lib/money";
import { cn } from "@/lib/utils";

const TYPES: Array<{ value: "bank" | "cash" | "mobile_money"; icon: typeof Landmark }> = [
  { value: "bank", icon: Landmark },
  { value: "cash", icon: Building2 },
  { value: "mobile_money", icon: Smartphone },
];

export function TreasuryAccountDialog({ defaultCurrency }: { defaultCurrency: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [type, setType] = useState<"bank" | "cash" | "mobile_money">("bank");
  const [currency, setCurrency] = useState(defaultCurrency);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await createTreasuryAccountAction({
        name: String(fd.get("name") ?? ""),
        type,
        bankName: String(fd.get("bankName") ?? ""),
        accountNumber: String(fd.get("accountNumber") ?? ""),
        currency,
        openingBalance: parseAmount(String(fd.get("openingBalance") ?? "0"), currency),
        openingDate: String(fd.get("openingDate") ?? todayISO()),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Compte créé · ${result.reference}`);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Plus className="size-4" /> Nouveau compte
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Nouveau compte de trésorerie</DialogTitle>
          <p className="text-sm text-ink-soft">Banque, caisse ou Mobile Money — la référence (BQ-01, CAI-02…) est automatique.</p>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {TYPES.map((t) => {
                const active = type === t.value;
                const Icon = t.icon;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setType(t.value)}
                    className={cn(
                      "flex flex-col items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all",
                      active ? "border-brand-300 bg-brand-50 text-brand-800" : "border-line bg-white text-ink-soft hover:bg-slate-50",
                    )}
                  >
                    <Icon className="size-4" />
                    {TREASURY_TYPE_LABELS[t.value]}
                  </button>
                );
              })}
            </div>
            <FormGrid>
              <Field label="Nom du compte" htmlFor="tr-name" required className="sm:col-span-2">
                <Input
                  id="tr-name"
                  name="name"
                  required
                  placeholder={type === "bank" ? "Banque Atlantique — Compte courant" : type === "cash" ? "Caisse boutique 2" : "Orange Money — Marchand"}
                  autoFocus
                />
              </Field>
              <Field label={type === "bank" ? "Banque" : "Opérateur"} htmlFor="tr-bank">
                <Input id="tr-bank" name="bankName" placeholder={type === "bank" ? "Banque Atlantique" : "Orange Money"} />
              </Field>
              <Field label={type === "bank" ? "Numéro de compte / IBAN" : "Numéro de téléphone / compte"} htmlFor="tr-number">
                <Input id="tr-number" name="accountNumber" placeholder={type === "bank" ? "SN08 ATLA 0001…" : "77 123 45 67"} />
              </Field>
              <Field label="Devise" htmlFor="tr-currency">
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger id="tr-currency">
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
              <Field label={`Solde d'ouverture (${currency})`} htmlFor="tr-balance" hint="Solde à la date d'ouverture.">
                <Input id="tr-balance" name="openingBalance" inputMode="decimal" defaultValue="0" className="tabular text-right" />
              </Field>
              <Field label="Date d'ouverture" htmlFor="tr-date">
                <Input id="tr-date" name="openingDate" type="date" defaultValue={todayISO()} />
              </Field>
            </FormGrid>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" />}
              Créer le compte
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
