import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  BarChart3,
  BookOpenCheck,
  Boxes,
  CheckCircle2,
  Clock,
  FileText,
  Globe2,
  Landmark,
  ReceiptText,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Users,
  Wallet,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { DemoButton } from "@/components/demo-button";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const MODULES = [
  {
    icon: FileText,
    title: "Devis & factures",
    text: "Créez, envoyez et convertissez vos devis en factures en un clic. Numérotation automatique sans trou, TVA, remises et mentions OHADA.",
    tone: "bg-brand-50 text-brand-700",
  },
  {
    icon: Users,
    title: "Clients & encours",
    text: "Fiches clients complètes, plafonds de crédit, relevé de compte, balance âgée et relances des impayés.",
    tone: "bg-gold-50 text-gold-600",
  },
  {
    icon: Boxes,
    title: "Stock multi-dépôts",
    text: "Entrées, sorties, inventaires et valorisation au coût moyen pondéré. Alertes de seuil et de rupture en temps réel.",
    tone: "bg-accent-50 text-accent-700",
  },
  {
    icon: Store,
    title: "Caisse & ventes comptoir",
    text: "Un terminal de vente pensé pour le terrain : catalogue tactile, code-barres, rendu de monnaie et clôture de caisse.",
    tone: "bg-brand-50 text-brand-700",
  },
  {
    icon: Landmark,
    title: "Trésorerie & règlements",
    text: "Comptes bancaires, caisses et Mobile Money réunis. Chaque encaissement met à jour votre solde automatiquement.",
    tone: "bg-accent-50 text-accent-700",
  },
  {
    icon: BookOpenCheck,
    title: "Comptabilité SYSCOHADA",
    text: "Plan comptable OHADA, journaux, grand livre, balance, TVA, immobilisations et états financiers — sans double saisie.",
    tone: "bg-gold-50 text-gold-600",
  },
];

const STEPS = [
  { n: "1", title: "Créez votre espace", text: "Pays, devise, logo et informations légales : votre entreprise est prête en moins de 2 minutes." },
  { n: "2", title: "Facturez et encaissez", text: "Devis, factures, tickets de caisse : chaque document est numéroté automatiquement et suivi jusqu'au règlement." },
  { n: "3", title: "Pilotez sereinement", text: "Tableau de bord, stock, trésorerie et comptes clients se mettent à jour tout seuls, en temps réel." },
];

const PLANS = [
  {
    name: "Starter",
    price: "Gratuit",
    period: "pour toujours",
    text: "Pour démarrer et tester Guinsass sans risque.",
    features: ["1 utilisateur", "Devis et factures illimités", "50 clients", "Stock et caisse de base", "Support par e-mail"],
    cta: "Commencer gratuitement",
    highlight: false,
  },
  {
    name: "Pro",
    price: "15 000 FCFA",
    period: "/ mois",
    text: "Pour les freelances et TPE qui veulent aller vite.",
    features: [
      "3 utilisateurs inclus",
      "Clients et articles illimités",
      "Stock multi-dépôts et inventaires",
      "Caisse / POS complète",
      "Trésorerie multi-comptes",
      "Relances et balance âgée",
    ],
    cta: "Essayer Pro",
    highlight: true,
  },
  {
    name: "Business",
    price: "35 000 FCFA",
    period: "/ mois",
    text: "Pour les PME en croissance et les équipes.",
    features: [
      "Utilisateurs illimités et rôles",
      "Comptabilité SYSCOHADA complète",
      "Immobilisations, budgets, TVA",
      "Multi-devises et multi-dépôts",
      "Export comptable",
      "Support prioritaire",
    ],
    cta: "Essayer Business",
    highlight: false,
  },
];

const TRUST = [
  { icon: Globe2, label: "Multi-devises", detail: "FCFA, GNF, EUR, USD…" },
  { icon: ShieldCheck, label: "Conforme OHADA", detail: "Facturation & SYSCOHADA" },
  { icon: Smartphone, label: "Mobile-first", detail: "Utilisable partout" },
  { icon: Clock, label: "3 clics max", detail: "Pour chaque action clé" },
];

