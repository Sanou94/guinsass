import { asc, desc, eq } from "drizzle-orm";
import { db, dbReady } from "@/db";
import { activityLogs, memberships, organizations, taxRates, users } from "@/db/schema";
import { DOC_TYPES, type DocType } from "@/lib/constants";
import { getNumberingTemplate, previewReference } from "@/lib/numbering";
import { getWarehouses } from "./common";

export async function getSettingsData(organizationId: string) {
  await dbReady;
  const [org] = await db.select().from(organizations).where(eq(organizations.id, organizationId)).limit(1);
  const [rates, members, warehouseList, activity] = await Promise.all([
    db.select().from(taxRates).where(eq(taxRates.organizationId, organizationId)).orderBy(asc(taxRates.rateBp)),
    db
      .select({
        membershipId: memberships.id,
        userId: memberships.userId,
        role: memberships.role,
        name: users.name,
        email: users.email,
        since: memberships.createdAt,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.organizationId, organizationId))
      .orderBy(asc(memberships.createdAt)),
    getWarehouses(organizationId),
    db
      .select({
        id: activityLogs.id,
        action: activityLogs.action,
        summary: activityLogs.summary,
        reference: activityLogs.reference,
        createdAt: activityLogs.createdAt,
        userName: users.name,
      })
      .from(activityLogs)
      .leftJoin(users, eq(users.id, activityLogs.userId))
      .where(eq(activityLogs.organizationId, organizationId))
      .orderBy(desc(activityLogs.createdAt))
      .limit(40),
  ]);

  const docTypes = Object.keys(DOC_TYPES) as DocType[];
  const numbering: Array<{
    docType: DocType;
    label: string;
    template: Awaited<ReturnType<typeof getNumberingTemplate>>;
    preview: string;
  }> = [];
  for (const docType of docTypes) {
    const template = await getNumberingTemplate(db, organizationId, docType);
    const preview = await previewReference(db, organizationId, docType);
    numbering.push({ docType, label: DOC_TYPES[docType].label, template, preview });
  }

  return { org: org ?? null, rates, members, warehouses: warehouseList, numbering, activity };
}
