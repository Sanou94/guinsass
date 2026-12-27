import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default async function FournisseursPage() {
  const { organization } = await requireAuth();

  return (
    <div className="min-h-screen bg-background p-4 md:p-6">
      <h1 className="font-display text-2xl font-bold text-ink mb-4">
        Fournisseurs
      </h1>

      <div className="grid max-w-2xl gap-4">
        <Link
          href="/app/fournisseurs?nouveau=1"
          className={cn(buttonVariants({ variant: "default" }))}
        >
          Nouveau fournisseur
        </Link>
        <p className="text-ink-soft text-sm">
          Gestion fournisseurs, factures d'achat et paiements.
        </p>
      </div>
    </div>
  );
}
