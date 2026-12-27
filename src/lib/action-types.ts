export type ActionResult =
  | { ok: true; id?: string; reference?: string; message?: string }
  | { ok: false; error: string };

export type ClientInput = {
  id?: string;
  type: "company" | "individual";
  name: string;
  contactName?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  countryCode?: string;
  taxId?: string;
  tradeRegister?: string;
  currency: string;
  paymentTermsDays: number;
  creditLimit: number; // unité mineure de la devise du client
  notes?: string;
};

export type ProductInput = {
  id?: string;
  name: string;
  description?: string;
  type: "service" | "stockable" | "consumable";
  unit: string;
  salePrice: number; // unité mineure
  costPrice: number; // unité mineure
  taxRateBp: number;
  trackStock: boolean;
  reorderPoint: number;
  barcode?: string;
};

export type DocLinePayload = {
  productId: string | null;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  taxRateBp: number;
  discountPercent: number;
};

export type SaveQuotePayload = {
  id?: string;
  clientId: string;
  issueDate: string;
  validUntil?: string;
  currency: string;
  clientReference?: string;
  notes?: string;
  terms?: string;
  lines: DocLinePayload[];
};

export type SaveInvoicePayload = {
  id?: string;
  clientId: string;
  issueDate: string;
  dueDate?: string;
  currency: string;
  clientReference?: string;
  notes?: string;
  terms?: string;
  lines: DocLinePayload[];
};

export type PaymentPayload = {
  invoiceId: string;
  amount: number;
  method: string;
  treasuryAccountId?: string | null;
  date: string;
  note?: string;
};

export type StockMovementPayload = {
  productId: string;
  warehouseId: string;
  type: "in" | "out" | "adjustment";
  quantity: number; // delta pour in/out ; quantité comptée absolue pour adjustment
  unitCost?: number; // unité mineure
  reason?: string;
  note?: string;
};

export type WarehouseInput = {
  name: string;
  address?: string;
};

export type TreasuryAccountInput = {
  name: string;
  type: "bank" | "cash" | "mobile_money";
  bankName?: string;
  accountNumber?: string;
  currency: string;
  openingBalance: number; // unité mineure
  openingDate?: string;
};

export type OrganizationInput = {
  name: string;
  legalForm?: string;
  taxId?: string;
  tradeRegister?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  countryCode: string;
};

export type TaxRateInput = {
  name: string;
  ratePercent: number;
  isDefault: boolean;
};

export type NumberingInput = {
  docType: string;
  prefix: string;
  separator: string;
  padding: number;
  resetPolicy: "yearly" | "never";
  includeYear: boolean;
  includeMonth: boolean;
};

export type PosSalePayload = {
  sessionId: string;
  clientId?: string | null;
  lines: Array<{ productId: string; quantity: number }>;
  paymentMethod: "cash" | "mobile_money" | "card";
  amountReceived: number;
};
