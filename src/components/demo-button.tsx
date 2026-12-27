"use client";

import { useTransition } from "react";
import { Loader2, PlayCircle } from "lucide-react";
import { demoLoginAction } from "@/app/(auth)/actions";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function DemoButton({
  variant = "outline",
  size = "lg",
  className,
  label = "Voir la démo",
}: {
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
  label?: string;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={cn(className)}
      disabled={pending}
      onClick={() => startTransition(() => demoLoginAction())}
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <PlayCircle className="size-4.5" />}
      {pending ? "Chargement de la démo…" : label}
    </Button>
  );
}
