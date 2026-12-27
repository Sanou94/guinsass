import {
  boolean,
  date,
  index,
  integer,
  bigint,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* -------------------------------------------------------------------------- */
/*  Organisations, utilisateurs, sessions                                      */
/* -------------------------------------------------------------------------- */

export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  countryCode: text("country_code").notNull().default("SN"),
  baseCurrency: text("base_currency").notNull().default("XOF"),
  email: text("email"),
  phone: text("phone"),
  address: text("address"),
  city: text("city"),
  legalForm: text("legal_form"),
  taxId: text("tax_id"), // NIF / IFU
  tradeRegister: text("trade_register"), // RCCM / RC
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(), // sha256(token)
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("owner"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("memberships_org_user_idx").on(t.organizationId, t.userId)],
);

/* -------------------------------------------------------------------------- */
/*  Paramètres : TVA, numérotation                                             */
/* -------------------------------------------------------------------------- */

export const taxRates = pgTable("tax_rates", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  rateBp: integer("rate_bp").notNull(), // points de base : 1800 = 18 %
  isDefault: boolean("is_default").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const numberingTemplates = pgTable(
  "numbering_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    docType: text("doc_type").notNull(),
    prefix: text("prefix").notNull(),
    separator: text("separator").notNull().default("-"),
    padding: integer("padding").notNull().default(4),
    resetPolicy: text("reset_policy").notNull().default("yearly"), // yearly | never
    includeYear: boolean("include_year").notNull().default(true),
    includeMonth: boolean("include_month").notNull().default(false),
  },
  (t) => [uniqueIndex("numbering_org_type_idx").on(t.organizationId, t.docType)],
);

export const numberSequences = pgTable(
  "number_sequences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    docType: text("doc_type").notNull(),
    period: text("period").notNull(), // "2026" ou "GLOBAL"
    lastValue: integer("last_value").notNull().default(0),
  },
  (t) => [uniqueIndex("number_sequences_org_type_period_idx").on(t.organizationId, t.docType, t.period)],
);

/* -------------------------------------------------------------------------- */
/*  Clients & catalogue                                                        */
/* -------------------------------------------------------------------------- */

