import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={cn("size-9 shrink-0", className)} aria-hidden="true">
      <defs>
        <linearGradient id="guinsass-mark" x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4D47E8" />
          <stop offset="1" stopColor="#191840" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="11.5" fill="url(#guinsass-mark)" />
      <path
        d="M27.6 13.6a9.4 9.4 0 1 0 1.3 11.2h-8.1"
        stroke="white"
        strokeWidth="3.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="29.6" cy="25" r="2.8" fill="#E9B949" />
    </svg>
  );
}

export function Logo({
  className,
  variant = "dark",
  showTagline = false,
}: {
  className?: string;
  variant?: "dark" | "light";
  showTagline?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-display text-[21px] font-extrabold tracking-tight",
            variant === "light" ? "text-white" : "text-ink",
          )}
        >
          Guinsass
        </span>
        {showTagline && (
          <span className={cn("mt-1 text-[10px] font-semibold uppercase tracking-[0.18em]", variant === "light" ? "text-white/60" : "text-ink-muted")}>
            Gestion simplifiée
          </span>
        )}
      </span>
    </span>
  );
}
