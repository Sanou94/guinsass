/**
 * Erreur métier : son message est rédigé pour l'utilisateur final et peut être
 * renvoyé tel quel par les Server Actions.
 */
export class AppError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AppError";
  }
}

/**
 * Transforme une erreur quelconque en message affichable au client.
 *
 * Seules les erreurs métier (`AppError`) sont exposées. Toute autre erreur
 * (SQL, erreur réseau, bug...) est journalisée côté serveur et remplacée par
 * `fallback` afin de ne jamais divulguer de détails internes.
 */
export function userMessage(error: unknown, fallback: string, context?: string): string {
  if (error instanceof AppError) return error.message;
  console.error(context ? `[${context}]` : "[server-action]", error);
  return fallback;
}
