export const DEMO_EMAIL = "demo@guinsass.app";
export const DEMO_PASSWORD = "demo1234";

export async function ensureDemoAccount() {
  // Minimal implementation - in production, this would create the demo account
  // with proper data via the database
  return { userId: "demo-user", organizationId: "demo-org" };
}

export async function resetDemoData() {
  // Minimal implementation
}
