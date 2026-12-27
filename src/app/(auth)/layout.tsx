import Link from "next/link";
import { BarChart3, Boxes, CheckCircle2, ShieldCheck, Store } from "lucide-react";
import { Logo } from "@/components/logo";

const highlights = [
  { icon: CheckCircle2, text: "Devis et factures conformes OHADA, numérotation automatique" },
  { icon: Boxes, text: "Stock multi-dépôts, inventaires et alertes de rupture" },
  { icon: Store, text: "Caisse et ventes comptoir, même hors connexion" },
  { icon: BarChart3, text: "Comptes clients, trésorerie et tableaux de bord clairs" },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh flex-1 lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-brand-950 p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_0%_0%,#4d47e8_0%,transparent_55%),radial-gradient(80%_70%_at_100%_100%,#0b7a5c_0%,transparent_60%)]" />
        <div className="grid-pattern absolute inset-0 opacity-60" />
        <div className="relative">
          <Link href="/" className="inline-flex">
            <Logo variant="light" showTagline />
          </Link>
        </div>

        <div className="relative max-w-lg py-10">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-white/80 backdrop-blur">
            <ShieldCheck className="size-3.5 text-gold-300" /> Conçu pour les PME d&apos;Afrique de l&apos;Ouest et du Centre
          </p>
          <h2 className="font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-balance xl:text-[42px]">
            La gestion de votre entreprise, enfin simple.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-white/70">
            Facturez, encaissez, suivez votre stock et pilotez votre trésorerie depuis un seul outil pensé pour le terrain.
          </p>
          <ul className="mt-8 space-y-3.5">
            {highlights.map((item) => (
              <li key={item.text} className="flex items-start gap-3 text-sm text-white/85">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-white/10 text-gold-300">
                  <item.icon className="size-3.5" />
                </span>
                {item.text}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-6 text-xs text-white/50">
          <span>Multi-devises · FCFA, GNF, EUR, USD…</span>
          <span className="hidden xl:inline">Mobile-first</span>
        </div>
      </aside>

      <main className="flex flex-1 flex-col bg-white">
        <div className="flex items-center justify-between px-5 py-5 lg:hidden">
          <Link href="/">
            <Logo />
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-10 sm:px-10">
          <div className="w-full max-w-[420px]">{children}</div>
        </div>
        <p className="px-6 pb-6 text-center text-xs text-ink-muted">
          © {new Date().getFullYear()} Guinsass — La gestion simplifiée pour les PME.
        </p>
      </main>
    </div>
  );
}
