import { defineConfig } from 'astro/config';

const rawBase = (process.env.PUBLIC_BASE_PATH ?? '/').trim();
const base = rawBase === '' ? '/' : rawBase.startsWith('/') ? rawBase : `/${rawBase}`;
const site = (process.env.PUBLIC_SITE_URL ?? 'https://example.github.io').trim();

// 纯静态输出 + GitHub Pages；base 支持仓库名子路径
export default defineConfig({
  site,
  base,
  output: 'static',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  devToolbar: { enabled: false },
});