"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormGrid, Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { COUNTRIES, CURRENCIES } from "@/lib/constants";
import { signUpAction, type AuthFormState } from "../actions";

const CURRENCY_OPTIONS = Object.values(CURRENCIES);

export function SignupForm() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(signUpAction, null);
  const [country, setCountry] = useState("SN");
  const [currency, setCurrency] = useState("XOF");

  function handleCountryChange(code: string) {
    setCountry(code);
    const info = COUNTRIES.find((c) => c.code === code);
    if (info) setCurrency(info.currency);
  }

  return (
    <div className="animate-slide-up">
      <h1 className="font-display text-[28px] font-extrabold tracking-tight text-ink">Créez votre espace</h1>
      <p className="mt-1.5 text-sm text-ink-soft">Gratuit, sans engagement. Votre première facture en moins d&apos;une minute.</p>

      <form action={formAction} className="mt-7 space-y-4">
        {state?.error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-100 bg-red-50 px-3.5 py-3 text-sm text-red-700">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{state.error}</span>
          </div>
        )}
        <input type="hidden" name="country" value={country} />
        <input type="hidden" name="currency" value={currency} />

        <Field label="Nom complet" htmlFor="name" required>
          <Input id="name" name="name" autoComplete="name" placeholder="Aïssatou Diallo" required defaultValue={state?.values?.name ?? ""} />
        </Field>

        <FormGrid>
          <Field label="Entreprise" htmlFor="company" required className="sm:col-span-2">
            <Input id="company" name="company" autoComplete="organization" placeholder="Diallo Commerce SARL" required defaultValue={state?.values?.company ?? ""} />
          </Field>
        </FormGrid>

        <FormGrid>
          <Field label="Pays" htmlFor="country-select" required>
            <Select value={country} onValueChange={handleCountryChange}>
              <SelectTrigger id="country-select" aria-label="Pays">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COUNTRIES.map((c) => (
                  <SelectItem key={c.code} value={c.code}>
                    <span className="mr-1.5">{c.flag}</span>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Devise de base" htmlFor="currency-select" required>
            <Select value={currency} onValueChange={setCurrency}>
              <SelectTrigger id="currency-select" aria-label="Devise de base">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCY_OPTIONS.map((c) => (
                  <SelectItem key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </FormGrid>

        <Field label="Adresse e-mail" htmlFor="email" required>
          <Input id="email" name="email" type="email" autoComplete="email" placeholder="vous@entreprise.com" required defaultValue={state?.values?.email ?? ""} />
        </Field>

        <Field label="Mot de passe" htmlFor="password" hint="8 caractères minimum." required>
          <Input id="password" name="password" type="password" autoComplete="new-password" placeholder="••••••••" required minLength={8} />
        </Field>

        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          {pending ? "Création de votre espace…" : "Créer mon espace gratuit"}
          {!pending && <ArrowRight className="size-4" />}
        </Button>

        <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-1 text-xs text-ink-soft">
          {["Sans carte bancaire", "Données isolées par entreprise", "Annulable à tout moment"].map((item) => (
            <li key={item} className="inline-flex items-center gap-1">
              <Check className="size-3.5 text-accent-600" /> {item}
            </li>
          ))}
        </ul>
      </form>

      <p className="mt-7 text-center text-sm text-ink-soft">
        Déjà un compte ?{" "}
        <Link href="/connexion" className="font-semibold text-brand-700 hover:underline">
          Se connecter
        </Link>
      </p>
    </div>
  );
}
