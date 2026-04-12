import type { CollectLinksRequest, CollectLinksResponse, LinkCandidate } from "./types";

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  const req = message as Partial<CollectLinksRequest>;
  if (req?.type !== "COLLECT_LINKS" || !req.pageHost) {
    return;
  }

  const linkMap = new Map<string, LinkCandidate>();
  const regexes = compileRegexes(req.excludeRegexList ?? []);
  const anchors = document.querySelectorAll<HTMLAnchorElement>("a[href]");

  for (const anchor of anchors) {
    const href = anchor.getAttribute("href") ?? "";
    const abs = toAbsoluteUrl(href, document.baseURI);
    if (!abs || !isHttpUrl(abs)) {
      continue;
    }

    const urlObj = new URL(abs);
    if (urlObj.hostname !== req.pageHost) {
      continue;
    }

    if (matchesAnyRegex(abs, regexes)) {
      continue;
    }

    const normalized = normalizeForScan(abs);
    if (!normalized || linkMap.has(normalized)) {
      continue;
    }

    linkMap.set(normalized, {
      url: normalized,
      anchorText: (anchor.textContent ?? "").trim().slice(0, 200)
    });
  }

  const response: CollectLinksResponse = { links: Array.from(linkMap.values()) };
  sendResponse(response);
  return true;
});

function toAbsoluteUrl(href: string, base: string): string {
  try {
    return new URL(href, base).toString();
  } catch {
    return "";
  }
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

function normalizeForScan(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    url.hash = "";
    return url.toString();
  } catch {
    return "";
  }
}

function compileRegexes(lines: string[]): RegExp[] {
  const out: RegExp[] = [];
  for (const line of lines) {
    try {
      out.push(new RegExp(line));
    } catch {
      // Ignore invalid patterns at runtime; options page validates on save.
    }
  }
  return out;
}

function matchesAnyRegex(text: string, regexes: RegExp[]): boolean {
  for (const rx of regexes) {
    if (rx.test(text)) {
      return true;
    }
  }
  return false;
}
