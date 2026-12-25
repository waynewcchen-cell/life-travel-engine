# Life Travel Engine — Project Status

- **Current Version**: `v25` (2026-12-25)
- **Architecture**: 2-tab convergence (`行程總覽` + `探索與地圖`), pluggable module slots, offline-first PWA (`life-engine-v25-static`, `dynamic-media-cache-v25` capped at 25 items).
- **v25 Whitelist Asset & Core Parity**:
  - Whitelist-copied `img/` (`bg-ski.jpg`, `bg-wave-desk.jpg`, `bg-wave-mob.jpg`, `mask-hero-land.png`, `mask-hero-skiers.png`, `default-*.jpg`, `img/auto/`) and `core/` (`auto-media.js`, `ui-interactions.js`, `sw-cache-template.js`); excluded `.env`, `docs/*.pdf`, `data.js`, and `.git`.
  - Desktop/mobile Japanese wave background (`bg-wave-desk.jpg` / `bg-wave-mob.jpg`) with gradient fallback, plus dark-mode colorful category card gradients (`ev-flight`, `ev-hotel`, `ev-transport`, `ev-food`, `ev-ski`, `ev-shop`, `ev-sight`, `ev-medical`, `cal-type-*`) with high-contrast text.
