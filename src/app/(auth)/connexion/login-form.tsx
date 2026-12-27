"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { demoLoginAction, signInAction, type AuthFormState } from "../actions";

export function LoginForm() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(signInAction, null);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="animate-slide-up">
      <h1 className="font-display text-[28px] font-extrabold tracking-tight text-ink">Bon retour 👋</h1>
      <p className="mt-1.5 text-sm text-ink-soft">Connectez-vous pour retrouver votre activité.</p>

      <form action={formAction} className="mt-7 space-y-4">
        {state?.error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-100 bg-red-50 px-3.5 py-3 text-sm text-red-700">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{state.error}</span>
          </div>
        )}

        <Field label="Adresse e-mail" htmlFor="email" required>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="vous@entreprise.com"
            required
            defaultValue={state?.values?.email ?? ""}
          />
        </Field>

        <Field label="Mot de passe" htmlFor="password" required>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="••••••••"
              required
              className="pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-slate-100 hover:text-ink"
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>

        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          {pending ? "Connexion…" : "Se connecter"}
          {!pending && <ArrowRight className="size-4" />}
        </Button>
      </form>

      <div className="my-6 flex items-center gap-3 text-xs text-ink-muted">
        <span className="h-px flex-1 bg-line" />
        ou
        <span className="h-px flex-1 bg-line" />
      </div>

      <form action={demoLoginAction}>
        <Button type="submit" variant="outline" size="lg" className="w-full">
          <Sparkles className="size-4 text-gold-500" />
          Découvrir avec la démo
        </Button>
      </form>
      <p className="mt-2 text-center text-xs text-ink-muted">Un espace de démonstration rempli de données d&apos;exemple.</p>

      <p className="mt-8 text-center text-sm text-ink-soft">
        Pas encore de compte ?{" "}
        <Link href="/inscription" className="font-semibold text-brand-700 hover:underline">
          Créer un espace gratuit
        </Link>
      </p>
    </div>
  );
}
