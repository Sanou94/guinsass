"use client";

import { useState, useTransition, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { saveClient } from "@/app/app/clients/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormGrid, Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { amountToInput, parseAmount } from "@/lib/money";
import { CURRENCIES, CLIENT_TYPES } from "@/lib/constants";

export type EditableClient = {
  id: string;
  reference: string;
  type: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  taxId: string | null;
  tradeRegister: string | null;
  currency: string;
  paymentTermsDays: number;
  creditLimit: number;
  notes: string | null;
};

export function ClientDialog({
  client,
  defaultOpen = false,
  defaultCurrency,
}: {
  client?: EditableClient;
  defaultOpen?: boolean;
  defaultCurrency: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [pending, startTransition] = useTransition();
  const [type, setType] = useState(client?.type === "individual" ? "individual" : "company");
  const [currency, setCurrency] = useState(client?.currency ?? defaultCurrency);
  const router = useRouter();
  const pathname = usePathname();
  const isEdit = Boolean(client);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next && defaultOpen && !isEdit) router.replace(pathname);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fd = new FormData(form);
    startTransition(async () => {
      const result = await saveClient({
        id: client?.id,
        type: type as "company" | "individual",
        name: String(fd.get("name") ?? ""),
        contactName: String(fd.get("contactName") ?? ""),
        email: String(fd.get("email") ?? ""),
        phone: String(fd.get("phone") ?? ""),
        address: String(fd.get("address") ?? ""),
        city: String(fd.get("city") ?? ""),
        taxId: String(fd.get("taxId") ?? ""),
        tradeRegister: String(fd.get("tradeRegister") ?? ""),
        currency,
        paymentTermsDays: Number(fd.get("paymentTermsDays") ?? 30) || 0,
        creditLimit: parseAmount(String(fd.get("creditLimit") ?? "0"), currency),
        notes: String(fd.get("notes") ?? ""),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(isEdit ? "Client mis à jour" : `Client créé · ${result.reference}`);
      setOpen(false);
      if (defaultOpen && !isEdit) router.replace(pathname);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {isEdit ? (
          <Button variant="outline" size="sm">
            <Pencil className="size-3.5" /> Modifier
          </Button>
        ) : (
          <Button>
            <Plus className="size-4" /> Nouveau client
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Modifier ${client?.name}` : "Nouveau client"}</DialogTitle>
          <p className="text-sm text-ink-soft">
            {isEdit ? `Référence ${client?.reference} — attribuée automatiquement.` : "La référence client (CLI-0001…) est générée automatiquement."}
          </p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <FormGrid>
              <Field label="Type de client" htmlFor="client-type">
                <Select value={type} onValueChange={setType}>
                  <SelectTrigger id="client-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(CLIENT_TYPES).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Nom / Raison sociale" htmlFor="client-name" required>
                <Input id="client-name" name="name" required defaultValue={client?.name ?? ""} placeholder="Épicerie Le Bon Prix" />
              </Field>
              <Field label="Personne de contact" htmlFor="client-contact">
                <Input id="client-contact" name="contactName" defaultValue={client?.contactName ?? ""} placeholder="Fatou Ndiaye" />
              </Field>
              <Field label="Téléphone" htmlFor="client-phone">
                <Input id="client-phone" name="phone" defaultValue={client?.phone ?? ""} placeholder="+221 77 000 00 00" />
              </Field>
              <Field label="Adresse e-mail" htmlFor="client-email">
                <Input id="client-email" name="email" type="email" defaultValue={client?.email ?? ""} placeholder="contact@client.com" />
              </Field>
              <Field label="Ville" htmlFor="client-city">
                <Input id="client-city" name="city" defaultValue={client?.city ?? ""} placeholder="Dakar" />
              </Field>
              <Field label="Adresse" htmlFor="client-address" className="sm:col-span-2">
                <Input id="client-address" name="address" defaultValue={client?.address ?? ""} placeholder="12, rue 10 × 21, Médina" />
              </Field>
              <Field label="NIF / IFU" htmlFor="client-taxid">
                <Input id="client-taxid" name="taxId" defaultValue={client?.taxId ?? ""} placeholder="NINEA 0012345678" />
              </Field>
              <Field label="RCCM / RC" htmlFor="client-rc">
                <Input id="client-rc" name="tradeRegister" defaultValue={client?.tradeRegister ?? ""} placeholder="SN-DKR-2021-A-0456" />
              </Field>
              <Field label="Devise de facturation" htmlFor="client-currency">
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger id="client-currency">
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
              <div className="grid grid-cols-2 gap-3">
                <Field label="Délai de paiement" htmlFor="client-terms" hint="Jours">
                  <Input id="client-terms" name="paymentTermsDays" type="number" min={0} max={365} defaultValue={client?.paymentTermsDays ?? 30} />
                </Field>
                <Field label="Plafond de crédit" htmlFor="client-credit" hint="0 = illimité">
                  <Input
                    id="client-credit"
                    name="creditLimit"
                    inputMode="decimal"
                    defaultValue={client ? amountToInput(client.creditLimit, client.currency) : "0"}
                  />
                </Field>
              </div>
              <Field label="Notes internes" htmlFor="client-notes" className="sm:col-span-2">
                <Textarea id="client-notes" name="notes" rows={2} defaultValue={client?.notes ?? ""} placeholder="Informations utiles (horaires de livraison, contact comptable…)" />
              </Field>
            </FormGrid>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => handleOpenChange(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" />}
              {isEdit ? "Enregistrer" : "Créer le client"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
