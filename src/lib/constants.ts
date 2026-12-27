export type CurrencyInfo = {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
};

export const CURRENCIES: Record<string, CurrencyInfo> = {
  XOF: { code: "XOF", name: "Franc CFA (UEMOA)", symbol: "FCFA", decimals: 0 },
  XAF: { code: "XAF", name: "Franc CFA (CEMAC)", symbol: "FCFA", decimals: 0 },
  GNF: { code: "GNF", name: "Franc guinéen", symbol: "GNF", decimals: 0 },
  CDF: { code: "CDF", name: "Franc congolais", symbol: "FC", decimals: 2 },
  KMF: { code: "KMF", name: "Franc comorien", symbol: "FC", decimals: 0 },
  EUR: { code: "EUR", name: "Euro", symbol: "€", decimals: 2 },
  USD: { code: "USD", name: "Dollar américain", symbol: "$", decimals: 2 },
  MAD: { code: "MAD", name: "Dirham marocain", symbol: "DH", decimals: 2 },
  GHS: { code: "GHS", name: "Cedi ghanéen", symbol: "GH₵", decimals: 2 },
  NGN: { code: "NGN", name: "Naira nigérian", symbol: "₦", decimals: 2 },
  MRU: { code: "MRU", name: "Ouguiya mauritanien", symbol: "UM", decimals: 2 },
  DZD: { code: "DZD", name: "Dinar algérien", symbol: "DA", decimals: 2 },
  TND: { code: "TND", name: "Dinar tunisien", symbol: "DT", decimals: 3 },
};

export function currencyDecimals(code: string): number {
  return CURRENCIES[code]?.decimals ?? 2;
}

export type CountryInfo = {
  code: string;
  name: string;
  currency: string;
  vatRateBp: number;
  ohada: boolean;
  flag: string;
};

export const COUNTRIES: CountryInfo[] = [
  { code: "SN", name: "Sénégal", currency: "XOF", vatRateBp: 1800, ohada: true, flag: "🇸🇳" },
  { code: "CI", name: "Côte d'Ivoire", currency: "XOF", vatRateBp: 1800, ohada: true, flag: "🇨🇮" },
  { code: "ML", name: "Mali", currency: "XOF", vatRateBp: 1800, ohada: true, flag: "🇲🇱" },
  { code: "BF", name: "Burkina Faso", currency: "XOF", vatRateBp: 1800, ohada: true, flag: "🇧🇫" },
  { code: "NE", name: "Niger", currency: "XOF", vatRateBp: 1800, ohada: true, flag: "🇳🇪" },
  { code: "TG", name: "Togo", currency: "XOF", vatRateBp: 1800, ohada: true, flag: "🇹🇬" },
  { code: "BJ", name: "Bénin", currency: "XOF", vatRateBp: 1800, ohada: true, flag: "🇧🇯" },
  { code: "GW", name: "Guinée-Bissau", currency: "XOF", vatRateBp: 1800, ohada: true, flag: "🇬🇼" },
  { code: "CM", name: "Cameroun", currency: "XAF", vatRateBp: 1925, ohada: true, flag: "🇨🇲" },
  { code: "GA", name: "Gabon", currency: "XAF", vatRateBp: 1800, ohada: true, flag: "🇬🇦" },
  { code: "CG", name: "Congo-Brazzaville", currency: "XAF", vatRateBp: 1800, ohada: true, flag: "🇨🇬" },
  { code: "CF", name: "République centrafricaine", currency: "XAF", vatRateBp: 1900, ohada: true, flag: "🇨🇫" },
  { code: "TD", name: "Tchad", currency: "XAF", vatRateBp: 1800, ohada: true, flag: "🇹🇩" },
  { code: "GQ", name: "Guinée équatoriale", currency: "XAF", vatRateBp: 1500, ohada: true, flag: "🇬🇶" },
  { code: "KM", name: "Comores", currency: "KMF", vatRateBp: 1000, ohada: true, flag: "🇰🇲" },
  { code: "CD", name: "RD Congo", currency: "CDF", vatRateBp: 1600, ohada: true, flag: "🇨🇩" },
  { code: "GN", name: "Guinée", currency: "GNF", vatRateBp: 1800, ohada: false, flag: "🇬🇳" },
  { code: "MA", name: "Maroc", currency: "MAD", vatRateBp: 2000, ohada: false, flag: "🇲🇦" },
  { code: "GH", name: "Ghana", currency: "GHS", vatRateBp: 1500, ohada: false, flag: "🇬🇭" },
];

export function countryByCode(code: string | null | undefined): CountryInfo | undefined {
  return COUNTRIES.find((c) => c.code === code);
}

/* -------------------------------------------------------------------------- */
/*  Documents & références automatiques                                        */
/* -------------------------------------------------------------------------- */

