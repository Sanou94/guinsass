import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { mkdirSync } from "node:fs";
import path from "node:path";
import * as schema from "./schema";

function createDb() {
  const dataDir = process.env.PGLITE_DATA_DIR || path.join(process.cwd(), "data", "pglite");
  if (dataDir !== "memory://") mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  return drizzle(client, { schema });
}

export type Database = ReturnType<typeof createDb>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DbOrTx = Database | Transaction;

const globalForDb = globalThis as unknown as {
  __guinsassDb?: Database;
  __guinsassMigrated?: Promise<void>;
};

export const db: Database = globalForDb.__guinsassDb ?? (globalForDb.__guinsassDb = createDb());

const migrationsFolder = path.join(process.cwd(), "drizzle");

export const dbReady: Promise<void> =
  globalForDb.__guinsassMigrated ??
  (globalForDb.__guinsassMigrated = migrate(db, { migrationsFolder }).catch((error) => {
    // Permet de réessayer si la migration a échoué (ex. dossier manquant au premier lancement)
    globalForDb.__guinsassMigrated = undefined;
    throw error;
  }));

export { schema };
