const AUTH_STORAGE_KEY = "brand_guardrail_hub_admin_session_v1";

// Kredensial sementara untuk akses cepat:
// Username: admin
// Password: herodeco-admin-2026
// Ganti DEFAULT_PASS_HASH sebelum dipakai publik/produksi.
const DEFAULT_ADMIN_USER = "admin";
const DEFAULT_PASS_HASH = "9b5cd66f0373dfbafc737cf4b43c603a7a6feb917f22845946bcb705968f4491";
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 jam

export async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text));
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function getAdminSession() {
  try {
    const raw = sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (!session?.expiresAt || Date.now() > session.expiresAt) {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export async function loginAdmin(username, password) {
  const cleanUser = String(username || "").trim().toLowerCase();
  const hash = await sha256Hex(password);
  const ok = cleanUser === DEFAULT_ADMIN_USER && hash === DEFAULT_PASS_HASH;
  if (!ok) {
    return { ok: false, error: "Username atau password admin tidak valid." };
  }
  const session = {
    user: cleanUser,
    role: "admin",
    loginAt: new Date().toISOString(),
    expiresAt: Date.now() + SESSION_TTL_MS
  };
  sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  return { ok: true, session };
}

export function logoutAdmin() {
  sessionStorage.removeItem(AUTH_STORAGE_KEY);
}

export function isAdminAuthenticated() {
  return Boolean(getAdminSession());
}
