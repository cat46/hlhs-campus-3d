import { defineConfig } from 'vite';

// 相對路徑：放在 GitHub Pages 子目錄或學校主機都能用
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 900 } });
