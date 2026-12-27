"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Banknote, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { recordPaymentAction } from "@/app/app/ventes/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormGrid, Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PAYMENT_METHODS, TREASURY_TYPE_LABELS } from "@/lib/constants";
import { amountToInput, parseAmount, todayISO } from "@/lib/money";
import { formatMoney } from "@/lib/utils";

export function PaymentDialog({
  invoiceId,
  currency,
  balance,
  accounts,
}: {
  invoiceId: string;
  currency: string;
  balance: number;
  accounts: Array<{ id: string; name: string; type: string; reference: string }>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [method, setMethod] = useState("transfer");
  const [accountId, setAccountId] = useState<string>("none");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const amount = parseAmount(String(fd.get("amount") ?? "0"), currency);
    startTransition(async () => {
      const result = await recordPaymentAction({
        invoiceId,
        amount,
        method,
        treasuryAccountId: accountId === "none" ? null : accountId,
        date: String(fd.get("date") ?? todayISO()),
        note: String(fd.get("note") ?? ""),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const rest = result.balance ?? 0;
      toast.success(
        rest <= 0
          ? `Paiement ${result.reference} enregistré · facture soldée 🎉`
          : `Paiement ${result.reference} enregistré · reste ${formatMoney(rest, currency)}`,
      );
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="accent">
          <Banknote className="size-4" /> Encaisser un paiement
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Enregistrer un paiement</DialogTitle>
          <p className="text-sm text-ink-soft">
            Solde restant dû : <span className="tabular font-semibold text-ink">{formatMoney(balance, currency)}</span>
          </p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <FormGrid>
              <Field label={`Montant encaissé (${currency})`} htmlFor="pay-amount" required>
                <Input
                  id="pay-amount"
                  name="amount"
                  inputMode="decimal"
                  required
                  defaultValue={amountToInput(balance, currency)}
                  className="tabular text-right"
                  autoFocus
                />
              </Field>
              <Field label="Date" htmlFor="pay-date" required>
                <Input id="pay-date" name="date" type="date" required defaultValue={todayISO()} />
              </Field>
              <Field label="Mode de paiement" htmlFor="pay-method">
                <Select value={method} onValueChange={setMethod}>
                  <SelectTrigger id="pay-method">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(PAYMENT_METHODS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Compte crédité" htmlFor="pay-account" hint="Met à jour votre trésorerie.">
                <Select value={accountId} onValueChange={setAccountId}>
                  <SelectTrigger id="pay-account">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Aucun compte</SelectItem>
                    {accounts.map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.name} · {TREASURY_TYPE_LABELS[account.type] ?? account.type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Note (optionnel)" htmlFor="pay-note" className="sm:col-span-2">
                <Textarea id="pay-note" name="note" rows={2} placeholder="N° de chèque, référence du virement…" />
              </Field>
            </FormGrid>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="accent" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" />}
              Valider le paiement
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