export const clients = pgTable(
  "clients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    type: text("type").notNull().default("company"), // company | individual
    name: text("name").notNull(),
    contactName: text("contact_name"),
    email: text("email"),
    phone: text("phone"),
    address: text("address"),
    city: text("city"),
    countryCode: text("country_code"),
    taxId: text("tax_id"),
    tradeRegister: text("trade_register"),
    currency: text("currency").notNull().default("XOF"),
    paymentTermsDays: integer("payment_terms_days").notNull().default(30),
    creditLimit: bigint("credit_limit", { mode: "number" }).notNull().default(0),
    notes: text("notes"),
    archived: boolean("archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("clients_org_reference_idx").on(t.organizationId, t.reference),
    index("clients_org_name_idx").on(t.organizationId, t.name),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Fournisseurs & achats                                                     */
/* -------------------------------------------------------------------------- */

export const suppliers = pgTable(
  "suppliers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    name: text("name").notNull(),
    contactName: text("contact_name"),
    email: text("email"),
    phone: text("phone"),
    address: text("address"),
    city: text("city"),
    countryCode: text("country_code"),
    taxId: text("tax_id"),
    tradeRegister: text("trade_register"),
    notes: text("notes"),
    archived: boolean("archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("suppliers_org_reference_idx").on(t.organizationId, t.reference),
    index("suppliers_org_name_idx").on(t.organizationId, t.name),
  ],
);

export const purchaseInvoices = pgTable(
  "purchase_invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reference: text("reference"), // null tant que brouillon
    status: text("status").notNull().default("draft"), // draft | issued | partial | paid | cancelled
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    issueDate: date("issue_date", { mode: "string" }).notNull(),
    dueDate: date("due_date", { mode: "string" }),
    currency: text("currency").notNull().default("XOF"),
    notes: text("notes"),
    subtotal: bigint("subtotal", { mode: "number" }).notNull().default(0),
    taxTotal: bigint("tax_total", { mode: "number" }).notNull().default(0),
    total: bigint("total", { mode: "number" }).notNull().default(0),
    amountPaid: bigint("amount_paid", { mode: "number" }).notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("purchase_invoices_org_reference_idx").on(t.organizationId, t.reference),
    index("purchase_invoices_org_status_idx").on(t.organizationId, t.status),
    index("purchase_invoices_org_supplier_idx").on(t.organizationId, t.supplierId),
  ],
);

export const purchaseInvoiceItems = pgTable(
  "purchase_invoice_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    purchaseInvoiceId: uuid("purchase_invoice_id")
      .notNull()
      .references(() => purchaseInvoices.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    description: text("description").notNull(),
    quantity: numeric("quantity", { precision: 14, scale: 3 }).notNull().default("1"),
    unit: text("unit").notNull().default("unité"),
    unitPrice: bigint("unit_price", { mode: "number" }).notNull().default(0),
    taxRateBp: integer("tax_rate_bp").notNull().default(0),
    discountPercent: numeric("discount_percent", { precision: 5, scale: 2 }).notNull().default("0"),
    lineSubtotal: bigint("line_subtotal", { mode: "number" }).notNull().default(0),
    lineTax: bigint("line_tax", { mode: "number" }).notNull().default(0),
    lineTotal: bigint("line_total", { mode: "number" }).notNull().default(0),
  },
  (t) => [index("purchase_invoice_items_invoice_idx").on(t.purchaseInvoiceId)],
);

export const supplierPayments = pgTable(
  "supplier_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    purchaseInvoiceId: uuid("purchase_invoice_id").references(() => purchaseInvoices.id, { onDelete: "set null" }),
    treasuryAccountId: uuid("treasury_account_id").references(() => treasuryAccounts.id, { onDelete: "set null" }),
    amount: bigint("amount", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("XOF"),
    method: text("method").notNull().default("transfer"), // transfer | cash | mobile_money | cheque
    date: date("date", { mode: "string" }).notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    uniqueIndex("supplier_payments_org_reference_idx").on(t.organizationId, t.reference),
    index("supplier_payments_org_date_idx").on(t.organizationId, t.date),
  ],
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    type: text("type").notNull().default("service"), // service | stockable | consumable
    unit: text("unit").notNull().default("unité"),
    salePrice: bigint("sale_price", { mode: "number" }).notNull().default(0),
    costPrice: bigint("cost_price", { mode: "number" }).notNull().default(0),
    taxRateBp: integer("tax_rate_bp").notNull().default(1800),
    trackStock: boolean("track_stock").notNull().default(false),
    reorderPoint: numeric("reorder_point", { precision: 14, scale: 3 }).notNull().default("0"),
    barcode: text("barcode"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("products_org_reference_idx").on(t.organizationId, t.reference)],
);

/* -------------------------------------------------------------------------- */
/*  Stock                                                                      */
/* -------------------------------------------------------------------------- */

export const warehouses = pgTable(
  "warehouses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    name: text("name").notNull(),
    address: text("address"),
    isDefault: boolean("is_default").notNull().default(false),
    archived: boolean("archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("warehouses_org_reference_idx").on(t.organizationId, t.reference)],
);

export const stockLevels = pgTable(
  "stock_levels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    warehouseId: uuid("warehouse_id")
      .notNull()
      .references(() => warehouses.id, { onDelete: "cascade" }),
    quantity: numeric("quantity", { precision: 14, scale: 3 }).notNull().default("0"),
    avgCost: numeric("avg_cost", { precision: 16, scale: 4 }).notNull().default("0"), // coût moyen pondéré (unité majeure)
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("stock_levels_product_warehouse_idx").on(t.productId, t.warehouseId),
    index("stock_levels_org_idx").on(t.organizationId),
  ],
);

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    warehouseId: uuid("warehouse_id")
      .notNull()
      .references(() => warehouses.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // in | out | adjustment | inventory | transfer_in | transfer_out
    quantity: numeric("quantity", { precision: 14, scale: 3 }).notNull(), // delta signé
    unitCost: numeric("unit_cost", { precision: 16, scale: 4 }).notNull().default("0"),
    reason: text("reason"),
    sourceType: text("source_type"), // invoice | quote | manual | inventory | pos
    sourceId: uuid("source_id"),
    sourceReference: text("source_reference"),
    note: text("note"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    uniqueIndex("stock_movements_org_reference_idx").on(t.organizationId, t.reference),
    index("stock_movements_org_date_idx").on(t.organizationId, t.occurredAt),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Devis                                                                      */
/* -------------------------------------------------------------------------- */

export const quotes = pgTable(
  "quotes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reference: text("reference"), // null tant que brouillon
    status: text("status").notNull().default("draft"), // draft | sent | accepted | declined | converted
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id),
    issueDate: date("issue_date", { mode: "string" }).notNull(),
    validUntil: date("valid_until", { mode: "string" }),
    currency: text("currency").notNull().default("XOF"),
    exchangeRate: numeric("exchange_rate", { precision: 16, scale: 6 }).notNull().default("1"),
    clientReference: text("client_reference"),
    notes: text("notes"),
    terms: text("terms"),
    subtotal: bigint("subtotal", { mode: "number" }).notNull().default(0),
    taxTotal: bigint("tax_total", { mode: "number" }).notNull().default(0),
    total: bigint("total", { mode: "number" }).notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("quotes_org_reference_idx").on(t.organizationId, t.reference),
    index("quotes_org_status_idx").on(t.organizationId, t.status),
  ],
);

export const quoteItems = pgTable(
  "quote_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    quoteId: uuid("quote_id")
      .notNull()
      .references(() => quotes.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    description: text("description").notNull(),
    quantity: numeric("quantity", { precision: 14, scale: 3 }).notNull().default("1"),
    unit: text("unit").notNull().default("unité"),
    unitPrice: bigint("unit_price", { mode: "number" }).notNull().default(0),
    taxRateBp: integer("tax_rate_bp").notNull().default(0),
    discountPercent: numeric("discount_percent", { precision: 5, scale: 2 }).notNull().default("0"),
    lineSubtotal: bigint("line_subtotal", { mode: "number" }).notNull().default(0),
    lineTax: bigint("line_tax", { mode: "number" }).notNull().default(0),
    lineTotal: bigint("line_total", { mode: "number" }).notNull().default(0),
  },
  (t) => [index("quote_items_quote_idx").on(t.quoteId)],
);

/* -------------------------------------------------------------------------- */
/*  Factures (ventes, comptoir, avoirs)                                        */
/* -------------------------------------------------------------------------- */

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reference: text("reference"), // null tant que brouillon
    type: text("type").notNull().default("invoice"), // invoice | proforma | credit_note
    channel: text("channel").notNull().default("standard"), // standard | pos
    status: text("status").notNull().default("draft"), // draft | issued | partial | paid | cancelled
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id),
    sourceQuoteId: uuid("source_quote_id").references(() => quotes.id, { onDelete: "set null" }),
    issueDate: date("issue_date", { mode: "string" }).notNull(),
    dueDate: date("due_date", { mode: "string" }),
    currency: text("currency").notNull().default("XOF"),
    exchangeRate: numeric("exchange_rate", { precision: 16, scale: 6 }).notNull().default("1"),
    clientReference: text("client_reference"),
    notes: text("notes"),
    terms: text("terms"),
    subtotal: bigint("subtotal", { mode: "number" }).notNull().default(0),
    taxTotal: bigint("tax_total", { mode: "number" }).notNull().default(0),
    total: bigint("total", { mode: "number" }).notNull().default(0),
    amountPaid: bigint("amount_paid", { mode: "number" }).notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("invoices_org_reference_idx").on(t.organizationId, t.reference),
    index("invoices_org_status_idx").on(t.organizationId, t.status),
    index("invoices_org_client_idx").on(t.organizationId, t.clientId),
  ],
);

