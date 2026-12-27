"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Save, Trash2, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import {
  addMemberAction,
  deleteTaxRateAction,
  removeMemberAction,
  saveTaxRateAction,
  updateNumberingAction,
  updateOrganizationAction,
} from "@/app/app/parametres/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FormGrid, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, Badge } from "@/components/ui/misc";
import { COUNTRIES, ROLE_LABELS } from "@/lib/constants";
import { formatDate } from "@/lib/utils";

/* ------------------------------ Entreprise -------------------------------- */

export type OrganizationFormValues = {
  name: string;
  legalForm: string;
  taxId: string;
  tradeRegister: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  countryCode: string;
  baseCurrency: string;
};

export function OrganizationForm({ org, canManage }: { org: OrganizationFormValues; canManage: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [countryCode, setCountryCode] = useState(org.countryCode);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await updateOrganizationAction({
        name: String(fd.get("name") ?? ""),
        legalForm: String(fd.get("legalForm") ?? ""),
        taxId: String(fd.get("taxId") ?? ""),
        tradeRegister: String(fd.get("tradeRegister") ?? ""),
        email: String(fd.get("email") ?? ""),
        phone: String(fd.get("phone") ?? ""),
        address: String(fd.get("address") ?? ""),
        city: String(fd.get("city") ?? ""),
        countryCode,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Informations de l'entreprise enregistrées");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <FormGrid className="lg:grid-cols-3">
        <Field label="Nom de l'entreprise" htmlFor="org-name" required>
          <Input id="org-name" name="name" required defaultValue={org.name} disabled={!canManage} />
        </Field>
        <Field label="Forme juridique" htmlFor="org-form">
          <Input id="org-form" name="legalForm" defaultValue={org.legalForm} placeholder="SARL, SA, EI, GIE…" disabled={!canManage} />
        </Field>
        <Field label="Pays" htmlFor="org-country">
          <Select value={countryCode} onValueChange={setCountryCode} disabled={!canManage}>
            <SelectTrigger id="org-country">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COUNTRIES.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.flag} {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="NIF / IFU" htmlFor="org-taxid">
          <Input id="org-taxid" name="taxId" defaultValue={org.taxId} placeholder="NINEA 0012345678" disabled={!canManage} />
        </Field>
        <Field label="RCCM / RC" htmlFor="org-rc">
          <Input id="org-rc" name="tradeRegister" defaultValue={org.tradeRegister} placeholder="SN-DKR-2024-B-1234" disabled={!canManage} />
        </Field>
        <Field label="Adresse e-mail" htmlFor="org-email">
          <Input id="org-email" name="email" type="email" defaultValue={org.email} placeholder="contact@entreprise.com" disabled={!canManage} />
        </Field>
        <Field label="Téléphone" htmlFor="org-phone">
          <Input id="org-phone" name="phone" defaultValue={org.phone} placeholder="+221 33 800 00 00" disabled={!canManage} />
        </Field>
        <Field label="Ville" htmlFor="org-city">
          <Input id="org-city" name="city" defaultValue={org.city} placeholder="Dakar" disabled={!canManage} />
        </Field>
        <Field label="Adresse" htmlFor="org-address">
          <Input id="org-address" name="address" defaultValue={org.address} placeholder="42, avenue Léopold Sédar Senghor" disabled={!canManage} />
        </Field>
      </FormGrid>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-xs text-ink-muted">
          Devise de base : <span className="font-semibold text-ink-soft">{org.baseCurrency}</span> — elle s&apos;applique aux nouveaux documents et à la comptabilité.
        </p>
        {canManage ? (
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            Enregistrer
          </Button>
        ) : (
          <Badge tone="neutral">Lecture seule — rôle insuffisant</Badge>
        )}
      </div>
    </form>
  );
}

/* --------------------------------- TVA ------------------------------------ */

export type TaxRateRow = { id: string; name: string; rateBp: number; isDefault: boolean };

function TaxRateDialog({ rate, trigger }: { rate?: TaxRateRow; trigger: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [isDefault, setIsDefault] = useState(rate?.isDefault ?? false);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) setIsDefault(rate?.isDefault ?? false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const ratePercent = Number.parseFloat(String(fd.get("ratePercent") ?? "0").replace(",", "."));
    startTransition(async () => {
      const result = await saveTaxRateAction({
        id: rate?.id,
        name: String(fd.get("name") ?? ""),
        ratePercent: Number.isFinite(ratePercent) ? ratePercent : 0,
        isDefault,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(rate ? "Taux de TVA mis à jour" : "Taux de TVA ajouté");
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{rate ? "Modifier le taux de TVA" : "Nouveau taux de TVA"}</DialogTitle>
          <p className="text-sm text-ink-soft">Le taux par défaut est proposé par défaut sur les nouveaux articles et documents.</p>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <Field label="Libellé" htmlFor="tax-name" required>
              <Input id="tax-name" name="name" required defaultValue={rate?.name ?? ""} placeholder="TVA 18 %" />
            </Field>
            <Field label="Taux (%)" htmlFor="tax-rate" required>
              <Input
                id="tax-rate"
                name="ratePercent"
                inputMode="decimal"
                required
                defaultValue={rate ? String(rate.rateBp / 100) : ""}
                placeholder="18"
                className="tabular text-right"
              />
            </Field>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-slate-50/60 px-3.5 py-3">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="size-4 accent-brand-700"
              />
              <span className="text-sm text-ink-soft">Utiliser comme taux par défaut</span>
            </label>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" />}
              {rate ? "Enregistrer" : "Ajouter le taux"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TaxRatesManager({ rates, canManage }: { rates: TaxRateRow[]; canManage: boolean }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function setDefault(rate: TaxRateRow) {
    setPendingId(rate.id);
    startTransition(async () => {
      const result = await saveTaxRateAction({ id: rate.id, name: rate.name, ratePercent: rate.rateBp / 100, isDefault: true });
      setPendingId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`« ${rate.name} » est désormais le taux par défaut`);
      router.refresh();
    });
  }

  function remove(rate: TaxRateRow) {
    if (!window.confirm(`Supprimer le taux « ${rate.name} » ? Les documents existants ne seront pas modifiés.`)) return;
    setPendingId(rate.id);
    startTransition(async () => {
      const result = await deleteTaxRateAction(rate.id);
      setPendingId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Taux supprimé");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-line rounded-2xl border border-line">
        {rates.map((rate) => (
          <li key={rate.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="tabular flex h-9 min-w-16 items-center justify-center rounded-xl bg-brand-50 px-2.5 text-sm font-bold text-brand-800">
                {new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(rate.rateBp / 100)} %
              </span>
              <div>
                <p className="text-sm font-semibold text-ink">{rate.name}</p>
                {rate.isDefault && <Badge tone="brand" className="mt-0.5">Par défaut</Badge>}
              </div>
            </div>
            {canManage && (
              <div className="flex items-center gap-1.5">
                {!rate.isDefault && (
                  <Button variant="ghost" size="sm" onClick={() => setDefault(rate)} disabled={pendingId === rate.id}>
                    {pendingId === rate.id ? <Loader2 className="size-3.5 animate-spin" /> : null}
                    Par défaut
                  </Button>
                )}
                <TaxRateDialog
                  rate={rate}
                  trigger={
                    <Button variant="outline" size="sm">
                      <Pencil className="size-3.5" /> Modifier
                    </Button>
                  }
                />
                {!rate.isDefault && (
                  <Button variant="ghost" size="icon-sm" onClick={() => remove(rate)} disabled={pendingId === rate.id} aria-label={`Supprimer ${rate.name}`}>
                    <Trash2 className="size-3.5 text-red-500" />
                  </Button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {canManage && (
        <TaxRateDialog
          trigger={
            <Button variant="outline">
              <Plus className="size-4" /> Ajouter un taux
            </Button>
          }
        />
      )}
    </div>
  );
}

/* ------------------------------ Numérotation ------------------------------- */

export type NumberingRow = {
  docType: string;
  label: string;
  prefix: string;
  separator: string;
  padding: number;
  resetPolicy: string;
  includeYear: boolean;
  includeMonth: boolean;
  preview: string;
};

function NumberingDialog({ row, trigger }: { row: NumberingRow; trigger: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [separator, setSeparator] = useState(row.separator);
  const [resetPolicy, setResetPolicy] = useState(row.resetPolicy === "never" ? "never" : "yearly");
  const [includeYear, setIncludeYear] = useState(row.includeYear);
  const [includeMonth, setIncludeMonth] = useState(row.includeMonth);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setSeparator(row.separator);
      setResetPolicy(row.resetPolicy === "never" ? "never" : "yearly");
      setIncludeYear(row.includeYear);
      setIncludeMonth(row.includeMonth);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await updateNumberingAction({
        docType: row.docType,
        prefix: String(fd.get("prefix") ?? ""),
        separator,
        padding: Number(fd.get("padding") ?? 4) || 4,
        resetPolicy: resetPolicy === "never" ? "never" : "yearly",
        includeYear,
        includeMonth,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Numérotation « ${row.label} » enregistrée`);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Numérotation · {row.label}</DialogTitle>
          <p className="text-sm text-ink-soft">Les numéros déjà attribués ne sont jamais modifiés. La nouvelle règle s&apos;applique aux prochaines références.</p>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-4">
            <FormGrid>
              <Field label="Préfixe" htmlFor="num-prefix" required hint="Lettres et chiffres, 8 max.">
                <Input id="num-prefix" name="prefix" required maxLength={8} defaultValue={row.prefix} className="uppercase" />
              </Field>
              <Field label="Séparateur" htmlFor="num-sep">
                <Select value={separator} onValueChange={setSeparator}>
                  <SelectTrigger id="num-sep">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["-", "/", "_", "."].map((s) => (
                      <SelectItem key={s} value={s}>
                        {s === "-" ? "Tiret  —  EX-2026-0001" : s === "/" ? "Slash  —  EX/2026/0001" : s === "_" ? "Underscore  —  EX_2026_0001" : "Point  —  EX.2026.0001"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Nombre de chiffres" htmlFor="num-padding" required hint="2 à 8 chiffres.">
                <Input id="num-padding" name="padding" type="number" min={2} max={8} required defaultValue={row.padding} />
              </Field>
              <Field label="Remise à zéro" htmlFor="num-reset">
                <Select value={resetPolicy} onValueChange={setResetPolicy}>
                  <SelectTrigger id="num-reset">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="yearly">Chaque année</SelectItem>
                    <SelectItem value="never">Jamais</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </FormGrid>
            <div className="space-y-2 rounded-xl border border-line bg-slate-50/60 p-3.5">
              <label className="flex cursor-pointer items-center gap-3 text-sm text-ink-soft">
                <input type="checkbox" checked={includeYear} onChange={(e) => setIncludeYear(e.target.checked)} className="size-4 accent-brand-700" />
                Inclure l&apos;année (2026)
              </label>
              <label className="flex cursor-pointer items-center gap-3 text-sm text-ink-soft">
                <input type="checkbox" checked={includeMonth} onChange={(e) => setIncludeMonth(e.target.checked)} className="size-4 accent-brand-700" />
                Inclure le mois (01 à 12)
              </label>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" />}
              Enregistrer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function NumberingManager({ rows, canManage }: { rows: NumberingRow[]; canManage: boolean }) {
  return (
    <ul className="divide-y divide-line rounded-2xl border border-line">
      {rows.map((row) => (
        <li key={row.docType} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">{row.label}</p>
            <p className="mt-0.5 text-xs text-ink-muted">
              Préfixe <span className="font-mono text-ink-soft">{row.prefix}</span> · {row.padding} chiffres ·{" "}
              {row.resetPolicy === "yearly" ? "remise à zéro annuelle" : "séquence continue"}
              {row.includeMonth ? " · mois inclus" : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-ink-soft" title="Prochaine référence">
              {row.preview}
            </span>
            {canManage && (
              <NumberingDialog
                row={row}
                trigger={
                  <Button variant="outline" size="sm">
                    <Pencil className="size-3.5" /> Modifier
                  </Button>
                }
              />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/* --------------------------------- Équipe ---------------------------------- */

export type MemberRow = {
  membershipId: string;
  role: string;
  name: string;
  email: string;
  since: string;
  isSelf: boolean;
};

const INVITABLE_ROLES = ["admin", "member", "accountant", "cashier", "supervisor", "stockkeeper"];

export function MembersManager({ members, canManage }: { members: MemberRow[]; canManage: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [role, setRole] = useState("member");
  const [removingId, setRemovingId] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await addMemberAction({
        name: String(fd.get("name") ?? ""),
        email: String(fd.get("email") ?? ""),
        role,
        password: String(fd.get("password") ?? ""),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Membre ajouté à l'équipe");
      setOpen(false);
      router.refresh();
    });
  }

  function remove(member: MemberRow) {
    if (!window.confirm(`Retirer ${member.name} de l'équipe ?`)) return;
    setRemovingId(member.membershipId);
    startTransition(async () => {
      const result = await removeMemberAction(member.membershipId);
      setRemovingId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${member.name} a été retiré(e) de l'équipe`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-line rounded-2xl border border-line">
        {members.map((member) => (
          <li key={member.membershipId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={member.name} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">
                  {member.name}
                  {member.isSelf && <span className="ml-1.5 text-xs font-normal text-ink-muted">(vous)</span>}
                </p>
                <p className="truncate text-xs text-ink-muted">
                  {member.email} · depuis {formatDate(member.since)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={member.role === "owner" ? "brand" : "neutral"}>{ROLE_LABELS[member.role] ?? member.role}</Badge>
              {canManage && member.role !== "owner" && !member.isSelf && (
                <Button variant="ghost" size="icon-sm" onClick={() => remove(member)} disabled={removingId === member.membershipId} aria-label={`Retirer ${member.name}`}>
                  {removingId === member.membershipId ? <Loader2 className="size-3.5 animate-spin" /> : <X className="size-4 text-red-500" />}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {canManage && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="outline">
              <UserPlus className="size-4" /> Ajouter un membre
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Ajouter un membre à l&apos;équipe</DialogTitle>
              <p className="text-sm text-ink-soft">Créez son accès (ou rattachez un compte existant) et communiquez-lui son mot de passe temporaire.</p>
            </DialogHeader>
            <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
              <DialogBody className="space-y-4">
                <Field label="Nom complet" htmlFor="member-name" required>
                  <Input id="member-name" name="name" required placeholder="Mamadou Diallo" />
                </Field>
                <Field label="Adresse e-mail" htmlFor="member-email" required>
                  <Input id="member-email" name="email" type="email" required placeholder="mamadou@entreprise.com" />
                </Field>
                <Field label="Rôle" htmlFor="member-role">
                  <Select value={role} onValueChange={setRole}>
                    <SelectTrigger id="member-role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {INVITABLE_ROLES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {ROLE_LABELS[r] ?? r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Mot de passe temporaire" htmlFor="member-password" required hint="8 caractères minimum.">
                  <Input id="member-password" name="password" type="text" required minLength={8} placeholder="Ex. : Guinsass2026!" />
                </Field>
              </DialogBody>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={pending}>
                  {pending && <Loader2 className="size-4 animate-spin" />}
                  Ajouter le membre
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
