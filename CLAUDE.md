# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build commands

```bash
npm run dev          # esbuild in watch mode (inline sourcemaps, no minification)
npm run build        # one-shot production build (minified, no sourcemaps)
npm run build:vault  # production build then deploy to test-vault
npm run deploy       # copy built files to test-vault (requires a prior build)
npm test             # run the Vitest suite once
npm run test:watch   # Vitest in watch mode
```

`index.js` is the entry point; esbuild bundles it to `main.js`. `obsidian` is an external peer dependency — it is not installed locally and must never be imported from `node_modules`.

## Deploying to the test vault

`test-vault/` is a real Obsidian vault at the repo root used for manual testing. `scripts/deploy.mjs` copies `main.js`, `manifest.json`, `styles.css`, and `bg.mp4` into `test-vault/.obsidian/plugins/vaultguard/`. Run `npm run build:vault` before opening Obsidian; during active development, run `npm run dev` in one terminal and `npm run deploy` after each change.

## Automated tests

Tests live in `tests/` and run under Vitest against Node's built-in Web Crypto API (no browser or Obsidian required):

- `tests/crypto.test.js` — unit tests for `src/crypto.js`: buffer encoding, key derivation, encrypt/decrypt round-trips, wrong-key and corrupt-ciphertext rejection.
- `tests/state-machine.test.js` — integration tests for `VaultGuardPlugin`: all 6 branches of the `loadPluginData()` tamper-detection state machine, plus `unlock()` with correct password, wrong password, and missing sentinel.

Supporting files: `__mocks__/obsidian.js` stubs all Obsidian classes; `tests/setup.js` provides `window.localStorage` as a Node global; `vitest.config.mjs` aliases `obsidian` to the mock and sets the Node environment.

The crypto utilities were extracted from `index.js` into `src/crypto.js` specifically to make them testable without the Obsidian runtime. Always add tests there for new crypto logic.

## Architecture

Everything lives in `index.js` (all plugin logic) and `styles.css`. Crypto primitives are in `src/crypto.js`.

### Plugin class (`VaultGuardPlugin`)

Extends `obsidian.Plugin`. Maintains a `state` object with four fields:

- `phase` — the core state machine: `SETUP | LOCKED | UNLOCKED | PROCESSING | TAMPERED`
- `encryptionKey` — the in-memory `CryptoKey`; present only while `UNLOCKED`
- `settings` — merged from `DEFAULT_SETTINGS` + persisted `visualPrefs`
- `isProcessing` — guards the idle timer during bulk note operations

### Tamper detection (triple-store)

VaultGuard writes three independent records on every successful unlock to detect credential swaps:

1. **`data.json`** — Obsidian plugin data (`salt` + `encryptedSettings` + `visualPrefs`)
2. **localStorage** — vault-scoped key (`locksidian_v1_guard_<vaultId>`) mirrors the salt
3. **Sentinel file** — `<plugin-dir>/locksidian-guard.json` stores an HMAC of the derived key

`loadPluginData()` cross-checks all three on startup. Mismatches set phase to `TAMPERED`, which renders a stripped-down password panel (no user visual prefs) and recovers on the next correct unlock.

### Note encryption

Files are encrypted as `VAULTGUARD_ENCRYPTED_V1::<base64(12-byte IV + AES-GCM ciphertext)>`. Encryption/decryption runs in batches of 20 (`NOTE_PROCESSING_BATCH_SIZE`) via `Promise.allSettled` so a single failure does not abort the batch. The key derivation uses PBKDF2 with SHA-256 and 250,000 iterations.

### Lock screen UI

The lock screen is injected directly into `document.body` at `z-index: 10000`. On startup it shows immediately as a plain dark screen (`showLockScreenImmediately`), then is enhanced with full UI once the Obsidian workspace is ready (`enhanceLockScreen`).

Widgets are data-driven via `WIDGET_REGISTRY` at the top of `index.js`. Each entry has an `id`, `label`, optional `isEnabled(visual)` gate, and a `render(plugin)` function returning an `HTMLElement`. To add a new lockscreen widget, push a new descriptor to `WIDGET_REGISTRY` and add a settings toggle in `VaultGuardSettingsTab`.

The layout uses a master-stack tiling grid: the first enabled widget fills the left (master) pane; remaining widgets stack on the right.

### Settings

`VaultGuardSettingsTab.display()` renders one of three views based on phase: initial password setup (`SETUP`), a locked message, or the full settings panel. Visual preferences (`visualPrefs`) are stored unencrypted; security-sensitive settings (`encryptNotes`, `autoLockTime`) are AES-GCM encrypted inside `data.json`.

### Window frame detection

`getFrameStyle()` reads body classes set by Obsidian (`is-frameless`, `is-hidden-frameless`) to determine whether to render a custom navbar and replacement window controls (minimize/maximize/close). macOS traffic lights are native OS overlays and never need replacement.
