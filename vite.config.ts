import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** 校園資料的內容代碼。資料一改網址就跟著變，瀏覽器不會拿暫存的舊資料配新程式 */
const dataVersion = createHash('sha256').update(readFileSync(new URL('./public/data/campus.json', import.meta.url))).digest('hex').slice(0, 10);

// 相對路徑：放在 GitHub Pages 子目錄或學校主機都能用
export default defineConfig({ base: './', define: { __DATA_VERSION__: JSON.stringify(dataVersion) }, build: { chunkSizeWarningLimit: 900 } });
