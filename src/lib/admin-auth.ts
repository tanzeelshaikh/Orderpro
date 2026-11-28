// Admin login helpers. Uses Web Crypto so it works in both the proxy and route handlers.
export const ADMIN_COOKIE = "orderpro_admin";
export const ADMIN_SESSION_SECONDS = 60 * 60 * 24 * 30; // 30 days

const encoder = new TextEncoder();

export function isAdminAuthEnabled(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD);
}

function signingSecret(): string {
  return process.env.ADMIN_SECRET || process.env.ADMIN_PASSWORD || "";
}

async function hmacHex(message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(signingSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function passwordMatches(input: string): Promise<boolean> {
  const expected = process.env.ADMIN_PASSWORD ?? "";
  if (!expected) return false;
  const [a, b] = await Promise.all([
    hmacHex(`pw:${input}`),
    hmacHex(`pw:${expected}`),
  ]);
  return safeEqual(a, b);
}

export async function createAdminToken(): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + ADMIN_SESSION_SECONDS;
  return `${exp}.${await hmacHex(`session:${exp}`)}`;
}

export async function verifyAdminToken(
  token: string | null | undefined
): Promise<boolean> {
  if (!token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig) return false;
  if (!Number.isFinite(Number(exp)) || Number(exp) < Date.now() / 1000) {
    return false;
  }
  return safeEqual(sig, await hmacHex(`session:${exp}`));
}
