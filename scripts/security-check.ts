/**
 * Script temporaire de vérification sécurité + non-régression (base en mémoire).
 * Lancement : PGLITE_DATA_DIR=memory:// bun run scripts/security-check.ts
 */
import { and, eq, sql } from "drizzle-orm";
import { db, dbReady } from "../src/db";
import * as schema from "../src/db/schema";
import { provisionOrganization } from "../src/lib/org-setup";
import {
  closeCashSession,
  convertQuoteToInvoice,
  createPosSale,
  issueInvoice,
  issueQuote,
  openCashSession,
  recordPayment,
  recordStockMovement,
  saveInvoice,
  saveQuote,
  setQuoteStatus,
} from "../src/lib/services";
import { getInvoiceDetail, getQuoteDetail } from "../src/lib/queries/sales";
import { getClientDetail } from "../src/lib/queries/clients";
import { AppError } from "../src/lib/errors";
import { can } from "../src/lib/permissions";

let failures = 0;

function ok(label: string) {
  console.log(`✅ ${label}`);
}

function fail(label: string, detail?: unknown) {
  failures += 1;
  console.error(`❌ ${label}`, detail ?? "");
}

function assert(cond: unknown, label: string, detail?: unknown) {
  if (cond) ok(label);
  else fail(label, detail);
}

async function expectAppError(label: string, fn: () => Promise<unknown>, expected: string | RegExp) {
  try {
    await fn();
    fail(label, "aucune erreur levée");
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const match = error instanceof AppError && (typeof expected === "string" ? msg.includes(expected) : expected.test(msg));
    if (match) ok(`${label} → « ${msg} »`);
    else fail(label, `${error instanceof AppError ? "AppError" : "erreur non métier"} : ${msg}`);
  }
}

async function createTenant(name: string, email: string, currency = "XOF") {
  const { user, org } = await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(schema.users)
      .values({ name, email, passwordHash: "sel:hash" })
      .returning();
    const o = await provisionOrganization(tx, {
      name,
      countryCode: "GN",
      baseCurrency: currency,
      ownerUserId: u.id,
      email,
    });
    return { user: u, org: o };
  });
  const [warehouse] = await db
    .select()
    .from(schema.warehouses)
    .where(and(eq(schema.warehouses.organizationId, org.id), eq(schema.warehouses.isDefault, true)));
  const [cash] = await db
    .select()
    .from(schema.treasuryAccounts)
    .where(and(eq(schema.treasuryAccounts.organizationId, org.id), eq(schema.treasuryAccounts.type, "cash")));
  const [taxRate] = await db
    .select()
    .from(schema.taxRates)
    .where(and(eq(schema.taxRates.organizationId, org.id), eq(schema.taxRates.isDefault, true)));
  return { user, org, warehouse, cash, taxRate };
}

