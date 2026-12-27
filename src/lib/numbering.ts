import { and, eq, sql } from "drizzle-orm";
import type { DbOrTx } from "@/db";
import { numberSequences, numberingTemplates } from "@/db/schema";
import { DOC_TYPES, type DocType, type DocTypeConfig } from "./constants";

export async function getNumberingTemplate(conn: DbOrTx, organizationId: string, docType: DocType): Promise<DocTypeConfig> {
  const [row] = await conn
    .select()
    .from(numberingTemplates)
    .where(and(eq(numberingTemplates.organizationId, organizationId), eq(numberingTemplates.docType, docType)))
    .limit(1);
  const base = DOC_TYPES[docType];
  if (!row) return base;
  return {
    label: base.label,
    prefix: row.prefix,
    separator: row.separator,
    padding: row.padding,
    resetPolicy: row.resetPolicy === "never" ? "never" : "yearly",
    includeYear: row.includeYear,
    includeMonth: row.includeMonth,
  };
}

export function formatReference(config: DocTypeConfig, sequence: number, date: Date = new Date()): string {
  const parts: string[] = [config.prefix];
  if (config.includeYear) parts.push(String(date.getFullYear()));
  if (config.includeMonth) parts.push(String(date.getMonth() + 1).padStart(2, "0"));
  parts.push(String(sequence).padStart(config.padding, "0"));
  return parts.join(config.separator);
}

function periodFor(config: DocTypeConfig, date: Date): string {
  return config.resetPolicy === "yearly" ? String(date.getFullYear()) : "GLOBAL";
}

/** Alloue la prochaine référence de façon atomique et sans trou (à appeler dans une transaction). */
export async function allocateReference(
  conn: DbOrTx,
  organizationId: string,
  docType: DocType,
  date: Date = new Date(),
): Promise<string> {
  const config = await getNumberingTemplate(conn, organizationId, docType);
  const period = periodFor(config, date);
  const [row] = await conn
    .insert(numberSequences)
    .values({ organizationId, docType, period, lastValue: 1 })
    .onConflictDoUpdate({
      target: [numberSequences.organizationId, numberSequences.docType, numberSequences.period],
      set: { lastValue: sql`${numberSequences.lastValue} + 1` },
    })
    .returning({ lastValue: numberSequences.lastValue });
  return formatReference(config, row.lastValue, date);
}

/** Aperçu de la prochaine référence sans consommer de numéro. */
export async function previewReference(
  conn: DbOrTx,
  organizationId: string,
  docType: DocType,
  date: Date = new Date(),
): Promise<string> {
  const config = await getNumberingTemplate(conn, organizationId, docType);
  const period = periodFor(config, date);
  const [row] = await conn
    .select({ lastValue: numberSequences.lastValue })
    .from(numberSequences)
    .where(
      and(
        eq(numberSequences.organizationId, organizationId),
        eq(numberSequences.docType, docType),
        eq(numberSequences.period, period),
      ),
    )
    .limit(1);
  return formatReference(config, (row?.lastValue ?? 0) + 1, date);
}

/** Initialise les modèles de numérotation par défaut d'une organisation. */
export async function ensureNumberingTemplates(conn: DbOrTx, organizationId: string): Promise<void> {
  const values = (Object.keys(DOC_TYPES) as DocType[]).map((docType) => ({
    organizationId,
    docType,
    prefix: DOC_TYPES[docType].prefix,
    separator: DOC_TYPES[docType].separator,
    padding: DOC_TYPES[docType].padding,
    resetPolicy: DOC_TYPES[docType].resetPolicy,
    includeYear: DOC_TYPES[docType].includeYear,
    includeMonth: DOC_TYPES[docType].includeMonth,
  }));
  await conn.insert(numberingTemplates).values(values).onConflictDoNothing();
}