export const invoiceItems = pgTable(
  "invoice_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    description: text("description").notNull(),
    quantity: numeric("quantity", { precision: 14, scale: 3 }).notNull().default("1"),
    unit: text("unit").notNull().default("unité"),
    unitPrice: bigint("unit_price", { mode: "number" }).notNull().default(0),
    taxRateBp: integer("tax_rate_bp").notNull().default(0),
    discountPercent: numeric("discount_percent", { precision: 5, scale: 2 }).notNull().default("0"),
    lineSubtotal: bigint("line_subtotal", { mode: "number" }).notNull().default(0),
    lineTax: bigint("line_tax", { mode: "number" }).notNull().default(0),
    lineTotal: bigint("line_total", { mode: "number" }).notNull().default(0),
  },
  (t) => [index("invoice_items_invoice_idx").on(t.invoiceId)],
);

/* -------------------------------------------------------------------------- */
/*  Trésorerie & paiements                                                     */
/* -------------------------------------------------------------------------- */

export const treasuryAccounts = pgTable(
  "treasury_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    name: text("name").notNull(),
    type: text("type").notNull().default("bank"), // bank | cash | mobile_money
    bankName: text("bank_name"),
    accountNumber: text("account_number"),
    currency: text("currency").notNull().default("XOF"),
    openingBalance: bigint("opening_balance", { mode: "number" }).notNull().default(0),
    openingDate: date("opening_date", { mode: "string" }),
    isDefault: boolean("is_default").notNull().default(false),
    archived: boolean("archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("treasury_accounts_org_reference_idx").on(t.organizationId, t.reference)],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id),
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    treasuryAccountId: uuid("treasury_account_id").references(() => treasuryAccounts.id, { onDelete: "set null" }),
    amount: bigint("amount", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("XOF"),
    method: text("method").notNull().default("transfer"), // transfer | cash | mobile_money | card | cheque
    date: date("date", { mode: "string" }).notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    uniqueIndex("payments_org_reference_idx").on(t.organizationId, t.reference),
    index("payments_org_date_idx").on(t.organizationId, t.date),
  ],
);

export const cashSessions = pgTable("cash_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  treasuryAccountId: uuid("treasury_account_id")
    .notNull()
    .references(() => treasuryAccounts.id, { onDelete: "cascade" }),
  reference: text("reference").notNull(),
  status: text("status").notNull().default("open"), // open | closed
  openingFloat: bigint("opening_float", { mode: "number" }).notNull().default(0),
  countedAmount: bigint("counted_amount", { mode: "number" }),
  expectedAmount: bigint("expected_amount", { mode: "number" }),
  difference: bigint("difference", { mode: "number" }),
  note: text("note"),
  openedAt: timestamp("opened_at", { withTimezone: true }).defaultNow().notNull(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  openedBy: uuid("opened_by").references(() => users.id, { onDelete: "set null" }),
  closedBy: uuid("closed_by").references(() => users.id, { onDelete: "set null" }),
});

/* -------------------------------------------------------------------------- */
/*  Journal d'activité                                                         */
/* -------------------------------------------------------------------------- */

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: uuid("entity_id"),
    reference: text("reference"),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("activity_logs_org_date_idx").on(t.organizationId, t.createdAt)],
);
