import type { ScanData, ScanResult } from "./types";

const summaryTextEl = getRequired<HTMLParagraphElement>("summaryText");
const infoTextEl = getRequired<HTMLParagraphElement>("infoText");
const resultBodyEl = getRequired<HTMLTableSectionElement>("resultBody");

void init();

async function init(): Promise<void> {
  try {
    const params = new URLSearchParams(location.search);
    const scanId = params.get("scanId");
    if (!scanId) {
      infoTextEl.textContent = "Missing scan id.";
      return;
    }

    const key = `scan:${scanId}`;
    const stored = await chrome.storage.local.get([key]);
    const report = stored[key] as ScanData | undefined;

    if (!report) {
      infoTextEl.textContent = "Report data not found. Run scan again.";
      return;
    }

    renderSummary(report);
    renderTable(report.results || []);

    if (report.info) {
      infoTextEl.textContent = report.info;
    }

    await chrome.storage.local.remove(key);
  } catch (err) {
    infoTextEl.textContent = `Failed to load report: ${String(err)}`;
  }
}

function renderSummary(report: ScanData): void {
  const mode = formatMode(report.settings?.enabledStatus);
  const started = toLocal(report.startedAt);
  const finished = toLocal(report.finishedAt);
  const timeout = report.settings?.timeoutSec ?? "?";

  summaryTextEl.textContent = [
    `Page: ${report.pageUrl}`,
    `Status mode: ${mode}`,
    `Timeout: ${timeout}s`,
    `Scanned: ${report.stats?.scanned ?? 0}`,
    `Matched: ${report.stats?.matched ?? 0}`,
    `Started: ${started}`,
    `Finished: ${finished}`
  ].join(" | ");
}

function renderTable(rows: ScanResult[]): void {
  resultBodyEl.textContent = "";

  if (!rows.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 4;
    td.className = "empty";
    td.textContent = "No matching links found for current filter.";
    tr.appendChild(td);
    resultBodyEl.appendChild(tr);
    return;
  }

  for (const row of rows) {
    const tr = document.createElement("tr");

    const statusTd = document.createElement("td");
    const statusSpan = document.createElement("span");
    statusSpan.className = `status-code ${statusClass(row.status)}`;
    statusSpan.textContent = row.status?.toString() ?? "-";
    statusTd.appendChild(statusSpan);

    const urlTd = document.createElement("td");
    const link = document.createElement("a");
    link.href = row.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = row.url;
    urlTd.appendChild(link);

    const anchorTd = document.createElement("td");
    anchorTd.textContent = row.anchorText || "";

    const errorTd = document.createElement("td");
    errorTd.textContent = row.error || "";

    tr.append(statusTd, urlTd, anchorTd, errorTd);
    resultBodyEl.appendChild(tr);
  }
}

function statusClass(status: number | null): string {
  if (status === 404) {
    return "code-404";
  }
  if (typeof status === "number" && status >= 400 && status <= 499) {
    return "code-4xx";
  }
  if (typeof status === "number" && status >= 500 && status <= 599) {
    return "code-5xx";
  }
  return "";
}

function formatMode(enabledStatus?: {
  s404?: boolean;
  s4xx?: boolean;
  s5xx?: boolean;
}): string {
  const modes: string[] = [];
  if (enabledStatus?.s404) {
    modes.push("404");
  }
  if (enabledStatus?.s4xx) {
    modes.push("4xx");
  }
  if (enabledStatus?.s5xx) {
    modes.push("5xx");
  }
  return modes.length ? modes.join(",") : "404";
}

function toLocal(iso: string): string {
  if (!iso) {
    return "-";
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return "-";
  }
  return d.toLocaleString();
}

function getRequired<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing element: ${id}`);
  }
  return el as T;
}
