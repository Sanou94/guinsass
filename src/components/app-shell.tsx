"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  ChevronDown,
  FileText,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  ReceiptText,
  Settings,
  Store,
  Users,
  X,
} from "lucide-react";
import { logoutAction } from "@/app/(auth)/actions";
import { Logo, LogoMark } from "@/components/logo";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar } from "@/components/ui/misc";
import { CURRENCIES, ROLE_LABELS } from "@/lib/constants";
import { can, type Permission } from "@/lib/permissions";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: typeof LayoutDashboard; exact?: boolean };
type NavGroup = { label: string; items: NavItem[] };

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Pilotage",
    items: [{ href: "/app", label: "Tableau de bord", icon: LayoutDashboard, exact: true }],
  },
  {
    label: "Commercial",
    items: [
      { href: "/app/devis", label: "Devis", icon: FileText },
      { href: "/app/factures", label: "Factures", icon: ReceiptText },
      { href: "/app/clients", label: "Clients", icon: Users },
      { href: "/app/produits", label: "Produits & services", icon: Package },
      { href: "/app/fournisseurs", label: "Fournisseurs", icon: Package },
    ],
  },
  {
    label: "Opérations",
    items: [
      { href: "/app/stock", label: "Stock", icon: Boxes },
      { href: "/app/caisse", label: "Caisse", icon: Store },
    ],
  },
  {
    label: "Finance",
    items: [{ href: "/app/finance", label: "Finance", icon: Landmark }],
  },
];

const SUPPLIER_NAV: Array<{ href: string; label: string; icon: typeof Package; permission: Permission }> = [
  { href: "/app/fournisseurs", label: "Fournisseurs", icon: Package, permission: "settings:manage" },
];

const QUICK_CREATE: Array<{ href: string; label: string; icon: typeof FileText; permission: Permission }> = [
  { href: "/app/devis/nouveau", label: "Nouveau devis", icon: FileText, permission: "sales:manage" },
  { href: "/app/factures/nouvelle", label: "Nouvelle facture", icon: ReceiptText, permission: "sales:manage" },
  { href: "/app/clients?nouveau=1", label: "Nouveau client", icon: Users, permission: "clients:manage" },
  { href: "/app/produits?nouveau=1", label: "Nouveau produit", icon: Package, permission: "products:manage" },
];

function isActive(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarContent({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5">
        <Link href="/app" onClick={onNavigate} className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40">
          <Logo />
        </Link>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4 scrollbar-thin">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-muted">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(pathname, item.href, item.exact);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                        active
                          ? "bg-brand-50 font-semibold text-brand-800"
                          : "text-ink-soft hover:bg-slate-100 hover:text-ink",
                      )}
                    >
                      {active && <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand-700" />}
                      <item.icon className={cn("size-[18px] transition-colors", active ? "text-brand-700" : "text-ink-muted group-hover:text-ink-soft")} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-line p-3">
        <Link
          href="/app/parametres"
          onClick={onNavigate}
          className={cn(
            "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
            isActive(pathname, "/app/parametres")
              ? "bg-brand-50 font-semibold text-brand-800"
              : "text-ink-soft hover:bg-slate-100 hover:text-ink",
          )}
        >
          <Settings className="size-[18px] text-ink-muted" />
          Paramètres
        </Link>
        <div className="mt-2 flex items-center gap-3 rounded-xl bg-gradient-to-br from-brand-900 to-brand-950 px-3.5 py-3 text-white">
          <LogoMark className="size-8" />
          <div className="min-w-0">
            <p className="truncate text-xs font-bold">Guinsass</p>
            <p className="truncate text-[11px] text-white/60">Gestion simplifiée PME</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  user,
  org,
  role,
  children,
}: {
  user: { name: string; email: string };
  org: { name: string; baseCurrency: string; countryCode: string };
  role: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  const currency = CURRENCIES[org.baseCurrency];
  const quickCreate = QUICK_CREATE.filter((item) => can(role, item.permission));

  return (
    <div className="flex min-h-dvh flex-1 bg-canvas">
      {/* Sidebar desktop */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[268px] border-r border-line bg-white lg:block">
        <SidebarContent pathname={pathname} />
      </aside>

      {/* Drawer mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Fermer le menu"
            className="absolute inset-0 bg-ink/40 backdrop-blur-[2px] animate-fade-in"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-[290px] max-w-[85vw] bg-white shadow-pop animate-slide-in">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 flex size-9 items-center justify-center rounded-lg text-ink-muted hover:bg-slate-100"
              aria-label="Fermer le menu"
            >
              <X className="size-4.5" />
            </button>
            <SidebarContent pathname={pathname} onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-[268px]">
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line bg-white/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex size-10 items-center justify-center rounded-xl border border-line bg-white text-ink-soft lg:hidden"
              aria-label="Ouvrir le menu"
            >
              <Menu className="size-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">Espace de travail</p>
              <p className="truncate text-sm font-bold text-ink">{org.name}</p>
            </div>
            <span className="hidden items-center rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-ink-soft sm:inline-flex">
              {org.countryCode} · {currency?.symbol ?? org.baseCurrency}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {quickCreate.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" className="h-9 px-3">
                    <Plus className="size-4" />
                    <span className="hidden sm:inline">Nouveau</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>Créer rapidement</DropdownMenuLabel>
                  {quickCreate.map((item) => (
                    <DropdownMenuItem key={item.href} asChild>
                      <Link href={item.href}>
                        <item.icon />
                        {item.label}
                      </Link>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-xl border border-transparent p-1 pr-1.5 transition-colors hover:border-line hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                  aria-label="Menu utilisateur"
                >
                  <Avatar name={user.name} className="size-8" />
                  <span className="hidden max-w-32 truncate text-sm font-semibold text-ink md:block">{user.name}</span>
                  <ChevronDown className="hidden size-3.5 text-ink-muted md:block" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <div className="flex items-center gap-3 px-3 py-2.5">
                  <Avatar name={user.name} className="size-10" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">{user.name}</p>
                    <p className="truncate text-xs text-ink-muted">{user.email}</p>
                  </div>
                </div>
                <div className="px-3 pb-2">
                  <span className="inline-flex rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-800">
                    {ROLE_LABELS[role] ?? role}
                  </span>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/app/parametres">
                    <Settings />
                    Paramètres
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <form action={logoutAction}>
                  <button
                    type="submit"
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-red-600 outline-none transition-colors hover:bg-red-50"
                  >
                    <LogOut className="size-4" />
                    Se déconnecter
                  </button>
                </form>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="animate-fade-in">{children}</div>
        </main>
      </div>
    </div>
  );
}

export function QuickCreateButton({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={buttonVariants()}>
      <Plus className="size-4" />
      {label}
    </Link>
  );
}
