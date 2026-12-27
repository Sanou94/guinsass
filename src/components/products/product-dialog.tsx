"use client";

import { useState, useTransition, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { saveProduct } from "@/app/app/produits/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormGrid, Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PRODUCT_TYPES } from "@/lib/constants";
import { amountToInput, parseAmount } from "@/lib/money";

export type EditableProduct = {
  id: string;
  reference: string;
  name: string;
  description: string | null;
  type: string;
  unit: string;
  salePrice: number;
  costPrice: number;
  taxRateBp: number;
  trackStock: boolean;
  reorderPoint: string;
  barcode: string | null;
};

export function ProductDialog({
  product,
  taxRates,
  currency,
  defaultOpen = false,
}: {
  product?: EditableProduct;
  taxRates: Array<{ id: string; name: string; rateBp: number }>;
  currency: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [pending, startTransition] = useTransition();
  const [type, setType] = useState(product?.type ?? "service");
  const defaultRate = taxRates.find((r) => r.rateBp === (product?.taxRateBp ?? 1800)) ?? taxRates.find((r) => r.rateBp === 1800) ?? taxRates[0];
  const [taxRateBp, setTaxRateBp] = useState(String(defaultRate?.rateBp ?? 0));
  const router = useRouter();
  const pathname = usePathname();
  const isEdit = Boolean(product);
  const tracksStock = type === "stockable";

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next && defaultOpen && !isEdit) router.replace(pathname);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await saveProduct({
        id: product?.id,
        name: String(fd.get("name") ?? ""),
        description: String(fd.get("description") ?? ""),
        type: type as "service" | "stockable" | "consumable",
        unit: String(fd.get("unit") ?? "unité"),
        salePrice: parseAmount(String(fd.get("salePrice") ?? "0"), currency),
        costPrice: parseAmount(String(fd.get("costPrice") ?? "0"), currency),
        taxRateBp: Number(taxRateBp) || 0,
        trackStock: tracksStock,
        reorderPoint: Number(String(fd.get("reorderPoint") ?? "0").replace(",", ".")) || 0,
        barcode: String(fd.get("barcode") ?? ""),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(isEdit ? "Produit mis à jour" : `Produit créé · ${result.reference}`);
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
            <Plus className="size-4" /> Nouveau produit
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Modifier ${product?.name}` : "Nouveau produit ou service"}</DialogTitle>
          <p className="text-sm text-ink-soft">
            {isEdit ? `Référence ${product?.reference} — attribuée automatiquement.` : "La référence article (ART-0001…) est générée automatiquement."}
          </p>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <FormGrid>
              <Field label="Nom de l'article" htmlFor="product-name" required className="sm:col-span-2">
                <Input id="product-name" name="name" required defaultValue={product?.name ?? ""} placeholder="Sac de riz parfumé 25 kg" />
              </Field>
              <Field label="Type" htmlFor="product-type">
                <Select value={type} onValueChange={setType}>
                  <SelectTrigger id="product-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(PRODUCT_TYPES).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Unité" htmlFor="product-unit" required hint="sac, kg, litre, heure, course…">
                <Input id="product-unit" name="unit" required defaultValue={product?.unit ?? "unité"} />
              </Field>
              <Field label={`Prix de vente HT (${currency})`} htmlFor="product-sale" required>
                <Input id="product-sale" name="salePrice" inputMode="decimal" required defaultValue={product ? amountToInput(product.salePrice, currency) : ""} placeholder="18 500" />
              </Field>
              <Field label={`Coût d'achat (${currency})`} htmlFor="product-cost" hint="Sert au calcul du coût moyen pondéré.">
                <Input id="product-cost" name="costPrice" inputMode="decimal" defaultValue={product ? amountToInput(product.costPrice, currency) : "0"} />
              </Field>
              <Field label="Taux de TVA" htmlFor="product-tax">
                <Select value={taxRateBp} onValueChange={setTaxRateBp}>
                  <SelectTrigger id="product-tax">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {taxRates.map((rate) => (
                      <SelectItem key={rate.id} value={String(rate.rateBp)}>
                        {rate.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Code-barres" htmlFor="product-barcode" hint="Optionnel — utile pour la caisse et l'inventaire.">
                <Input id="product-barcode" name="barcode" defaultValue={product?.barcode ?? ""} placeholder="3401000000011" />
              </Field>
              {tracksStock && (
                <>
                  <Field label="Seuil d'alerte (stock minimum)" htmlFor="product-reorder" hint="Alerte dès que la quantité totale atteint ce seuil.">
                    <Input id="product-reorder" name="reorderPoint" type="number" min={0} step="0.001" defaultValue={product?.reorderPoint ?? "0"} />
                  </Field>
                  <div className="flex items-end">
                    <p className="rounded-xl bg-brand-50 px-3.5 py-2.5 text-xs leading-relaxed text-brand-900">
                      Le stock est suivi par dépôt avec un coût moyen pondéré. Saisissez une entrée de stock depuis l&apos;écran Stock.
                    </p>
                  </div>
                </>
              )}
              <Field label="Description" htmlFor="product-desc" className="sm:col-span-2">
                <Textarea id="product-desc" name="description" rows={2} defaultValue={product?.description ?? ""} placeholder="Détails affichés sur les devis et factures (optionnel)." />
              </Field>
            </FormGrid>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => handleOpenChange(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" />}
              {isEdit ? "Enregistrer" : "Créer le produit"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
