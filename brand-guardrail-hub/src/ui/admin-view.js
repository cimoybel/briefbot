import {
  getState,
  updateGuardrails,
  downloadFile,
  toCsvAuditLog
} from "../storage/local-adapter.js";

const kpiUsers = document.getElementById("kpiUsers");
const kpiProjects = document.getElementById("kpiProjects");
const kpiUpdates = document.getElementById("kpiUpdates");
const kpiApprovals = document.getElementById("kpiApprovals");
const auditBody = document.getElementById("auditBody");
const configForm = document.getElementById("configForm");

const saveConfigBtn = document.getElementById("saveConfigBtn");
const exportJsonBtn = document.getElementById("exportJsonBtn");
const exportCsvLogBtn = document.getElementById("exportCsvLogBtn");

let state = null;

function parseCsvList(str) {
  return String(str || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function hydrateForm(s) {
  if (!configForm || !s?.guardrails) return;
  configForm.elements.logo_types.value = (s.guardrails.logo_types || []).join(", ");
  configForm.elements.fonts.value = (s.guardrails.fonts || []).map((f) => f.name || f).join(", ");
  configForm.elements.review_mode.value = s.review_mode || "controlled_random";
  configForm.elements.primary.value = s.guardrails.colors?.primary || "#4A2C1D";
  configForm.elements.secondary.value = s.guardrails.colors?.secondary || "#D99B26";
  configForm.elements.revision_limit.value = s.revision_limit ?? 2;
}

function renderDashboard(s) {
  const m = s.metrics || {};
  kpiUsers.textContent = m.users ?? 0;
  kpiProjects.textContent = m.projects ?? 0;
  kpiUpdates.textContent = m.updates ?? 0;
  kpiApprovals.textContent = m.approvals ?? 0;

  auditBody.innerHTML = "";
  (s.audit_log || []).forEach((row) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${new Date(row.timestamp).toLocaleString("id-ID")}</td>
      <td>v${row.version}</td>
      <td>${row.summary}</td>
      <td>${row.status}</td>
    `;
    auditBody.appendChild(tr);
  });
}

saveConfigBtn?.addEventListener("click", async () => {
  const fd = new FormData(configForm);
  const logoTypes = parseCsvList(fd.get("logo_types"));
  const fontNames = parseCsvList(fd.get("fonts"));

  state = await updateGuardrails({
    logo_types: logoTypes.length ? logoTypes : ["wordmark"],
    fonts: (fontNames.length ? fontNames : ["Plus Jakarta Sans"]).map((name, i) => ({
      name,
      role: i === 0 ? "display" : "body"
    })),
    review_mode: fd.get("review_mode"),
    revision_limit: Number(fd.get("revision_limit") || 2),
    colors: {
      primary: fd.get("primary"),
      secondary: fd.get("secondary")
    }
  });

  renderDashboard(state);
  alert(`Guardrail tersimpan sebagai v${state.config_version}.`);
});

exportJsonBtn?.addEventListener("click", () => {
  if (!state) return;
  downloadFile(
    `${state.project_id || "brand"}-v${state.config_version}.json`,
    JSON.stringify(state, null, 2),
    "application/json"
  );
});

exportCsvLogBtn?.addEventListener("click", () => {
  if (!state) return;
  downloadFile(
    `${state.project_id || "brand"}-audit-log.csv`,
    toCsvAuditLog(state.audit_log),
    "text/csv;charset=utf-8"
  );
});

async function init() {
  state = await getState();
  hydrateForm(state);
  renderDashboard(state);
}

init();
