# Life Travel Engine — Project Status

- **Current Version**: `v24` (2026-12-25)
- **Architecture**: 2-tab convergence (`行程總覽` + `探索與地圖`), pluggable module slots, offline-first PWA (`life-engine-v24-static`, `dynamic-media-cache-v24` capped at 25 items).
- **v24 Visual & Media Port**:
  - 4-mode sky (`dawn` / `day` / `dusk` / `night` + `auto`) with zero-flash inline preload (`life_sky_mode`, `sky-ready` after 2 rAFs) and top-bar `#skyToggleBtn`.
  - `.puzzle-stack` staggered cards, `walletSheen` expand sheen, `grid-template-rows: 0fr -> 1fr` smooth expand, scroll-to-top on open, global click-outside-to-collapse, 9 event-type left borders, semantic button gradients (`.map-nav`, `.booking`, `.snow`, `.ice`), 3D ceramic `.share-fab`, and liquid glass `.bnav`.
  - Tab gradient backgrounds + Japanese wave pattern with gradient fallback, hexagonal snow + night stars canvas with `visibilitychange` and `saveData` rAF pause.
  - Strict 3-tier image selection (`selectEventMedia`), `rotateEventMedia` (`localStorage`), keyless Wikimedia/Favicon fallback, and `releaseVoucherTempRef`.
