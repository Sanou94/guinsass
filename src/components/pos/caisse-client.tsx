"use client";

import { useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
  X,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { closeCashSessionAction, createPosSaleAction, openCashSessionAction } from "@/app/app/ventes/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/misc";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { currencyDecimals } from "@/lib/constants";
import { computeLine, formatMoney, formatQuantity, parseAmount, amountToInput } from "@/lib/money";
import { cn } from "@/lib/utils";

/* ----------------------------- Ouverture de caisse ------------------------- */

export function OpenSessionForm({
  accounts,
  currency,
}: {
  accounts: Array<{ id: string; name: string; reference: string }>;
  currency: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [amount, setAmount] = useState("0");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accountId) {
      toast.error("Choisissez une caisse.");
      return;
    }
    startTransition(async () => {
      const result = await openCashSessionAction({
        treasuryAccountId: accountId,
        openingFloat: parseAmount(amount, currency),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Session ${result.reference} ouverte · bonne vente !`);
      router.refresh();
    });
  }

  if (accounts.length === 0) {
    return (
      <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
        Aucune caisse (espèces) n&apos;est paramétrée. Créez une caisse depuis{" "}
        <Link href="/app/finance" className="font-semibold underline">
          Finance
        </Link>{" "}
        pour ouvrir une session.
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Caisse à ouvrir" htmlFor="open-account">
        <Select value={accountId} onValueChange={setAccountId}>
          <SelectTrigger id="open-account">
            <SelectValue placeholder="Choisir une caisse…" />
          </SelectTrigger>
          <SelectContent>
            {accounts.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name} · {a.reference}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label={`Fond de caisse initial (${currency})`} htmlFor="open-float" hint="Montant en espèces présent dans le tiroir à l'ouverture.">
        <Input id="open-float" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className="tabular text-right" />
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />}
        Ouvrir la session de caisse
      </Button>
    </form>
  );
}

/* ----------------------------- Clôture de caisse --------------------------- */

export function CloseSessionDialog({
  sessionId,
  expectedCash,
  currency,
  size = "default",
}: {
  sessionId: string;
  expectedCash: number;
  currency: string;
  size?: "default" | "sm";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [counted, setCounted] = useState(amountToInput(expectedCash, currency));
  const [note, setNote] = useState("");

  const countedMinor = parseAmount(counted, currency);
  const diff = countedMinor - expectedCash;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await closeCashSessionAction({
        sessionId,
        countedAmount: countedMinor,
        note: note.trim() || undefined,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const d = result.difference ?? 0;
      toast.success(
        d === 0
          ? "Caisse clôturée · aucun écart de caisse 👍"
          : `Caisse clôturée · écart ${d > 0 ? "positif" : "négatif"} de ${formatMoney(Math.abs(d), currency)}`,
      );
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button variant="outline" size={size} onClick={() => { setCounted(amountToInput(expectedCash, currency)); setNote(""); setOpen(true); }}>
        <Lock className="size-4" /> Clôturer la caisse
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Clôture de la caisse</DialogTitle>
            <p className="text-sm text-ink-soft">Comptez les espèces du tiroir et saisissez le montant total compté.</p>
          </DialogHeader>
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="space-y-4">
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm">
                <span className="text-ink-soft">Montant attendu en caisse</span>
                <span className="tabular font-bold text-ink">{formatMoney(expectedCash, currency)}</span>
              </div>
              <Field label={`Montant compté (${currency})`} htmlFor="close-counted" required>
                <Input
                  id="close-counted"
                  value={counted}
                  onChange={(e) => setCounted(e.target.value)}
                  inputMode="decimal"
                  className="tabular text-right"
                  autoFocus
                />
              </Field>
              <div
                className={cn(
                  "flex items-center justify-between rounded-xl px-4 py-3 text-sm",
                  diff === 0 ? "bg-accent-50 text-accent-800" : diff > 0 ? "bg-brand-50 text-brand-800" : "bg-red-50 text-red-700",
                )}
              >
                <span>Écart de caisse</span>
                <span className="tabular font-bold">
                  {diff > 0 ? "+" : ""}
                  {formatMoney(diff, currency)}
                </span>
              </div>
              <Field label="Observation (optionnel)" htmlFor="close-note">
                <Textarea id="close-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. : erreur de rendu de monnaie, dépôt en banque…" />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Loader2 className="size-4 animate-spin" />}
                Valider la clôture
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* --------------------------------- Terminal -------------------------------- */

export type PosProduct = {
  id: string;
  reference: string;
  name: string;
  unit: string;
  salePrice: number;
  taxRateBp: number;
  barcode: string | null;
};

export type SessionStats = {
  cash: number;
  mobile_money: number;
  card: number;
  other: number;
  total: number;
  count: number;
  expectedCash: number;
};

type CartLine = { productId: string; quantity: number };

type LastSale = { reference: string; invoiceId: string; total: number; received: number; change: number; method: string };

const METHODS: Array<{ value: "cash" | "mobile_money" | "card"; label: string; icon: typeof Banknote }> = [
  { value: "cash", label: "Espèces", icon: Banknote },
  { value: "mobile_money", label: "Mobile Money", icon: Smartphone },
  { value: "card", label: "Carte", icon: CreditCard },
];

export function PosTerminal({
  sessionId,
  currency,
  products,
  clients,
  stats,
}: {
  sessionId: string;
  currency: string;
  products: PosProduct[];
  clients: Array<{ id: string; name: string }>;
  stats: SessionStats;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [method, setMethod] = useState<"cash" | "mobile_money" | "card">("cash");
  const [received, setReceived] = useState("");
  const [clientId, setClientId] = useState("none");
  const [pending, startTransition] = useTransition();
  const [lastSale, setLastSale] = useState<LastSale | null>(null);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => `${p.name} ${p.reference} ${p.barcode ?? ""}`.toLowerCase().includes(q));
  }, [products, search]);

  const lines = useMemo(
    () =>
      cart.map((line) => {
        const product = productMap.get(line.productId);
        if (!product) return null;
        const totals = computeLine({ quantity: line.quantity, unitPrice: product.salePrice, taxRateBp: product.taxRateBp, discountPercent: 0 });
        return { ...line, product, ...totals };
      }).filter(Boolean) as Array<CartLine & { product: PosProduct; lineSubtotal: number; lineTax: number; lineTotal: number }>,
    [cart, productMap],
  );

  const subtotal = lines.reduce((s, l) => s + l.lineSubtotal, 0);
  const taxTotal = lines.reduce((s, l) => s + l.lineTax, 0);
  const total = subtotal + taxTotal;
  const receivedMinor = method === "cash" ? parseAmount(received || "0", currency) : total;
  const change = method === "cash" ? Math.max(0, receivedMinor - total) : 0;
  const canCheckout = lines.length > 0 && (method !== "cash" || receivedMinor >= total);

  function addToCart(productId: string) {
    setLastSale(null);
    setCart((prev) => {
      const existing = prev.find((l) => l.productId === productId);
      if (existing) return prev.map((l) => (l.productId === productId ? { ...l, quantity: l.quantity + 1 } : l));
      return [...prev, { productId, quantity: 1 }];
    });
  }

  function setQuantity(productId: string, quantity: number) {
    setCart((prev) =>
      quantity <= 0
        ? prev.filter((l) => l.productId !== productId)
        : prev.map((l) => (l.productId === productId ? { ...l, quantity } : l)),
    );
  }

  function removeLine(productId: string) {
    setCart((prev) => prev.filter((l) => l.productId !== productId));
  }

  function clearCart() {
    setCart([]);
    setReceived("");
    setClientId("none");
  }

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;
    const match = products.find((p) => p.barcode?.toLowerCase() === q) ?? filtered[0];
    if (match) {
      addToCart(match.id);
      setSearch("");
    }
  }

  function checkout() {
    if (!canCheckout) {
      toast.error(method === "cash" ? "Le montant reçu est inférieur au total." : "Le panier est vide.");
      return;
    }
    startTransition(async () => {
      const result = await createPosSaleAction({
        sessionId,
        clientId: clientId === "none" ? null : clientId,
        lines: cart.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        paymentMethod: method,
        amountReceived: method === "cash" ? receivedMinor : total,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setLastSale({
        reference: result.reference ?? "",
        invoiceId: result.id ?? "",
        total: result.total ?? total,
        received: receivedMinor,
        change: result.change ?? 0,
        method,
      });
      clearCart();
      toast.success(`Vente ${result.reference} encaissée`);
      router.refresh();
    });
  }

  function suggestedAmounts(): number[] {
    if (total <= 0) return [];
    const factor = 10 ** currencyDecimals(currency);
    const candidates = new Set<number>();
    for (const step of [500, 1000, 2000, 5000, 10000]) {
      const unit = step * factor;
      const rounded = Math.ceil(total / unit) * unit;
      if (rounded > total) candidates.add(rounded);
    }
    return [...candidates].sort((a, b) => a - b).slice(0, 4);
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      {/* Catalogue */}
      <div className="min-w-0 space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4.5 -translate-y-1/2 text-ink-muted" />
          <Input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Rechercher un article ou scanner un code-barres…"
            className="h-12 rounded-2xl pl-11 pr-10 text-[15px]"
            aria-label="Rechercher un article"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted hover:bg-slate-100"
              aria-label="Effacer la recherche"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {products.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-white p-10 text-center">
            <p className="font-display font-bold text-ink">Aucun article au catalogue</p>
            <p className="mt-1 text-sm text-ink-soft">Ajoutez des produits ou services pour vendre au comptoir.</p>
            <Link href="/app/produits?nouveau=1" className="mt-4 inline-flex text-sm font-semibold text-brand-700 hover:underline">
              Ajouter un article
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-white p-10 text-center text-sm text-ink-soft">
            Aucun article ne correspond à « {search} ».
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {filtered.map((p) => {
              const inCart = cart.find((l) => l.productId === p.id)?.quantity ?? 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addToCart(p.id)}
                  className={cn(
                    "group relative flex flex-col justify-between rounded-2xl border bg-white p-3.5 text-left shadow-card transition-all hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-pop/30 active:scale-[0.98]",
                    inCart > 0 ? "border-brand-300 ring-2 ring-brand-100" : "border-line",
                  )}
                >
                  {inCart > 0 && (
                    <span className="tabular absolute right-2.5 top-2.5 flex size-6 items-center justify-center rounded-full bg-brand-700 text-[11px] font-bold text-white">
                      {inCart}
                    </span>
                  )}
                  <div className="pr-6">
                    <p className="line-clamp-2 text-sm font-semibold leading-snug text-ink">{p.name}</p>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      {p.reference} · {p.unit}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="tabular text-sm font-bold text-brand-800">{formatMoney(p.salePrice, currency)}</span>
                    <span className="flex size-7 items-center justify-center rounded-lg bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-700 group-hover:text-white">
                      <Plus className="size-4" />
                    </span>
                  </div>
                  <span className="sr-only">Ajouter {p.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Panier */}
      <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-line bg-slate-50/60">
            <div className="flex items-center gap-2">
              <ShoppingCart className="size-4.5 text-brand-700" />
              <CardTitle>Panier</CardTitle>
            </div>
            {lines.length > 0 && (
              <button type="button" onClick={clearCart} className="text-xs font-semibold text-ink-muted hover:text-red-600">
                Vider
              </button>
            )}
          </CardHeader>

          {lastSale ? (
            <CardContent className="py-6 text-center">
              <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-accent-50 text-accent-600">
                <CheckCircle2 className="size-7" />
              </span>
              <p className="mt-3 font-display text-lg font-extrabold text-ink">Vente encaissée</p>
              <p className="mt-0.5 text-sm text-ink-soft">{lastSale.reference}</p>
              <dl className="mt-4 space-y-2 rounded-2xl bg-slate-50 p-4 text-left text-sm">
                <div className="flex justify-between">
                  <dt className="text-ink-soft">Total TTC</dt>
                  <dd className="tabular font-bold text-ink">{formatMoney(lastSale.total, currency)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-soft">Reçu ({lastSale.method === "cash" ? "espèces" : lastSale.method === "card" ? "carte" : "mobile money"})</dt>
                  <dd className="tabular font-semibold text-ink">{formatMoney(lastSale.received, currency)}</dd>
                </div>
                {lastSale.method === "cash" && (
                  <div className="flex justify-between border-t border-dashed border-line pt-2">
                    <dt className="font-semibold text-accent-800">Monnaie à rendre</dt>
                    <dd className="tabular font-display text-lg font-extrabold text-accent-700">{formatMoney(lastSale.change, currency)}</dd>
                  </div>
                )}
              </dl>
              <div className="mt-4 flex flex-col gap-2">
                <Link
                  href={`/imprimer/factures/${lastSale.invoiceId}`}
                  target="_blank"
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
                >
                  <Printer className="size-4" /> Imprimer le ticket
                </Link>
                <Button variant="outline" onClick={() => setLastSale(null)}>
                  <Plus className="size-4" /> Nouvelle vente
                </Button>
              </div>
            </CardContent>
          ) : (
            <CardContent className="space-y-4 pt-4">
              {lines.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-line px-4 py-8 text-center">
                  <ShoppingCart className="mx-auto size-6 text-ink-muted" />
                  <p className="mt-2 text-sm font-medium text-ink-soft">Le panier est vide</p>
                  <p className="mt-0.5 text-xs text-ink-muted">Cliquez sur un article pour l&apos;ajouter.</p>
                </div>
              ) : (
                <ul className="max-h-[300px] space-y-3 overflow-y-auto pr-1 scrollbar-thin">
                  {lines.map((line) => (
                    <li key={line.productId} className="flex items-start gap-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{line.product.name}</p>
                        <p className="text-xs text-ink-muted">{formatMoney(line.product.salePrice, currency)} / {line.product.unit}</p>
                        <div className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-line bg-white p-0.5">
                          <button
                            type="button"
                            onClick={() => setQuantity(line.productId, line.quantity - 1)}
                            className="flex size-7 items-center justify-center rounded-md text-ink-soft hover:bg-slate-100"
                            aria-label={`Diminuer ${line.product.name}`}
                          >
                            <Minus className="size-3.5" />
                          </button>
                          <span className="tabular w-8 text-center text-sm font-semibold">{formatQuantity(line.quantity)}</span>
                          <button
                            type="button"
                            onClick={() => setQuantity(line.productId, line.quantity + 1)}
                            className="flex size-7 items-center justify-center rounded-md text-ink-soft hover:bg-slate-100"
                            aria-label={`Augmenter ${line.product.name}`}
                          >
                            <Plus className="size-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="tabular text-sm font-bold text-ink">{formatMoney(line.lineTotal, currency)}</span>
                        <button
                          type="button"
                          onClick={() => removeLine(line.productId)}
                          className="flex size-7 items-center justify-center rounded-lg text-ink-muted hover:bg-red-50 hover:text-red-600"
                          aria-label={`Retirer ${line.product.name}`}
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <div className="space-y-1.5 border-t border-line pt-3 text-sm">
                <div className="flex justify-between text-xs text-ink-muted">
                  <span>Sous-total HT</span>
                  <span className="tabular">{formatMoney(subtotal, currency)}</span>
                </div>
                <div className="flex justify-between text-xs text-ink-muted">
                  <span>TVA</span>
                  <span className="tabular">{formatMoney(taxTotal, currency)}</span>
                </div>
                <div className="flex items-baseline justify-between pt-1">
                  <span className="font-semibold text-ink">Total TTC</span>
                  <span className="tabular font-display text-2xl font-extrabold text-ink">{formatMoney(total, currency)}</span>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-ink-soft">Mode de paiement</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {METHODS.map((m) => {
                    const active = method === m.value;
                    return (
                      <button
                        key={m.value}
                        type="button"
                        onClick={() => setMethod(m.value)}
                        className={cn(
                          "flex flex-col items-center gap-1 rounded-xl border px-2 py-2 text-[11px] font-semibold transition-all",
                          active ? "border-brand-300 bg-brand-50 text-brand-800" : "border-line bg-white text-ink-soft hover:bg-slate-50",
                        )}
                      >
                        <m.icon className="size-4" />
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {method === "cash" && (
                <div className="space-y-2">
                  <label htmlFor="pos-received" className="block text-xs font-medium text-ink-soft">
                    Montant reçu ({currency})
                  </label>
                  <Input
                    id="pos-received"
                    value={received}
                    onChange={(e) => setReceived(e.target.value)}
                    inputMode="decimal"
                    placeholder={total > 0 ? amountToInput(total, currency) : "0"}
                    className="tabular text-right text-base font-semibold"
                  />
                  {total > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {suggestedAmounts().map((amount) => (
                        <button
                          key={amount}
                          type="button"
                          onClick={() => setReceived(amountToInput(amount, currency))}
                          className="tabular rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-ink-soft transition-colors hover:bg-brand-50 hover:text-brand-800"
                        >
                          {formatMoney(amount, currency)}
                        </button>
                      ))}
                    </div>
                  )}
                  {receivedMinor > 0 && receivedMinor >= total && total > 0 && (
                    <div className="flex items-center justify-between rounded-xl bg-accent-50 px-3.5 py-2.5 text-sm text-accent-800">
                      <span className="font-medium">Monnaie à rendre</span>
                      <span className="tabular font-bold">{formatMoney(change, currency)}</span>
                    </div>
                  )}
                  {receivedMinor > 0 && receivedMinor < total && (
                    <p className="text-xs font-medium text-red-600">
                      Il manque {formatMoney(total - receivedMinor, currency)}.
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink-soft">Client (optionnel)</label>
                <Select value={clientId} onValueChange={setClientId}>
                  <SelectTrigger aria-label="Client de la vente">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Client comptoir (passage)</SelectItem>
                    {clients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Button
                type="button"
                variant="accent"
                size="lg"
                className="w-full"
                onClick={checkout}
                disabled={pending || !canCheckout}
              >
                {pending ? <Loader2 className="size-5 animate-spin" /> : <Banknote className="size-5" />}
                Encaisser {total > 0 ? formatMoney(total, currency) : ""}
              </Button>
            </CardContent>
          )}
        </Card>

        <Card className="bg-gradient-to-br from-brand-900 to-brand-950 text-white">
          <div className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">Session en cours</p>
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-white/10 px-3.5 py-3">
                <p className="text-xs text-white/60">Ventes encaissées</p>
                <p className="tabular mt-0.5 font-display text-lg font-extrabold">{stats.count}</p>
              </div>
              <div className="rounded-xl bg-white/10 px-3.5 py-3">
                <p className="text-xs text-white/60">Total encaissé</p>
                <p className="tabular mt-0.5 font-display text-lg font-extrabold">{formatMoney(stats.total, currency)}</p>
              </div>
            </div>
            <dl className="mt-3 space-y-1.5 text-xs text-white/75">
              <div className="flex justify-between">
                <dt>Espèces</dt>
                <dd className="tabular font-semibold text-white">{formatMoney(stats.cash, currency)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Mobile Money</dt>
                <dd className="tabular font-semibold text-white">{formatMoney(stats.mobile_money, currency)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Carte</dt>
                <dd className="tabular font-semibold text-white">{formatMoney(stats.card, currency)}</dd>
              </div>
              {stats.other > 0 && (
                <div className="flex justify-between">
                  <dt>Autres</dt>
                  <dd className="tabular font-semibold text-white">{formatMoney(stats.other, currency)}</dd>
                </div>
              )}
              <div className="mt-2 flex justify-between border-t border-white/15 pt-2 text-sm">
                <dt className="font-semibold text-white">Attendu en caisse</dt>
                <dd className="tabular font-bold text-gold-300">{formatMoney(stats.expectedCash, currency)}</dd>
              </div>
            </dl>
          </div>
        </Card>
      </div>
    </div>
  );
}