export default function HomePage() {
  // La démo partagée peut être désactivée en production (DISABLE_DEMO_LOGIN=true).
  const demoEnabled = process.env.DISABLE_DEMO_LOGIN !== "true";
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      {/* Navigation */}
      <header className="sticky top-0 z-30 border-b border-line/70 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
          <Link href="/" aria-label="Guinsass — accueil">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-ink-soft md:flex">
            <a href="#modules" className="transition-colors hover:text-ink">Modules</a>
            <a href="#fonctionnement" className="transition-colors hover:text-ink">Fonctionnement</a>
            <a href="#tarifs" className="transition-colors hover:text-ink">Tarifs</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/connexion" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "hidden sm:inline-flex")}>
              Connexion
            </Link>
            <Link href="/inscription" className={cn(buttonVariants({ size: "sm" }), "h-9 px-4")}>
              Essayer gratuitement
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-brand-950 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(110%_90%_at_0%_0%,#4d47e8_0%,transparent_55%),radial-gradient(80%_70%_at_100%_100%,#0b7a5c_0%,transparent_60%)]" />
        <div className="grid-pattern absolute inset-0 opacity-60" />
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-5 py-16 sm:py-24 lg:grid-cols-[1.05fr_0.95fr] lg:py-28">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-white/85 backdrop-blur">
              <Sparkles className="size-3.5 text-gold-300" /> Pensé pour les freelances, TPE et PME de la zone OHADA
            </p>
            <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-balance sm:text-5xl lg:text-[56px]">
              Facturez, encaissez et pilotez votre entreprise,{" "}
              <span className="text-gold-300">sans vous compliquer la vie.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/75 sm:text-lg">
              Guinsass réunit devis, factures, stock multi-dépôts, caisse, comptes clients et comptabilité SYSCOHADA dans une interface simple, rapide et agréable — sur ordinateur comme sur téléphone.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/inscription" className={cn(buttonVariants({ size: "lg" }), "bg-white text-brand-900 shadow-lg shadow-black/20 hover:bg-brand-50")}>
                Créer mon compte gratuitement <ArrowRight className="size-4.5" />
              </Link>
              {demoEnabled && (
                <DemoButton
                  variant="outline"
                  size="lg"
                  className="border-white/25 bg-white/10 text-white hover:border-white/40 hover:bg-white/15"
                  label="Découvrir la démo"
                />
              )}
            </div>
            <p className="mt-4 text-xs text-white/55">
              Sans carte bancaire {demoEnabled ? "· Données de démonstration incluses " : ""}· Prêt en 2 minutes
            </p>
          </div>

          {/* Aperçu produit */}
          <div className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="absolute -inset-4 rounded-[2rem] bg-white/5 blur-2xl" aria-hidden="true" />
            <div className="relative rounded-[1.75rem] border border-white/15 bg-white/10 p-3 shadow-pop backdrop-blur">
              <div className="rounded-2xl bg-canvas p-4 text-ink sm:p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Tableau de bord</p>
                    <p className="font-display text-lg font-extrabold">Sahel Distribution</p>
                  </div>
                  <span className="rounded-full bg-accent-100 px-2.5 py-1 text-[11px] font-semibold text-accent-800">XOF</span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white p-3.5 shadow-card">
                    <p className="text-[11px] font-medium text-ink-muted">Chiffre d&apos;affaires</p>
                    <p className="tabular mt-1 font-display text-lg font-extrabold text-ink">4 825 000 F</p>
                    <p className="mt-0.5 text-[11px] font-semibold text-accent-700">+12 % ce mois</p>
                  </div>
                  <div className="rounded-xl bg-white p-3.5 shadow-card">
                    <p className="text-[11px] font-medium text-ink-muted">Reste à encaisser</p>
                    <p className="tabular mt-1 font-display text-lg font-extrabold text-ink">1 395 500 F</p>
                    <p className="mt-0.5 text-[11px] font-semibold text-gold-600">3 factures en attente</p>
                  </div>
                </div>
                <div className="mt-3 rounded-xl bg-white p-4 shadow-card">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-ink">Encaissements des 6 derniers mois</p>
                    <BarChart3 className="size-4 text-brand-600" />
                  </div>
                  <div className="mt-3 flex h-24 items-end gap-2">
                    {[38, 52, 44, 68, 57, 92].map((h, i) => (
                      <div key={i} className="flex-1 rounded-t-md bg-gradient-to-t from-brand-700 to-brand-400" style={{ height: `${h}%` }} />
                    ))}
                  </div>
                </div>
                <div className="mt-3 space-y-2">
                  {[
                    { ref: "FAC-2026-0042", client: "Pharmacie du Plateau", amount: "1 250 000 F", tone: "bg-accent-50 text-accent-700", status: "Payée" },
                    { ref: "FAC-2026-0041", client: "École Les Palmiers", amount: "845 000 F", tone: "bg-gold-50 text-gold-600", status: "Partielle" },
                  ].map((row) => (
                    <div key={row.ref} className="flex items-center justify-between gap-3 rounded-xl bg-white px-3.5 py-2.5 shadow-card">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink">{row.ref}</p>
                        <p className="truncate text-[11px] text-ink-muted">{row.client}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="tabular text-xs font-bold text-ink">{row.amount}</span>
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", row.tone)}>{row.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bandeau confiance */}
        <div className="relative border-t border-white/10 bg-black/10">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-5 py-6 sm:grid-cols-4">
            {TRUST.map((t) => (
              <div key={t.label} className="flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-gold-300">
                  <t.icon className="size-4.5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">{t.label}</p>
                  <p className="text-xs text-white/55">{t.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Modules */}
      <section id="modules" className="mx-auto w-full max-w-6xl scroll-mt-20 px-5 py-16 sm:py-24">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Tout en un seul outil</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Les modules essentiels pour gérer votre activité
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
            Fini les tableurs éparpillés et les ressaisies. Chaque module partage les mêmes clients, articles et comptes : une saisie suffit, tout le reste se met à jour.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((m) => (
            <div key={m.title} className="group rounded-2xl border border-line bg-white p-6 shadow-card transition-all hover:-translate-y-0.5 hover:border-brand-200">
              <span className={cn("flex size-11 items-center justify-center rounded-xl", m.tone)}>
                <m.icon className="size-5" />
              </span>
              <h3 className="mt-4 font-display text-lg font-bold text-ink">{m.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{m.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl bg-slate-50 px-5 py-4 text-sm text-ink-soft">
          <span className="font-semibold text-ink">Et aussi :</span>
          {["Fournisseurs & dépenses", "TVA", "Immobilisations", "Budgets", "Multi-utilisateurs & rôles", "Journal d'activité"].map((item) => (
            <span key={item} className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="size-4 text-accent-600" /> {item}
            </span>
          ))}
        </div>
      </section>

      {/* Fonctionnement */}
      <section id="fonctionnement" className="scroll-mt-20 bg-canvas py-16 sm:py-24">
        <div className="mx-auto w-full max-w-6xl px-5">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Simple par conception</p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Trois étapes, et votre gestion tourne
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
              Chaque écran est pensé pour aller à l&apos;essentiel : au maximum 3 clics pour accomplir les actions du quotidien.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n} className="relative rounded-2xl border border-line bg-white p-6 shadow-card">
                <span className="tabular flex size-11 items-center justify-center rounded-2xl bg-brand-900 font-display text-lg font-extrabold text-gold-300">
                  {s.n}
                </span>
                <h3 className="mt-4 font-display text-lg font-bold text-ink">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{s.text}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              { icon: ReceiptText, value: "3 clics", label: "pour émettre une facture" },
              { icon: Banknote, value: "1 clic", label: "pour convertir un devis en facture" },
              { icon: Wallet, value: "Temps réel", label: "stock et trésorerie toujours à jour" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-4 rounded-2xl bg-white px-5 py-4 ring-1 ring-line">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <item.icon className="size-5" />
                </span>
                <div>
                  <p className="tabular font-display text-xl font-extrabold text-ink">{item.value}</p>
                  <p className="text-xs text-ink-soft">{item.label}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tarifs */}
      <section id="tarifs" className="mx-auto w-full max-w-6xl scroll-mt-20 px-5 py-16 sm:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Tarifs transparents</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Un abonnement simple, sans engagement
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
            Commencez gratuitement, passez au plan supérieur quand votre activité grandit. Facturation mensuelle ou annuelle, résiliable à tout moment.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 items-stretch gap-5 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={cn(
                "relative flex flex-col rounded-3xl border p-6 sm:p-7",
                plan.highlight
                  ? "border-brand-900 bg-brand-950 text-white shadow-pop"
                  : "border-line bg-white text-ink shadow-card",
              )}
            >
              {plan.highlight && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gold-400 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-950">
                  Le plus choisi
                </span>
              )}
              <p className={cn("font-display text-lg font-bold", plan.highlight ? "text-gold-300" : "text-brand-700")}>{plan.name}</p>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="tabular font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{plan.price}</span>
                <span className={cn("text-sm", plan.highlight ? "text-white/60" : "text-ink-muted")}>{plan.period}</span>
              </div>
              <p className={cn("mt-2 text-sm", plan.highlight ? "text-white/70" : "text-ink-soft")}>{plan.text}</p>
              <ul className="mt-6 flex-1 space-y-3">
                {plan.features.map((f) => (
                  <li key={f} className={cn("flex items-start gap-2.5 text-sm", plan.highlight ? "text-white/85" : "text-ink-soft")}>
                    <CheckCircle2 className={cn("mt-0.5 size-4 shrink-0", plan.highlight ? "text-gold-300" : "text-accent-600")} />
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                href="/inscription"
                className={cn(
                  buttonVariants({ variant: plan.highlight ? "default" : "outline", size: "lg" }),
                  "mt-7 w-full",
                  plan.highlight && "bg-white text-brand-900 hover:bg-brand-50",
                )}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
        <p className="mt-5 text-center text-xs text-ink-muted">
          Montants indicatifs en FCFA, convertis automatiquement dans votre devise locale (GNF, EUR, USD…). Paiement sécurisé par Stripe.
        </p>
      </section>

      {/* CTA final */}
      <section className="mx-auto w-full max-w-6xl px-5 pb-16 sm:pb-24">
        <div className="relative overflow-hidden rounded-3xl bg-brand-950 px-6 py-12 text-center text-white sm:px-12 sm:py-16">
          <div className="absolute inset-0 bg-[radial-gradient(90%_80%_at_10%_0%,#4d47e8_0%,transparent_55%),radial-gradient(70%_70%_at_100%_100%,#0b7a5c_0%,transparent_60%)]" />
          <div className="relative mx-auto max-w-2xl">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
              Prêt à simplifier votre gestion ?
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-white/70">
              {demoEnabled
                ? "Explorez la démo complète avec des données réalistes, ou créez votre espace en moins de deux minutes."
                : "Créez votre espace en moins de deux minutes et commencez à facturer dès aujourd'hui."}
            </p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/inscription" className={cn(buttonVariants({ size: "lg" }), "bg-white text-brand-900 hover:bg-brand-50")}>
                Créer mon compte <ArrowRight className="size-4.5" />
              </Link>
              {demoEnabled && (
                <DemoButton
                  variant="outline"
                  size="lg"
                  className="border-white/25 bg-white/10 text-white hover:border-white/40 hover:bg-white/15"
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 sm:flex-row">
          <div className="flex flex-col items-center gap-2 sm:items-start">
            <Logo />
            <p className="text-xs text-ink-muted">La gestion simplifiée pour les freelances, TPE et PME de la zone OHADA.</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-ink-soft">
            <a href="#modules" className="hover:text-ink">Modules</a>
            <a href="#tarifs" className="hover:text-ink">Tarifs</a>
            <Link href="/connexion" className="hover:text-ink">Connexion</Link>
            <Link href="/inscription" className="font-semibold text-brand-700 hover:underline">Essayer gratuitement</Link>
          </div>
        </div>
        <div className="border-t border-line py-5 text-center text-xs text-ink-muted">
          © {new Date().getFullYear()} Guinsass — Tous droits réservés.
        </div>
      </footer>
    </div>
  );
}
