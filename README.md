# PhasmaHelper

PhasmaHelper is an offline-first Tauri desktop app for Phasmophobia evidence tracking. It prefers a live catalog from the configured backend, falls back to the last valid cached catalog when offline, and still works from the bundled catalog on a fresh install.

## Requirements

- [Bun](https://bun.sh/)
- Rust toolchain
- Tauri prerequisites for your platform: [v2.tauri.app/start/prerequisites](https://v2.tauri.app/start/prerequisites/)

## Setup

Install dependencies:

```bash
bun install
```

If you want the app to fetch a live backend catalog, create a local env file from the example and point it at your API:

```bash
cp .env.example .env.local
```

Set `VITE_CATALOG_API_URL` to the backend root that serves `/catalog`, for example:

```env
VITE_CATALOG_API_URL=http://127.0.0.1:8000
```

If `VITE_CATALOG_API_URL` is omitted or the backend is unavailable, the app falls back to cache and then bundled data.

## Development

Run the desktop app in Tauri:

```bash
bun run tauri dev
```

Useful companion commands:

```bash
bun run test
bun run build
```

## Production Build

Create a frontend production build:

```bash
bun run build
```

Create the packaged desktop app:

```bash
bun run tauri build
```

The packaged app keeps working in this order:

1. Live server catalog from `VITE_CATALOG_API_URL`
2. Cached `last-valid-catalog.json` from the Tauri app data directory
3. Bundled catalog from `src/data/bundledCatalog.json`

## Notes

- Settings are stored in the Tauri app config directory as `settings.json`.
- Cached catalog data is stored in the Tauri app data directory as `last-valid-catalog.json`.
- Native detail windows reuse the configured Tauri icons from `src-tauri/icons/`.
