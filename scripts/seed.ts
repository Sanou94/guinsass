import { ensureDemoAccount, DEMO_EMAIL, resetDemoData } from "../src/lib/demo";

const shouldReset = process.argv.includes("--reset");

async function main() {
  if (shouldReset) {
    await resetDemoData();
  } else {
    await ensureDemoAccount();
  }
  console.log(`✅ Compte de démonstration prêt : ${DEMO_EMAIL} / demo1234`);
  process.exit(0);
}

main().catch((error) => {
  console.error("❌ Seed échoué :", error);
  process.exit(1);
});
