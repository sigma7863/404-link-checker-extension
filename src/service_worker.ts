import type {
  CollectLinksRequest,
  CollectLinksResponse,
  EnabledStatus,
  LinkCandidate,
  Settings
} from "./types";

const DEFAULT_SETTINGS: Settings = {
  enabledStatus: {
    s404: true,
    s4xx: false,
    s5xx: false
  },
  timeoutSec: 8,
  excludeRegexList: []
};

const MAX_CONCURRENCY = 5;
const MAX_OPEN_TABS = 20;

chrome.action.onClicked.addListener(async (tab) => {
  const pageUrl = tab.url ?? "";

  if (!isHttpUrl(pageUrl)) {
    await openInfoTab("This extension only works on http/https pages.");
    return;
  }

  if (typeof tab.id !== "number") {
    await openInfoTab("Tab id is unavailable for this page.");
    return;
  }

  const settings = await loadSettings();
  const pageHost = new URL(pageUrl).hostname;

  let links: LinkCandidate[] = [];
  try {
    links = await collectLinks(tab.id, pageUrl, pageHost, settings.excludeRegexList);
  } catch (error) {
    await openInfoTab(`Could not read links from this page. (${String(error)})`);
    return;
  }

  const checked = await mapWithConcurrency(links, MAX_CONCURRENCY, (link) =>
    checkUrl(link, settings.timeoutSec)
  );

  const matchedUrls = checked
    .filter((item) => statusMatches(item.status, settings.enabledStatus))
    .map((item) => item.url);

  if (matchedUrls.length === 0) {
    await openInfoTab("No matching links found.");
    return;
  }

  const openTargets = matchedUrls.slice(0, MAX_OPEN_TABS);
  for (let i = 0; i < openTargets.length; i += 1) {
    await chrome.tabs.create({
      url: openTargets[i],
      active: i === 0
    });
  }

  if (matchedUrls.length > MAX_OPEN_TABS) {
    await openInfoTab(
      `Opened ${MAX_OPEN_TABS} tabs out of ${matchedUrls.length} matches to avoid tab explosion.`
    );
  }
});

function isHttpUrl(raw: string): boolean {
  return /^https?:\/\//i.test(raw);
}

async function collectLinks(
  tabId: number,
  pageUrl: string,
  pageHost: string,
  excludeRegexList: string[]
): Promise<LinkCandidate[]> {
  const req: CollectLinksRequest = {
    type: "COLLECT_LINKS",
    pageUrl,
    pageHost,
    excludeRegexList
  };

  try {
    const collected = (await chrome.tabs.sendMessage(tabId, req)) as CollectLinksResponse;
    return Array.isArray(collected?.links) ? collected.links : [];
  } catch (firstError) {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content_script.js"]
    });

    try {
      const collected = (await chrome.tabs.sendMessage(tabId, req)) as CollectLinksResponse;
      return Array.isArray(collected?.links) ? collected.links : [];
    } catch (secondError) {
      throw new Error(
        `Could not establish content-script connection. First: ${String(firstError)} / Second: ${String(secondError)}`
      );
    }
  }
}

async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.sync.get(["settings"]);
  return sanitizeSettings(stored.settings);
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

function statusMatches(status: number | null, enabledStatus: EnabledStatus): boolean {
  if (typeof status !== "number") {
    return false;
  }

  if (status === 404 && enabledStatus.s404) {
    return true;
  }

  if (status >= 400 && status <= 499 && enabledStatus.s4xx) {
    return true;
  }

  if (status >= 500 && status <= 599 && enabledStatus.s5xx) {
    return true;
  }

  return false;
}

async function checkUrl(link: LinkCandidate, timeoutSec: number): Promise<{
  url: string;
  status: number | null;
  error: string;
}> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutSec * 1000);

  try {
    let response = await fetch(link.url, {
      method: "HEAD",
      redirect: "follow",
      cache: "no-store",
      signal: controller.signal
    });

    if (response.status === 405 || response.status === 501) {
      response = await fetch(link.url, {
        method: "GET",
        redirect: "follow",
        cache: "no-store",
        signal: controller.signal
      });
    }

    return {
      url: link.url,
      status: response.status,
      error: ""
    };
  } catch (error) {
    return {
      url: link.url,
      status: null,
      error: error instanceof Error && error.name === "AbortError" ? "timeout" : String(error)
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  task: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const output = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker() {
    while (true) {
      const idx = nextIndex;
      nextIndex += 1;
      if (idx >= items.length) {
        break;
      }
      output[idx] = await task(items[idx], idx);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return output;
}

async function openInfoTab(message: string): Promise<void> {
  const html = `<!doctype html><html><body style="font-family:-apple-system,Segoe UI,sans-serif;padding:20px"><h2>Same-Site 404 Checker</h2><p>${escapeHtml(message)}</p></body></html>`;
  const url = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
  await chrome.tabs.create({ url });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
