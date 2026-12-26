# Life Travel Engine — GEMINI.md

- **專案定位**：通用旅遊與生活 PWA 引擎，完全獨立於 `ny2027-c8k4m7` 與 `japan-coupons`。
- **技術棧**：原生 HTML / CSS / Vanilla JS Modules + IndexedDB + Service Worker（零外部框架）。
- **任務分級用模鐵律**：涉及版面佈局、CSS 互動、跨檔案快照架構與整體目錄設計時，請使用 Neon Medium 級別模型推理；僅做單純文字替換或腳本微調時才降回輕量模型，避免在低階模型上反覆試錯浪費額度。
- **Git 與部署鐵律**：
  - 嚴禁在 `C:\Users\wayne\SynologyDrive` 內任何目錄建立 `.git`。
  - 所有程式碼修改必須透過本機 `%TEMP%` 隔離目錄操作與推送 GitHub Pages，並同步更新 `PROJECT_STATUS.md`。
