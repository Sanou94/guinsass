import type { ActionResult } from "./action-types";

/**
 * Matrice de permissions (RBAC).
 *
 * Le contrôle est fait côté serveur dans chaque Server Action via
 * `requireAuth()` + `can(role, permission)`. Les pages ne s'en servent que
 * pour masquer les boutons inutiles : la sécurité ne repose jamais sur l'UI.
 */
export const PERMISSIONS = [
  "settings:manage", // entreprise, TVA, numérotation, équipe
  "clients:manage", // créer / modifier un client
  "products:manage", // créer / modifier un article
  "sales:manage", // devis, factures, émission, conversion, statuts
  "payments:record", // encaissements sur facture
  "stock:manage", // dépôts, entrées / sorties / inventaires
  "cash:operate", // ouvrir / clôturer une caisse, ventes comptoir (POS)
  "cash:close_any", // clôturer la session ouverte par un autre utilisateur
  "treasury:manage", // créer un compte de trésorerie et son solde d'ouverture
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<string, readonly Permission[]> = {
  owner: PERMISSIONS,
  admin: PERMISSIONS,
  supervisor: [
    "clients:manage",
    "products:manage",
    "sales:manage",
    "payments:record",
    "stock:manage",
    "cash:operate",
    "cash:close_any",
  ],
  member: ["clients:manage", "products:manage", "sales:manage", "payments:record", "stock:manage", "cash:operate"],
  accountant: ["clients:manage", "sales:manage", "payments:record"],
  cashier: ["payments:record", "cash:operate"],
  stockkeeper: ["products:manage", "stock:manage"],
};

export function can(role: string | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function permissionsFor(role: string | null | undefined): Permission[] {
  if (!role) return [];
  return [...(ROLE_PERMISSIONS[role] ?? [])];
}

/** Réponse standard lorsqu'un utilisateur authentifié n'a pas la permission requise. */
export const FORBIDDEN: ActionResult = {
  ok: false,
  error: "Accès refusé : votre rôle ne vous permet pas d'effectuer cette action.",
};
