---
name: moneyforward-asset-graph
description: Repository rules for MoneyForward Asset Graph work.
---

# MoneyForward Asset Graph Rules

## Build Artifact Placement

- Always place build artifacts in the repository root `debug/` or `release/` directory.
- Use `scripts/build_extension.sh debug` for local test builds. The unpacked extension must be written to `debug/moneyforward-asset-graph/`.
- Use `scripts/build_extension.sh release` for distribution builds. The unpacked extension and zip must be written to `release/`.
- Do not ask Ryo to load the repository root directly when validating a built extension; use the copied folder under `debug/` or `release/`.
- If build tooling changes, update this skill and `README.md` in the same change.
- Build scripts resolve the repository root from their own location and validate manifest assets before replacing a build. They require Bash, Python 3, and zip for release builds.
- Keep `manifest.json` as the single runtime version source; `src/core/config.js` reads it through `chrome.runtime.getManifest()`.
- Store images are generated from the debug build with `node design-assets/generate.js` into `release/store-assets/`. Use synthetic data only. Validate dimensions and alpha with `node design-assets/check-sizes.js`, inspect the images, and rebuild release afterward because generation refreshes the package's 128px icon.
- The same generator writes `description-ja.txt` from the Detailed Description section in `CHROMEWEBSTORE.md`. Keep that text in sync with the UI. Follow the release workflow in `AGENTS.md` for implementation requests.
- Verify data and state changes with `TZ=Asia/Tokyo node --test --test-isolation=none tests/*.test.mjs`; verify UI changes with the debug build and `node tests/browser-smoke.cjs` when Chromium and `design-assets` dependencies are available. The browser test uses synthetic data and a storage adapter, not live MoneyForward or native extension installation.

## Writing Style

- Do not use emoji in code, UI text, README files, commit messages, GitHub metadata, or user-facing responses.
