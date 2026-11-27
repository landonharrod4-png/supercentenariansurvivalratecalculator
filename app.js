// Get current YYYY-MM-DD strictly in America/New_York (Eastern Time)
function getEasternDateString() {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  return formatter.format(new Date()); // Returns "YYYY-MM-DD"
}

function getEasternClockString() {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short"
  }).format(new Date());
}

function parseUTCDate(yyyyMmDd) {
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function daysBetween(startStr, endStr) {
  const msPerDay = 86400000;
  const diff = Math.round((parseUTCDate(endStr) - parseUTCDate(startStr)) / msPerDay);
  return Math.max(0, diff);
}

// Log-space binomial PMF to prevent overflow for large n (e.g., n = 271)
const logFactCache = [0, 0];
function logFactorial(n) {
  for (let i = logFactCache.length; i <= n; i++) {
    logFactCache[i] = logFactCache[i - 1] + Math.log(i);
  }
  return logFactCache[n];
}

function binomialPMF(n, k, p) {
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  const logComb = logFactorial(n) - logFactorial(k) - logFactorial(n - k);
  const logProb = logComb + k * Math.log(p) + (n - k) * Math.log(1 - p);
  return Math.exp(logProb);
}

function formatOdds(prob) {
  if (prob <= 0) return "Impossible";
  if (prob >= 0.99995) return "1 in 1.0";
  const oneIn = 1 / prob;
  return oneIn >= 100 ? `1 in ${Math.round(oneIn).toLocaleString()}` : `1 in ${oneIn.toFixed(1)}`;
}

// DOM Elements
const presetSelect = document.getElementById("preset-select");
const targetDateInput = document.getElementById("target-date");
const annualSurvivalInput = document.getElementById("annual-survival");
const poolNInput = document.getElementById("pool-n");
const probPInput = document.getElementById("prob-p");
const targetKInput = document.getElementById("target-k");
const daysElapsedLabel = document.getElementById("days-elapsed-label");
const estDateDisplay = document.getElementById("est-date-display");
const estClock = document.getElementById("est-clock");

let currentEasternDate = getEasternDateString();

function initPresets() {
  PRESETS.forEach((preset, idx) => {
    const opt = document.createElement("option");
    opt.value = idx;
    opt.textContent = preset.label;
    presetSelect.appendChild(opt);
  });
}

function recalculatePFromDate() {
  const targetStr = targetDateInput.value;
  if (!targetStr) return;
  const days = daysBetween(currentEasternDate, targetStr);
  daysElapsedLabel.textContent = `${days.toLocaleString()} days from ${currentEasternDate}`;

  const annualRate = Math.min(99.99, Math.max(0.01, parseFloat(annualSurvivalInput.value) || 45)) / 100;
  const p = Math.pow(annualRate, days / 365);
  probPInput.value = (p * 100).toFixed(2);
  renderCalculations();
}

function renderCalculations() {
  const n = Math.min(1000, Math.max(1, parseInt(poolNInput.value, 10) || 1));
  const p = Math.min(1, Math.max(0, (parseFloat(probPInput.value) || 0) / 100));
  let k = Math.min(n, Math.max(0, parseInt(targetKInput.value, 10) || 0));
  targetKInput.max = n;

  document.querySelectorAll(".k-val").forEach(el => (el.textContent = k));

  const probs = [];
  let maxProb = -1;
  let modeK = 0;

  for (let i = 0; i <= n; i++) {
    const prob = binomialPMF(n, i, p);
    probs.push(prob);
    if (prob > maxProb) {
      maxProb = prob;
      modeK = i;
    }
  }

  const exactProb = probs[k];
  const atLeastProb = probs.slice(k).reduce((a, b) => a + b, 0);
  const atMostProb = probs.slice(0, k + 1).reduce((a, b) => a + b, 0);

  document.getElementById("stat-exact").textContent = `${(exactProb * 100).toFixed(2)}%`;
  document.getElementById("stat-exact-odds").textContent = formatOdds(exactProb);

  document.getElementById("stat-at-least").textContent = `${(atLeastProb * 100).toFixed(2)}%`;
  document.getElementById("stat-at-least-odds").textContent = formatOdds(atLeastProb);

  document.getElementById("stat-at-most").textContent = `${(atMostProb * 100).toFixed(2)}%`;
  document.getElementById("stat-at-most-odds").textContent = formatOdds(atMostProb);

  document.getElementById("stat-mode").textContent = `${modeK} (${(maxProb * 100).toFixed(2)}%)`;
  document.getElementById("stat-mean").textContent = `Expected Mean: ${(n * p).toFixed(2)}`;

  renderChart(probs, modeK, k, maxProb);
  renderTable(probs, modeK, k);
}

function renderChart(probs, modeK, selectedK, maxProb) {
  const container = document.getElementById("chart-container");
  container.innerHTML = "";

  // Trim negligible tail bars when n is large so the chart stays readable
  let startIdx = 0;
  let endIdx = probs.length - 1;
  if (probs.length > 25) {
    while (startIdx < selectedK && probs[startIdx] < 0.001) startIdx++;
    while (endIdx > selectedK && probs[endIdx] < 0.001) endIdx--;
  }

  for (let i = startIdx; i <= endIdx; i++) {
    const prob = probs[i];
    const heightPct = maxProb > 0 ? (prob / maxProb) * 100 : 0;

    const col = document.createElement("div");
    col.className = "bar-col";
    if (i === modeK) col.classList.add("is-peak");
    if (i === selectedK) col.classList.add("is-selected");

    col.innerHTML = `
      <span class="bar-pct">${prob >= 0.01 ? (prob * 100).toFixed(1) + "%" : ""}</span>
      <div class="bar-fill" style="height: ${Math.max(2, heightPct)}%"></div>
      <span class="bar-label">${i}</span>
    `;

    col.addEventListener("click", () => {
      targetKInput.value = i;
      renderCalculations();
    });

    container.appendChild(col);
  }
}

function renderTable(probs, modeK, selectedK) {
  const tbody = document.getElementById("distribution-table-body");
  tbody.innerHTML = "";

  let cumulativeAtMost = 0;
  for (let i = 0; i < probs.length; i++) {
    const prob = probs[i];
    const atLeast = 1 - cumulativeAtMost;
    cumulativeAtMost += prob;

    // Skip microscopic rows for huge n unless selected
    if (probs.length > 40 && prob < 0.0001 && i !== selectedK) continue;

    const tr = document.createElement("tr");
    if (i === selectedK) tr.classList.add("row-selected");
    if (i === modeK) tr.classList.add("row-peak");

    tr.innerHTML = `
      <td>${i}</td>
      <td>${(prob * 100).toFixed(2)}%</td>
      <td>${formatOdds(prob)}</td>
      <td>${(Math.max(0, atLeast) * 100).toFixed(2)}%</td>
      <td>${(Math.min(1, cumulativeAtMost) * 100).toFixed(2)}%</td>
    `;

    tr.addEventListener("click", () => {
      targetKInput.value = i;
      renderCalculations();
    });

    tbody.appendChild(tr);
  }
}

// Event Listeners
presetSelect.addEventListener("change", () => {
  if (presetSelect.value === "custom") return;
  const preset = PRESETS[parseInt(presetSelect.value, 10)];
  targetDateInput.value = preset.date;
  poolNInput.value = preset.n;
  targetKInput.value = preset.k;
  recalculatePFromDate();
});

targetDateInput.addEventListener("change", () => {
  presetSelect.value = "custom";
  recalculatePFromDate();
});

annualSurvivalInput.addEventListener("input", recalculatePFromDate);
poolNInput.addEventListener("input", () => {
  presetSelect.value = "custom";
  renderCalculations();
});
probPInput.addEventListener("input", () => {
  presetSelect.value = "custom";
  renderCalculations();
});
targetKInput.addEventListener("input", renderCalculations);

// Live Eastern Time Clock & Midnight Rollover Watcher
function updateEasternClockAndRollover() {
estClock.textContent = getEasternClockString();
const latestEasternDate = getEasternDateString();
estDateDisplay.textContent = latestEasternDate;
// Automatically recalculates at 12:00 AM Eastern Time
if (latestEasternDate !== currentEasternDate) {
currentEasternDate = latestEasternDate;
recalculatePFromDate();
}

// Initialize App
initPresets();
estDateDisplay.textContent = currentEasternDate;
presetSelect.value = "0";
presetSelect.dispatchEvent(new Event("change"));
updateEasternClockAndRollover();
setInterval(updateEasternClockAndRollover, 1000);
}
