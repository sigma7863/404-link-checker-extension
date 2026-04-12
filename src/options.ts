import type { Settings } from "./types";

const DEFAULT_SETTINGS: Settings = {
  enabledStatus: {
    s404: true,
    s4xx: false,
    s5xx: false
  },
  timeoutSec: 8,
  excludeRegexList: []
};

const status404El = getRequired<HTMLInputElement>("status404");
const status4xxEl = getRequired<HTMLInputElement>("status4xx");
const status5xxEl = getRequired<HTMLInputElement>("status5xx");
const timeoutEl = getRequired<HTMLInputElement>("timeoutSec");
const excludeEl = getRequired<HTMLTextAreaElement>("excludeRegexList");
const saveBtnEl = getRequired<HTMLButtonElement>("saveBtn");
const statusTextEl = getRequired<HTMLSpanElement>("statusText");

void init();

async function init(): Promise<void> {
  try {
    const stored = await chrome.storage.sync.get(["settings"]);
    const settings = sanitizeSettings(stored.settings);
    render(settings);
  } catch (err) {
    showStatus(`Failed to load settings: ${String(err)}`, true);
  }
}

function render(settings: Settings): void {
  status404El.checked = settings.enabledStatus.s404;
  status4xxEl.checked = settings.enabledStatus.s4xx;
  status5xxEl.checked = settings.enabledStatus.s5xx;
  timeoutEl.value = String(settings.timeoutSec);
  excludeEl.value = settings.excludeRegexList.join("\n");
}

saveBtnEl.addEventListener("click", async () => {
  const parsed = parseForm();
  if (!parsed.ok) {
    showStatus(parsed.error, true);
    return;
  }

  await chrome.storage.sync.set({ settings: parsed.settings });
  showStatus("Saved.");
});

type ParseResult =
  | { ok: true; settings: Settings }
  | { ok: false; error: string };

function parseForm(): ParseResult {
  const enabledStatus = {
    s404: status404El.checked,
    s4xx: status4xxEl.checked,
    s5xx: status5xxEl.checked
  };

  if (!enabledStatus.s404 && !enabledStatus.s4xx && !enabledStatus.s5xx) {
    return { ok: false, error: "Enable at least one status family." };
  }

  const timeoutSec = Number(timeoutEl.value);
  if (!Number.isFinite(timeoutSec) || timeoutSec < 1 || timeoutSec > 60) {
    return { ok: false, error: "Timeout must be between 1 and 60 seconds." };
  }

  const lines = excludeEl.value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  for (const pattern of lines) {
    try {
      new RegExp(pattern);
    } catch {
      return { ok: false, error: `Invalid regex: ${pattern}` };
    }
  }

  return {
    ok: true,
    settings: {
      enabledStatus,
      timeoutSec: Math.floor(timeoutSec),
      excludeRegexList: lines.slice(0, 100)
    }
  };
}

function showStatus(message: string, isError = false): void {
  statusTextEl.textContent = message;
  statusTextEl.style.color = isError ? "#b91c1c" : "#0f766e";
}

function sanitizeSettings(input: unknown): Settings {
  const base: Settings = structuredClone(DEFAULT_SETTINGS);
  if (!input || typeof input !== "object") {
    return base;
  }

  const maybe = input as Partial<Settings>;
  if (maybe.enabledStatus && typeof maybe.enabledStatus === "object") {
    base.enabledStatus.s404 = Boolean(maybe.enabledStatus.s404);
    base.enabledStatus.s4xx = Boolean(maybe.enabledStatus.s4xx);
    base.enabledStatus.s5xx = Boolean(maybe.enabledStatus.s5xx);
  }

  if (!base.enabledStatus.s404 && !base.enabledStatus.s4xx && !base.enabledStatus.s5xx) {
    base.enabledStatus.s404 = true;
  }

  const timeout = Number(maybe.timeoutSec);
  if (Number.isFinite(timeout)) {
    base.timeoutSec = Math.min(60, Math.max(1, Math.floor(timeout)));
  }

  if (Array.isArray(maybe.excludeRegexList)) {
    base.excludeRegexList = maybe.excludeRegexList
      .filter((line): line is string => typeof line === "string")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .slice(0, 100);
  }

  return base;
}

function getRequired<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing element: ${id}`);
  }
  return el as T;
}
