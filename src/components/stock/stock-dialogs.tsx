"use client";

import { useMemo, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, Loader2, Plus, Warehouse } from "lucide-react";
import { toast } from "sonner";
import { createWarehouseAction, recordStockMovementAction } from "@/app/app/ventes/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { amountToInput, formatQuantity, parseAmount } from "@/lib/money";
import { cn } from "@/lib/utils";

export type StockProductOption = {
  id: string;
  name: string;
  reference: string;
  unit: string;
  costPrice: number;
};

export type StockWarehouseOption = {
  id: string;
  name: string;
  reference: string;
};

export type StockLevelOption = {
  productId: string;
  warehouseId: string;
  quantity: number;
};

type MovementType = "in" | "out" | "adjustment";

const TYPES: Array<{ value: MovementType; label: string; icon: typeof ArrowDownToLine }> = [
  { value: "in", label: "Entrée", icon: ArrowDownToLine },
  { value: "out", label: "Sortie", icon: ArrowUpFromLine },
  { value: "adjustment", label: "Inventaire", icon: ClipboardCheck },
];

const IN_REASONS = ["Achat fournisseur", "Stock initial", "Retour client", "Transfert entrant", "Autre"];
const OUT_REASONS = ["Vente", "Casse / perte", "Retour fournisseur", "Transfert sortant", "Autre"];

