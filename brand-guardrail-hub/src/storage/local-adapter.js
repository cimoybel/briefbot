const STORAGE_KEY = "brand_guardrail_hub_state_v1";

function nowIso() {
  return new Date().toISOString();
}

export async function loadInitialSeed() {
  const res = await fetch("./src/config/default-brand.json", { cache: "no-store" });
  if (!res.ok) throw new Error("Gagal memuat default-brand.json");
  const seed = await res.json();
  seed.audit_log = seed.audit_log || [
    {
      timestamp: nowIso(),
      version: seed.config_version || 1,
      actor: "admin",
      summary: "Seed awal proyek dimuat",
      status: "init"
    }
  ];
  seed.reviews = seed.reviews || [];
  return seed;
}

export async function getState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch {
      // Fallback ke seed jika localStorage korup
    }
  }
  const seed = await loadInitialSeed();
  saveState(seed);
  return seed;
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export async function updateGuardrails(patch) {
  const state = await getState();
  const nextVersion = (state.config_version || 1) + 1;

  state.config_version = nextVersion;
  state.review_mode = patch.review_mode ?? state.review_mode;
  state.revision_limit = Number(patch.revision_limit ?? state.revision_limit ?? 2);
  state.guardrails = {
    ...state.guardrails,
    logo_types: patch.logo_types ?? state.guardrails.logo_types,
    fonts: patch.fonts ?? state.guardrails.fonts,
    colors: {
      ...state.guardrails.colors,
      ...(patch.colors || {})
    }
  };

  state.metrics = state.metrics || { users: 1, projects: 1, updates: 0, approvals: 0 };
  state.metrics.updates = (state.metrics.updates || 0) + 1;

  state.audit_log.unshift({
    timestamp: nowIso(),
    version: nextVersion,
    actor: "admin",
    summary: `Mode=${state.review_mode}; Types=[${state.guardrails.logo_types.join(", ")}]; Fonts=[${state.guardrails.fonts.map((f) => f.name).join(", ")}]`,
    status: "updated"
  });

  saveState(state);
  return state;
}

export async function recordClientFeedback(entry) {
  const state = await getState();
  state.reviews.unshift({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    timestamp: nowIso(),
    version: state.config_version,
    ...entry
  });

  if (entry.decision === "approve") {
    state.metrics.approvals = (state.metrics.approvals || 0) + 1;
  }

  state.audit_log.unshift({
    timestamp: nowIso(),
    version: state.config_version,
    actor: "client",
    summary: `${entry.decision.toUpperCase()} opsi #${entry.variant_index + 1} (${entry.logo_type} / ${entry.font})`,
    status: entry.decision
  });

  saveState(state);
  return state;
}

export function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function toCsvAuditLog(auditLog = []) {
  const escape = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const header = ["timestamp", "version", "actor", "status", "summary"].join(",");
  const rows = auditLog.map((r) =>
    [r.timestamp, r.version, r.actor, r.status, r.summary].map(escape).join(",")
  );
  return [header, ...rows].join("\n");
}
