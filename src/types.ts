export type EnabledStatus = {
  s404: boolean;
  s4xx: boolean;
  s5xx: boolean;
};

export type Settings = {
  enabledStatus: EnabledStatus;
  timeoutSec: number;
  excludeRegexList: string[];
};

export type LinkCandidate = {
  url: string;
  anchorText: string;
};

export type ScanResult = {
  url: string;
  status: number | null;
  sourcePage: string;
  anchorText: string;
  checkedAt: string;
  error: string;
};

export type ScanStats = {
  scanned: number;
  matched: number;
  errors: number;
};

export type ScanData = {
  id: string;
  pageUrl: string;
  pageHost: string;
  startedAt: string;
  finishedAt: string;
  settings: Settings;
  stats: ScanStats;
  results: ScanResult[];
  info?: string;
  error?: string;
};

export type CollectLinksRequest = {
  type: "COLLECT_LINKS";
  pageUrl: string;
  pageHost: string;
  excludeRegexList: string[];
};

export type CollectLinksResponse = {
  links: LinkCandidate[];
};