function toNumber(value: string): number {
  const n = Number.parseFloat(String(value).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function StockMovementDialog({
  products,
  warehouses,
  levels,
  currency,
  defaultWarehouseId,
  initial,
  trigger,
}: {
  products: StockProductOption[];
  warehouses: StockWarehouseOption[];
  levels: StockLevelOption[];
  currency: string;
  defaultWarehouseId?: string;
  initial?: { productId?: string; warehouseId?: string; type?: MovementType };
  trigger?: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [type, setType] = useState<MovementType>(initial?.type ?? "in");
  const [productId, setProductId] = useState(initial?.productId ?? "");
  const [warehouseId, setWarehouseId] = useState(initial?.warehouseId ?? defaultWarehouseId ?? warehouses[0]?.id ?? "");
  const [quantity, setQuantity] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");

  const product = products.find((p) => p.id === productId);
  const currentQty = useMemo(() => {
    const level = levels.find((l) => l.productId === productId && l.warehouseId === warehouseId);
    return level?.quantity ?? 0;
  }, [levels, productId, warehouseId]);

  const entered = toNumber(quantity);
  const delta = type === "in" ? entered : type === "out" ? -entered : entered - currentQty;

  function reset() {
    setQuantity("");
    setUnitCost("");
    setReason("");
    setNote("");
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setType(initial?.type ?? "in");
      setProductId(initial?.productId ?? "");
      setWarehouseId(initial?.warehouseId ?? defaultWarehouseId ?? warehouses[0]?.id ?? "");
      reset();
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!productId) {
      toast.error("Choisissez un produit.");
      return;
    }
    if (!warehouseId) {
      toast.error("Choisissez un dépôt.");
      return;
    }
    if (!(entered > 0) && type !== "adjustment") {
      toast.error("Saisissez une quantité supérieure à zéro.");
      return;
    }
    if (type === "adjustment" && entered < 0) {
      toast.error("La quantité comptée ne peut pas être négative.");
      return;
    }
    startTransition(async () => {
      const result = await recordStockMovementAction({
        productId,
        warehouseId,
        type,
        quantity: entered,
        unitCost: type === "in" ? parseAmount(unitCost || "0", currency) : undefined,
        reason: reason.trim() || undefined,
        note: note.trim() || undefined,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Mouvement enregistré");
      setOpen(false);
      router.refresh();
    });
  }

  const reasons = type === "in" ? IN_REASONS : OUT_REASONS;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Plus className="size-4" /> Mouvement de stock
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{initial?.type === "adjustment" ? "Ajuster le stock" : "Nouveau mouvement de stock"}</DialogTitle>
          <p className="text-sm text-ink-soft">
            Chaque mouvement est numéroté automatiquement et met à jour le coût moyen pondéré (CMP).
          </p>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {TYPES.map((t) => {
                const active = type === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => {
                      setType(t.value);
                      setReason("");
                      if (t.value === "adjustment") setQuantity("");
                    }}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all",
                      active
                        ? t.value === "in"
                          ? "border-accent-300 bg-accent-50 text-accent-800"
                          : t.value === "out"
                            ? "border-amber-300 bg-amber-50 text-amber-800"
                            : "border-brand-300 bg-brand-50 text-brand-800"
                        : "border-line bg-white text-ink-soft hover:bg-slate-50",
                    )}
                  >
                    <t.icon className="size-4" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Produit" htmlFor="mv-product" required className="sm:col-span-2">
                <Select value={productId || undefined} onValueChange={setProductId}>
                  <SelectTrigger id="mv-product">
                    <SelectValue placeholder="Choisir un produit stockable…" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.reference} · {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Dépôt" htmlFor="mv-warehouse" required>
                <Select value={warehouseId || undefined} onValueChange={setWarehouseId}>
                  <SelectTrigger id="mv-warehouse">
                    <SelectValue placeholder="Choisir un dépôt…" />
                  </SelectTrigger>
                  <SelectContent>
                    {warehouses.map((w) => (
                      <SelectItem key={w.id} value={w.id}>
                        {w.name} · {w.reference}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field
                label={type === "adjustment" ? "Quantité comptée (physique)" : "Quantité"}
                htmlFor="mv-qty"
                required
                hint={product ? `Stock actuel : ${formatQuantity(currentQty)} ${product.unit}` : undefined}
              >
                <Input
                  id="mv-qty"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  inputMode="decimal"
                  placeholder={type === "adjustment" && product ? formatQuantity(currentQty) : "0"}
                  className="tabular text-right"
                />
              </Field>

              {type === "in" && (
                <Field label={`Coût unitaire HT (${currency})`} htmlFor="mv-cost" hint="Prix d'achat pour le calcul du CMP.">
                  <Input
                    id="mv-cost"
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    inputMode="decimal"
                    placeholder={product ? amountToInput(product.costPrice, currency) : "0"}
                    className="tabular text-right"
                  />
                </Field>
              )}

              {type !== "adjustment" && (
                <Field label="Motif" htmlFor="mv-reason">
                  <Select value={reason || "Autre"} onValueChange={setReason}>
                    <SelectTrigger id="mv-reason">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {reasons.map((r) => (
                        <SelectItem key={r} value={r}>
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}

              <Field label="Note (optionnel)" htmlFor="mv-note" className="sm:col-span-2">
                <Textarea id="mv-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Fournisseur, bon de livraison, observation…" />
              </Field>
            </div>

            {product && (
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm">
                <span className="text-ink-soft">
                  Stock après mouvement
                  {type === "adjustment" && entered >= 0 && (
                    <span className="ml-1 text-xs text-ink-muted">(écart {delta > 0 ? "+" : ""}{formatQuantity(delta)} {product.unit})</span>
                  )}
                </span>
                <span className={cn("tabular font-bold", currentQty + delta < 0 ? "text-red-600" : "text-ink")}>
                  {formatQuantity(currentQty + delta)} {product.unit}
                </span>
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" />}
              {type === "in" ? "Enregistrer l'entrée" : type === "out" ? "Enregistrer la sortie" : "Valider l'inventaire"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function WarehouseDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await createWarehouseAction({
        name: String(fd.get("name") ?? ""),
        address: String(fd.get("address") ?? ""),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Dépôt créé · ${result.reference}`);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Warehouse className="size-4" /> Nouveau dépôt
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nouveau dépôt</DialogTitle>
          <p className="text-sm text-ink-soft">La référence du dépôt (DEP-03…) est générée automatiquement.</p>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <Field label="Nom du dépôt" htmlFor="wh-name" required>
              <Input id="wh-name" name="name" required placeholder="Boutique Plateau" autoFocus />
            </Field>
            <Field label="Adresse (optionnel)" htmlFor="wh-address">
              <Input id="wh-address" name="address" placeholder="Marché Kermel, Dakar" />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" />}
              Créer le dépôt
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