async function main() {
  await dbReady;

  /* ----------------------------- Permissions ----------------------------- */
  assert(can("owner", "settings:manage") && can("admin", "treasury:manage"), "owner/admin : toutes permissions");
  assert(!can("cashier", "sales:manage"), "caissier : ne peut pas gérer les ventes");
  assert(!can("cashier", "settings:manage") && !can("cashier", "treasury:manage"), "caissier : pas paramètres ni trésorerie");
  assert(can("cashier", "cash:operate") && can("cashier", "payments:record"), "caissier : caisse + encaissements");
  assert(!can("cashier", "cash:close_any"), "caissier : ne peut pas clôturer la caisse d'un autre");
  assert(can("stockkeeper", "stock:manage") && can("stockkeeper", "products:manage") && !can("stockkeeper", "sales:manage"), "magasinier : stock + produits uniquement");
  assert(can("accountant", "sales:manage") && can("accountant", "payments:record") && !can("accountant", "cash:operate") && !can("accountant", "stock:manage"), "comptable : ventes + paiements uniquement");
  assert(!can("member", "cash:close_any") && can("member", "sales:manage"), "membre : opérations sans clôture d'autrui");
  assert(can("supervisor", "cash:close_any") && !can("supervisor", "treasury:manage"), "superviseur : clôture de caisse sans trésorerie");
  assert(!can("unknown-role", "sales:manage") && !can(null, "sales:manage"), "rôle inconnu/null : refusé");

  /* ------------------------------ Tenants -------------------------------- */
  const A = await createTenant("Alpha SARL", "alpha@test.local");
  const B = await createTenant("Beta SA", "beta@test.local");

  const [clientA] = await db
    .insert(schema.clients)
    .values({ organizationId: A.org.id, reference: "CLI-A", name: "Client Alpha", currency: "XOF", paymentTermsDays: 30 })
    .returning();
  const [clientB] = await db
    .insert(schema.clients)
    .values({ organizationId: B.org.id, reference: "CLI-B", name: "Client Beta Secret", email: "secret@beta.local", currency: "XOF", paymentTermsDays: 30 })
    .returning();
  const [productA] = await db
    .insert(schema.products)
    .values({ organizationId: A.org.id, reference: "ART-A", name: "Article Alpha", type: "stockable", unit: "pièce", salePrice: 5000, costPrice: 2000, taxRateBp: 1800, trackStock: true })
    .returning();
  const [productB] = await db
    .insert(schema.products)
    .values({ organizationId: B.org.id, reference: "ART-B", name: "Article Beta", type: "stockable", unit: "pièce", salePrice: 9000, costPrice: 4000, taxRateBp: 1800, trackStock: true })
    .returning();

  await recordStockMovement(db, {
    organizationId: A.org.id,
    productId: productA.id,
    warehouseId: A.warehouse.id,
    quantity: 100,
    unitCost: 2000,
    type: "in",
  });

  const line = (over: Partial<{ productId: string | null; quantity: number; unitPrice: number; description: string }> = {}) => ({
    productId: productA.id as string | null,
    description: "Article Alpha",
    quantity: 2,
    unit: "pièce",
    unitPrice: 10000,
    taxRateBp: 1800,
    discountPercent: 0,
    ...over,
  });
  const quoteInput = (clientId: string, lines = [line()]) => ({
    clientId,
    issueDate: "2026-12-27",
    currency: "XOF",
    lines,
  });
  const invoiceInput = (clientId: string, lines = [line()]) => ({
    clientId,
    issueDate: "2026-12-27",
    dueDate: "2027-01-26",
    currency: "XOF",
    lines,
  });
  const betaLine = () => line({ productId: productB.id, description: "Article Beta", unitPrice: 9000 });

  /* --------------------- IDOR : écriture cross-tenant --------------------- */
  await expectAppError("Devis avec client d'une autre organisation", () => saveQuote(db, A.org.id, quoteInput(clientB.id)), "Client introuvable");
  await expectAppError("Devis avec article d'une autre organisation", () => saveQuote(db, A.org.id, quoteInput(clientA.id, [line({ productId: productB.id, description: "Article Beta" })])), "catalogue");
  await expectAppError("Facture avec client d'une autre organisation", () => saveInvoice(db, A.org.id, invoiceInput(clientB.id)), "Client introuvable");
  await expectAppError("Facture avec article d'une autre organisation", () => saveInvoice(db, A.org.id, invoiceInput(clientA.id, [line({ productId: productB.id })])), "catalogue");

  // Modification d'un devis/facture d'une autre organisation via son UUID.
  const bQuoteId = await saveQuote(db, B.org.id, quoteInput(clientB.id, [betaLine()]));
  const bInvoiceId = await saveInvoice(db, B.org.id, invoiceInput(clientB.id, [betaLine()]));
  await expectAppError("Modifier un devis d'une autre organisation", () => saveQuote(db, A.org.id, { ...quoteInput(clientA.id), id: bQuoteId }), "Devis introuvable");
  await expectAppError("Modifier une facture d'une autre organisation", () => saveInvoice(db, A.org.id, { ...invoiceInput(clientA.id), id: bInvoiceId }), "Facture introuvable");
  await expectAppError("Émettre un devis d'une autre organisation", () => issueQuote(db, A.org.id, bQuoteId), "Devis introuvable");
  await expectAppError("Changer le statut d'un devis d'une autre organisation", () => setQuoteStatus(db, A.org.id, bQuoteId, "accepted"), "Devis introuvable");
  await expectAppError("Convertir un devis d'une autre organisation", () => convertQuoteToInvoice(db, A.org.id, bQuoteId), "Devis introuvable");
  await expectAppError("Émettre une facture d'une autre organisation", () => issueInvoice(db, A.org, bInvoiceId), "Facture introuvable");
  await expectAppError(
    "Encaisser une facture d'une autre organisation",
    () => recordPayment(db, A.org.id, { invoiceId: bInvoiceId, amount: 1000, method: "cash", date: "2026-12-27" }),
    "Facture introuvable",
  );

  /* ------------------------- Parcours nominal A --------------------------- */
  const quoteId = await saveQuote(db, A.org.id, quoteInput(clientA.id));
  const quoteRef = await issueQuote(db, A.org.id, quoteId);
  assert(Boolean(quoteRef), `Devis émis (${quoteRef})`);
  await setQuoteStatus(db, A.org.id, quoteId, "accepted");
  const invoiceId = await convertQuoteToInvoice(db, A.org.id, quoteId);
  const invoiceRef = await issueInvoice(db, A.org, invoiceId, { userId: A.user.id });
  assert(Boolean(invoiceRef), `Facture émise depuis devis (${invoiceRef})`);

  const [inv] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, invoiceId));
  assert(inv.total === 23600 && inv.amountPaid === 0 && inv.status === "issued", `Totaux facture corrects (total=${inv.total}, statut=${inv.status})`);

  const [levelAfterIssue] = await db
    .select()
    .from(schema.stockLevels)
    .where(and(eq(schema.stockLevels.productId, productA.id), eq(schema.stockLevels.warehouseId, A.warehouse.id)));
  assert(Number(levelAfterIssue.quantity) === 98, `Stock déduit à l'émission (98 attendu, obtenu ${levelAfterIssue.quantity})`);

  const p1 = await recordPayment(db, A.org.id, { invoiceId, amount: 10000, method: "cash", treasuryAccountId: A.cash.id, date: "2026-12-27" });
  assert(p1.invoiceStatus === "partial" && p1.balance === 13600, "Paiement partiel : statut partial, solde 13600");
  const p2 = await recordPayment(db, A.org.id, { invoiceId, amount: 13600, method: "transfer", date: "2026-12-27" });
  assert(p2.invoiceStatus === "paid" && p2.balance === 0, "Paiement du solde : statut paid, solde 0");
  await expectAppError("Paiement sur facture déjà soldée", () => recordPayment(db, A.org.id, { invoiceId, amount: 100, method: "cash", date: "2026-12-27" }), "déjà entièrement réglée");
  await expectAppError(
    "Paiement avec compte de trésorerie d'une autre organisation",
    () => recordPayment(db, A.org.id, { invoiceId: bInvoiceId, amount: 10, method: "cash", treasuryAccountId: B.cash.id, date: "2026-12-27" }),
    "Facture introuvable",
  );

  /* -------------------------- IDOR : lectures ---------------------------- */
  assert((await getQuoteDetail(B.org.id, quoteId)) === null, "getQuoteDetail : devis d'A illisible depuis B");
  assert((await getInvoiceDetail(B.org.id, invoiceId)) === null, "getInvoiceDetail : facture d'A illisible depuis B");
  assert((await getClientDetail(B.org.id, clientA.id)) === null, "getClientDetail : client d'A illisible depuis B");
  assert((await getQuoteDetail(A.org.id, "pas-un-uuid")) === null, "getQuoteDetail : identifiant non-UUID → null");
  assert((await getInvoiceDetail(A.org.id, "1 OR 1=1")) === null, "getInvoiceDetail : identifiant malveillant → null");

  // Scénario de donnée corrompue : un devis d'A pointerait vers le client B.
  await db.update(schema.quotes).set({ clientId: clientB.id }).where(eq(schema.quotes.id, quoteId));
  const leakedQuote = await getQuoteDetail(A.org.id, quoteId);
  assert(leakedQuote !== null && leakedQuote.quote.id === quoteId && leakedQuote.client === null, "getQuoteDetail : client tiers jamais retourné même si la FK pointe vers B");
  await db.update(schema.quotes).set({ clientId: clientA.id }).where(eq(schema.quotes.id, quoteId));

  await db.update(schema.invoices).set({ clientId: clientB.id }).where(eq(schema.invoices.id, invoiceId));
  const leakedInvoice = await getInvoiceDetail(A.org.id, invoiceId);
  assert(leakedInvoice !== null && leakedInvoice.invoice.id === invoiceId && leakedInvoice.client === undefined, "getInvoiceDetail : client tiers jamais retourné même si la FK pointe vers B");
  await db.update(schema.invoices).set({ clientId: clientA.id }).where(eq(schema.invoices.id, invoiceId));

  /* ------------------------------ Caisse / POS ---------------------------- */
  await expectAppError("Ouvrir une session sur la caisse d'une autre organisation", () => openCashSession(db, A.org, { treasuryAccountId: B.cash.id, openingFloat: 1000, userId: A.user.id }), "Caisse introuvable");

  const session = await openCashSession(db, A.org, { treasuryAccountId: A.cash.id, openingFloat: 50000, userId: A.user.id });
  assert(session.status === "open" && session.openingFloat === 50000, "Session de caisse ouverte (fond 50000)");

  await expectAppError("Vente comptoir avec client d'une autre organisation", () => createPosSale(db, A.org, { sessionId: session.id, clientId: clientB.id, lines: [{ productId: productA.id, quantity: 1 }], paymentMethod: "cash", amountReceived: 10000, userId: A.user.id }), "Client introuvable");
  await expectAppError("Vente comptoir avec article d'une autre organisation", () => createPosSale(db, A.org, { sessionId: session.id, clientId: clientA.id, lines: [{ productId: productB.id, quantity: 1 }], paymentMethod: "cash", amountReceived: 100000, userId: A.user.id }), "Produit introuvable dans le panier");
  await expectAppError("Vente comptoir avec session d'une autre organisation", () => createPosSale(db, B.org, { sessionId: session.id, clientId: clientB.id, lines: [{ productId: productB.id, quantity: 1 }], paymentMethod: "cash", amountReceived: 100000, userId: B.user.id }), "Aucune session de caisse ouverte");
  await expectAppError("Vente comptoir espèces : montant reçu insuffisant", () => createPosSale(db, A.org, { sessionId: session.id, clientId: clientA.id, lines: [{ productId: productA.id, quantity: 1 }], paymentMethod: "cash", amountReceived: 1000, userId: A.user.id }), "inférieur au total");

  const [{ count: invoiceCountAfterFail }] = await db
    .select({ count: sql<string>`count(*)` })
    .from(schema.invoices)
    .where(eq(schema.invoices.organizationId, A.org.id));
  assert(Number(invoiceCountAfterFail) === 1, `Échec espèces avant émission : aucun ticket fantôme créé (factures=${invoiceCountAfterFail})`);

  const sale = await createPosSale(db, A.org, {
    sessionId: session.id,
    clientId: clientA.id,
    lines: [{ productId: productA.id, quantity: 1 }],
    paymentMethod: "cash",
    amountReceived: 10000,
    userId: A.user.id,
  });
  assert(sale.total === 5900 && sale.change === 4100 && sale.paid === 5900, `Vente comptoir réussie (total=${sale.total}, rendu=${sale.change})`);
  const [levelAfterSale] = await db
    .select()
    .from(schema.stockLevels)
    .where(and(eq(schema.stockLevels.productId, productA.id), eq(schema.stockLevels.warehouseId, A.warehouse.id)));
  assert(Number(levelAfterSale.quantity) === 97, `Stock décrémenté par la vente comptoir (97 attendu, obtenu ${levelAfterSale.quantity})`);
  const [ticket] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, sale.invoiceId));
  assert(ticket.channel === "pos" && ticket.status === "paid" && ticket.amountPaid === 5900, "Ticket : canal pos, payé, amountPaid = total");

  // Clôture : seul l'ouvreur (ou un rôle autorisé) peut clôturer.
  const otherUser = await db.transaction(async (tx) => {
    const [u] = await tx.insert(schema.users).values({ name: "Caissier 2", email: "cashier2@test.local", passwordHash: "s:h" }).returning();
    await tx.insert(schema.memberships).values({ organizationId: A.org.id, userId: u.id, role: "cashier" });
    return u;
  });
  await expectAppError(
    "Clôture par un autre caissier (non autorisé)",
    () => closeCashSession(db, A.org.id, { sessionId: session.id, countedAmount: 55900, userId: otherUser.id, allowAnyOpener: false }),
    "Seul l'utilisateur qui a ouvert cette session",
  );
  await expectAppError(
    "Clôture par un utilisateur d'une autre organisation",
    () => closeCashSession(db, B.org.id, { sessionId: session.id, countedAmount: 55900, userId: B.user.id, allowAnyOpener: true }),
    "Session de caisse introuvable",
  );
  const closed = await closeCashSession(db, A.org.id, { sessionId: session.id, countedAmount: 55900, userId: A.user.id, allowAnyOpener: false });
  assert(closed.expected === 55900 && closed.counted === 55900 && closed.difference === 0, `Clôture par l'ouvreur : écart 0 (attendu=${closed.expected})`);

  /* ------------------------------ Rate limit ----------------------------- */
  try {
    const { rateLimit, resetRateLimit } = await import("../src/lib/rate-limit");
    let last = rateLimit("test:key", 3, 60_000);
    for (let i = 0; i < 2; i++) last = rateLimit("test:key", 3, 60_000);
    const blocked = rateLimit("test:key", 3, 60_000);
    resetRateLimit("test:key");
    const allowedAgain = rateLimit("test:key", 3, 60_000);
    assert(blocked.allowed === false && blocked.retryAfterSeconds > 0 && allowedAgain.allowed === true, "Limiteur de débit : blocage au 4e essai puis réinitialisation");
  } catch (error) {
    fail("Limiteur de débit (import next/headers hors runtime Next)", error);
  }

  /* ------------------------- Erreurs non divulgantes ---------------------- */
  const { userMessage } = await import("../src/lib/errors");
  const generic = userMessage(new Error('syntax error at or near "DROP" — relation "clients"'), "Message générique");
  assert(generic === "Message générique", "Erreur interne : remplacée par un message générique (pas de fuite SQL)");
  const business = userMessage(new AppError("Client introuvable."), "Message générique");
  assert(business === "Client introuvable.", "Erreur métier AppError : message conservé");

  console.log(failures === 0 ? "\n🎉 Tous les contrôles de sécurité sont passés." : `\n💥 ${failures} échec(s).`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
