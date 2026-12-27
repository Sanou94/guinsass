import { getClientsLite, getProductsLite, getTaxRates } from "./common";

/** Données nécessaires à l'éditeur de devis / facture. */
export async function getEditorData(organizationId: string) {
  const [clients, products, taxRates] = await Promise.all([
    getClientsLite(organizationId),
    getProductsLite(organizationId),
    getTaxRates(organizationId),
  ]);
  const defaultRate = taxRates.find((r) => r.isDefault) ?? taxRates.find((r) => r.rateBp > 0) ?? taxRates[0];
  return {
    clients: clients.map((c) => ({
      id: c.id,
      name: c.name,
      reference: c.reference,
      currency: c.currency,
      paymentTermsDays: c.paymentTermsDays,
    })),
    products: products.map((p) => ({
      id: p.id,
      reference: p.reference,
      name: p.name,
      description: p.description,
      unit: p.unit,
      salePrice: p.salePrice,
      taxRateBp: p.taxRateBp,
      trackStock: p.trackStock,
    })),
    taxRates: taxRates.map((r) => ({ id: r.id, name: r.name, rateBp: r.rateBp })),
    defaultTaxRateBp: defaultRate?.rateBp ?? 0,
  };
}
