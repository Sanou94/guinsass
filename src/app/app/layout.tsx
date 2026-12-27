import { AppShell } from "@/components/app-shell";
import { requireAuth } from "@/lib/auth";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const { user, organization, role } = await requireAuth();
  return (
    <AppShell
      user={{ name: user.name, email: user.email }}
      org={{ name: organization.name, baseCurrency: organization.baseCurrency, countryCode: organization.countryCode }}
      role={role}
    >
      {children}
    </AppShell>
  );
}
