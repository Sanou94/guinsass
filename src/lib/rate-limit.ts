import { headers } from "next/headers";

type Bucket = { count: number; resetAt: number };

/**
 * Limiteur de débit à fenêtre fixe, stocké en mémoire du processus.
 *
 * Suffisant pour un déploiement mono-instance (PGlite). Pour un déploiement
 * multi-instances / serverless, remplacer `store()` par un backend partagé
 * (Redis / Upstash) afin que le compteur soit commun à toutes les instances.
 */
const globalStore = globalThis as unknown as { __guinsassRateLimit?: Map<string, Bucket> };

function store(): Map<string, Bucket> {
  return (globalStore.__guinsassRateLimit ??= new Map());
}

export type RateLimitResult = { allowed: boolean; retryAfterSeconds: number };

/** Incrémente le compteur `key` et indique si l'action reste autorisée. */
export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const map = store();
  if (map.size > 10_000) {
    for (const [k, bucket] of map) {
      if (bucket.resetAt <= now) map.delete(k);
    }
  }
  const bucket = map.get(key);
  if (!bucket || bucket.resetAt <= now) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

/** Réinitialise un compteur (par exemple après une connexion réussie). */
export function resetRateLimit(key: string): void {
  store().delete(key);
}

export function rateLimitMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Trop de tentatives. Réessayez dans ${minutes} minute${minutes > 1 ? "s" : ""}.`;
}

/**
 * IP de l'appelant. `x-forwarded-for` n'est digne de confiance que derrière un
 * reverse proxy maîtrisé (Vercel, Nginx, Caddy...) ; en accès direct, la valeur
 * est fournie par le client et le limiteur par compte reste la vraie barrière.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || h.get("x-real-ip")?.trim() || "local";
}
