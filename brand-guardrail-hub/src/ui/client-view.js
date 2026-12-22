import { getState, recordClientFeedback } from "../storage/local-adapter.js";

const projectTitle = document.getElementById("projectTitle");
const metaInfo = document.getElementById("metaInfo");
const monoToggle = document.getElementById("monoToggle");
const regenBtn = document.getElementById("regenBtn");
const cardsEl = document.getElementById("cards");

let currentState = null;
let variants = [];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function buildVariants(state, count = 3) {
  const types = state.guardrails?.logo_types?.length ? state.guardrails.logo_types : ["wordmark"];
  const fonts = state.guardrails?.fonts?.length ? state.guardrails.fonts : [{ name: "sans-serif" }];
  const colors = state.guardrails?.colors || {
    primary: "#4A2C1D",
    secondary: "#D99B26",
    neutral: "#F7F3EB"
  };

  const palettePool = [colors.primary, colors.secondary, colors.accent || colors.primary];

  return Array.from({ length: count }, (_, idx) => {
    const logoType =
      state.review_mode === "locked_guardrail"
        ? types[idx % types.length]
        : pick(types);
    const fontObj =
      state.review_mode === "locked_guardrail"
        ? fonts[idx % fonts.length]
        : pick(fonts);
    const color =
      state.review_mode === "locked_guardrail"
        ? palettePool[idx % palettePool.length]
        : pick(palettePool);

    return {
      index: idx,
      logo_type: logoType,
      font: fontObj.name || fontObj,
      color
    };
  });
}

function render() {
  if (!currentState) return;
  const mono = monoToggle?.checked;

  projectTitle.textContent = `Review Identitas — ${currentState.project_name || currentState.project_id}`;
  metaInfo.textContent = `Mode: ${currentState.review_mode} | Versi: v${currentState.config_version} | Batas Revisi: ${currentState.revision_limit}`;

  if (regenBtn) {
    regenBtn.disabled = currentState.review_mode === "locked_guardrail";
    regenBtn.title =
      currentState.review_mode === "locked_guardrail"
        ? "Terkunci oleh Admin (locked_guardrail)"
        : "Acak dalam batas guardrail";
  }

  cardsEl.innerHTML = "";
  variants.forEach((v) => {
    const activeColor = mono ? "#1f1f1f" : v.color;
    const card = document.createElement("article");
    card.className = "card";
    card.innerHTML = `
      <div class="preview-box" style="background:${mono ? "#ffffff" : (currentState.guardrails.colors.neutral || "#f7f3eb")};">
        <div style="text-align:center;color:${activeColor};font-family:'${v.font}',system-ui,sans-serif;">
          <div style="font-size:22px;font-weight:700;letter-spacing:0.02em;">${currentState.project_name}</div>
          <div class="small-check">${v.logo_type} • ${v.font}</div>
        </div>
      </div>
      <div class="small-check">Uji skala kecil: <strong style="font-size:11px;color:${activeColor};">${currentState.project_name}</strong></div>
      <div class="row" style="margin-top:12px;">
        <button type="button" data-action="approve" data-idx="${v.index}">Pilih Opsi</button>
        <button type="button" data-action="tweak" data-idx="${v.index}" style="background:#fff;color:#4a2c1d;">Minta Tweak</button>
      </div>
    `;
    cardsEl.appendChild(card);
  });
}

cardsEl?.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const idx = Number(btn.dataset.idx);
  const action = btn.dataset.action;
  const v = variants[idx];
  if (!v) return;

  currentState = await recordClientFeedback({
    variant_index: idx,
    logo_type: v.logo_type,
    font: v.font,
    color: v.color,
    decision: action
  });
  render();
  alert(action === "approve" ? `Opsi #${idx + 1} dicatat sebagai pilihan.` : `Permintaan tweak opsi #${idx + 1} tercatat di audit log.`);
});

monoToggle?.addEventListener("change", render);

regenBtn?.addEventListener("click", () => {
  variants = buildVariants(currentState, 3);
  render();
});

async function init() {
  currentState = await getState();
  variants = buildVariants(currentState, 3);
  render();
}

init();
