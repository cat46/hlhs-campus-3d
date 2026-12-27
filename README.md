# 國立花蓮高級中學 3D 校園導覽

Vite + TypeScript + Three.js，建置後是純靜態網頁。

    npm install
    npm run dev      # 開發
    npm test         # 檢查資料與太陽位置
    npm run build    # 輸出到 dist/
    npm run smoke    # 實際開啟網頁檢查電腦與手機（需另備 playwright）

推送到 `main` 後，GitHub Actions 會測試、建置並部署到 GitHub Pages。
第一次使用要到 Settings → Pages，把 Source 設為 GitHub Actions。

## 校園資料

所有建築資料都在 `public/data/campus.json`，座標為 `[東, 北]` 公尺。
樓層數、樓高、出入口等欄位都有 `value`、`verified`、`source`；
`value` 為 `null` 代表待確認。網頁的待確認清單由這份資料自動產生。

- 不可填入猜測的數字。核實後才把 `verified` 改成 `true`，並寫明來源。
- 三位數教室名稱是班級，不代表樓層（203 班在信義樓 1 樓）。
- 宿舍只公開外觀與名稱。
- 照片、平面圖、竣工圖放在 `reference/`，已排除在 Git 之外，不可公開。

建築輪廓 © OpenStreetMap 貢獻者，依 ODbL 授權。
