"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, ReceiptText, Send, X } from "lucide-react";
import { toast } from "sonner";
import {
  convertQuoteAction,
  issueInvoiceAction,
  issueQuoteAction,
  setQuoteStatusAction,
} from "@/app/app/ventes/actions";
import { Button } from "@/components/ui/button";

export function IssueQuoteButton({ quoteId, size = "default" }: { quoteId: string; size?: "default" | "sm" }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run() {
    startTransition(async () => {
      const result = await issueQuoteAction(quoteId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Devis ${result.reference} émis · prêt à envoyer au client`);
      router.refresh();
    });
  }

  return (
    <Button onClick={run} disabled={pending} size={size}>
      {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
      Émettre le devis
    </Button>
  );
}

export function IssueInvoiceButton({ invoiceId }: { invoiceId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run() {
    startTransition(async () => {
      const result = await issueInvoiceAction(invoiceId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Facture ${result.reference} émise · stock mis à jour`);
      router.refresh();
    });
  }

  return (
    <Button onClick={run} disabled={pending}>
      {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
      Émettre la facture
    </Button>
  );
}

export function QuoteStatusActions({
  quoteId,
  status,
  size = "default",
}: {
  quoteId: string;
  status: string;
  size?: "default" | "sm";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const canConvert = status === "sent" || status === "accepted";

  function setStatus(next: "sent" | "accepted" | "declined") {
    startTransition(async () => {
      const result = await setQuoteStatusAction(quoteId, next);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(next === "accepted" ? "Devis marqué comme accepté" : next === "declined" ? "Devis marqué comme refusé" : "Devis marqué comme envoyé");
      router.refresh();
    });
  }

  function convert() {
    startTransition(async () => {
      const result = await convertQuoteAction(quoteId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Facture brouillon créée depuis le devis");
      if (result.id) router.push(`/app/factures/${result.id}`);
      router.refresh();
    });
  }

  return (
    <>
      {status !== "accepted" && status !== "converted" && (
        <Button variant="outline" size={size} onClick={() => setStatus("accepted")} disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          Marquer accepté
        </Button>
      )}
      {status !== "declined" && status !== "converted" && (
        <Button variant="ghost" size={size} onClick={() => setStatus("declined")} disabled={pending}>
          <X className="size-4" />
          Refusé
        </Button>
      )}
      {canConvert && (
        <Button size={size} onClick={convert} disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <ReceiptText className="size-4" />}
          Convertir en facture
        </Button>
      )}
    </>
  );
}
