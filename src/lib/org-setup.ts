import { eq } from "drizzle-orm";
import type { Transaction } from "@/db";
import { memberships, numberingTemplates, organizations, taxRates, treasuryAccounts, warehouses } from "@/db/schema";
import { countryByCode, DOC_TYPES } from "./constants";
import { allocateReference } from "./numbering";
import { todayISO } from "./money";

export function formatRateBp(bp: number): string {
  const value = bp / 100;
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(value)} %`;
}

/** Crée une organisation avec tous ses paramètres par défaut (TVA, numérotation, dépôt, caisse). */
export async function provisionOrganization(
  tx: Transaction,
  input: {
    name: string;
    countryCode: string;
    baseCurrency: string;
    ownerUserId: string;
    email?: string | null;
  },
): Promise<typeof organizations.$inferSelect> {
  const country = countryByCode(input.countryCode);
  const vatRateBp = country?.vatRateBp ?? 1800;

  const [org] = await tx
    .insert(organizations)
    .values({
      name: input.name,
      countryCode: input.countryCode,
      baseCurrency: input.baseCurrency,
      email: input.email ?? null,
    })
    .returning();

  await tx.insert(memberships).values({ organizationId: org.id, userId: input.ownerUserId, role: "owner" });

  await tx.insert(taxRates).values([
    { organizationId: org.id, name: `TVA ${formatRateBp(vatRateBp)}`, rateBp: vatRateBp, isDefault: true },
    { organizationId: org.id, name: "Exonéré (0 %)", rateBp: 0, isDefault: false },
  ]);

  await tx.insert(numberingTemplates).values(
    (Object.keys(DOC_TYPES) as Array<keyof typeof DOC_TYPES>).map((docType) => ({
      organizationId: org.id,
      docType,
      prefix: DOC_TYPES[docType].prefix,
      separator: DOC_TYPES[docType].separator,
      padding: DOC_TYPES[docType].padding,
      resetPolicy: DOC_TYPES[docType].resetPolicy,
      includeYear: DOC_TYPES[docType].includeYear,
      includeMonth: DOC_TYPES[docType].includeMonth,
    })),
  );

  const warehouseRef = await allocateReference(tx, org.id, "warehouse");
  await tx.insert(warehouses).values({
    organizationId: org.id,
    reference: warehouseRef,
    name: "Dépôt principal",
    isDefault: true,
  });

  const cashRef = await allocateReference(tx, org.id, "treasury_cash");
  await tx.insert(treasuryAccounts).values({
    organizationId: org.id,
    reference: cashRef,
    name: "Caisse principale",
    type: "cash",
    currency: input.baseCurrency,
    openingBalance: 0,
    openingDate: todayISO(),
    isDefault: true,
  });

  return org;
}

export async function updateOrganization(
  tx: Transaction,
  organizationId: string,
  values: Partial<typeof organizations.$inferInsert>,
): Promise<void> {
  await tx.update(organizations).set(values).where(eq(organizations.id, organizationId));
}