export type DocType =
  | "client"
  | "product"
  | "warehouse"
  | "quote"
  | "invoice"
  | "proforma"
  | "ticket"
  | "credit_note"
  | "payment"
  | "expense"
  | "treasury_bank"
  | "treasury_cash"
  | "treasury_mobile"
  | "stock_movement"
  | "stock_transfer"
  | "inventory"
  | "cash_session"
  | "purchase_invoice"
  | "supplier_payment";

export type DocTypeConfig = {
  label: string;
  prefix: string;
  separator: string;
  padding: number;
  resetPolicy: "yearly" | "never";
  includeYear: boolean;
  includeMonth: boolean;
};

export const DOC_TYPES: Record<DocType, DocTypeConfig> = {
  client: { label: "Client", prefix: "CLI", separator: "-", padding: 4, resetPolicy: "never", includeYear: false, includeMonth: false },
  product: { label: "Article / Produit", prefix: "ART", separator: "-", padding: 4, resetPolicy: "never", includeYear: false, includeMonth: false },
  warehouse: { label: "Dépôt", prefix: "DEP", separator: "-", padding: 2, resetPolicy: "never", includeYear: false, includeMonth: false },
  quote: { label: "Devis", prefix: "DEV", separator: "-", padding: 4, resetPolicy: "yearly", includeYear: true, includeMonth: false },
  invoice: { label: "Facture", prefix: "FAC", separator: "-", padding: 4, resetPolicy: "yearly", includeYear: true, includeMonth: false },
  proforma: { label: "Facture pro forma", prefix: "PRO", separator: "-", padding: 4, resetPolicy: "yearly", includeYear: true, includeMonth: false },
  ticket: { label: "Ticket de caisse", prefix: "TCK", separator: "-", padding: 5, resetPolicy: "yearly", includeYear: true, includeMonth: false },
  credit_note: { label: "Avoir", prefix: "AV", separator: "-", padding: 4, resetPolicy: "yearly", includeYear: true, includeMonth: false },
  payment: { label: "Règlement", prefix: "REG", separator: "-", padding: 4, resetPolicy: "yearly", includeYear: true, includeMonth: false },
  expense: { label: "Dépense", prefix: "DPC", separator: "-", padding: 4, resetPolicy: "yearly", includeYear: true, includeMonth: false },
  treasury_bank: { label: "Compte bancaire", prefix: "BQ", separator: "-", padding: 2, resetPolicy: "never", includeYear: false, includeMonth: false },
  treasury_cash: { label: "Caisse", prefix: "CAI", separator: "-", padding: 2, resetPolicy: "never", includeYear: false, includeMonth: false },
  treasury_mobile: { label: "Compte Mobile Money", prefix: "MM", separator: "-", padding: 2, resetPolicy: "never", includeYear: false, includeMonth: false },
  stock_movement: { label: "Mouvement de stock", prefix: "MVT", separator: "-", padding: 6, resetPolicy: "yearly", includeYear: true, includeMonth: false },
  stock_transfer: { label: "Transfert de stock", prefix: "TRF", separator: "-", padding: 4, resetPolicy: "yearly", includeYear: true, includeMonth: false },
  inventory: { label: "Inventaire", prefix: "INV", separator: "-", padding: 4, resetPolicy: "yearly", includeYear: true, includeMonth: false },
  cash_session: { label: "Session de caisse", prefix: "CS", separator: "-", padding: 4, resetPolicy: "yearly", includeYear: true, includeMonth: false },
  purchase_invoice: { label: "Facture fournisseur", prefix: "FAC", separator: "-", padding: 4, resetPolicy: "yearly", includeYear: true, includeMonth: false },
  supplier_payment: { label: "Paiement fournisseur", prefix: "REG", separator: "-", padding: 4, resetPolicy: "yearly", includeYear: true, includeMonth: false },
};

export const PAYMENT_METHODS: Record<string, string> = {
  transfer: "Virement",
  cash: "Espèces",
  mobile_money: "Mobile Money",
  card: "Carte bancaire",
  cheque: "Chèque",
};

export const INVOICE_TYPE_LABELS: Record<string, string> = {
  invoice: "Facture",
  proforma: "Pro forma",
  credit_note: "Avoir",
};

export const CLIENT_TYPES: Record<string, string> = {
  company: "Entreprise",
  individual: "Particulier",
};

export const PRODUCT_TYPES: Record<string, string> = {
  service: "Service",
  stockable: "Bien stockable",
  consumable: "Consommable",
};

export const STOCK_MOVEMENT_LABELS: Record<string, string> = {
  in: "Entrée",
  out: "Sortie",
  adjustment: "Ajustement",
  inventory: "Inventaire",
  transfer_in: "Transfert entrant",
  transfer_out: "Transfert sortant",
};

export const ROLE_LABELS: Record<string, string> = {
  owner: "Propriétaire",
  admin: "Administrateur",
  member: "Membre",
  accountant: "Comptable",
  cashier: "Caissier",
  supervisor: "Superviseur",
  stockkeeper: "Magasinier",
};

export const TREASURY_TYPE_LABELS: Record<string, string> = {
  bank: "Banque",
  cash: "Caisse",
  mobile_money: "Mobile Money",
};
