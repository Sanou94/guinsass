"use client";

import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintToolbar({ backHref, label = "Imprimer / PDF" }: { backHref: string; label?: string }) {
  return (
    <div className="no-print sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-brand-700"
        >
          <ArrowLeft className="size-4" /> Retour
        </Link>
        <Button onClick={() => window.print()}>
          <Printer className="size-4" /> {label}
        </Button>
      </div>
    </div>
  );
}
