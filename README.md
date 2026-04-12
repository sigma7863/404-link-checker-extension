# Same-Site 404 Checker (Chrome Extension)

Chrome Manifest V3 extension built with Bun + TypeScript + esbuild.

## Tech Stack

- Bun (package manager + scripts)
- TypeScript
- esbuild (bundling for MV3 scripts)

## Project Structure

- `src/` TypeScript source
- `public/` static extension files (`manifest.json`, HTML, CSS)
- `dist/` build output to load in Chrome

## Setup

```bash
bun install
```

## Build

```bash
bun run build
```

## Type Check + Build

```bash
bun run check
```

## Load in Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select `dist/`

## Behavior

- No popup UI
- Click extension icon to run scan
- Scans links only from current page and same hostname
- Opens the matching URLs themselves in new tabs (defaults to 404)
- To prevent opening too many tabs at once, it opens up to 20 and shows an info tab when there are more
- Options page supports:
  - 404 / 4xx / 5xx filters
  - timeout seconds
  - exclude URL regex patterns

## Notes

- Current MVP scans only links found on the current page.
