import { defineConfig } from 'astro/config';

const rawBase = (process.env.PUBLIC_BASE_PATH ?? '/').trim();
const base = rawBase === '' ? '/' : rawBase.startsWith('/') ? rawBase : `/${rawBase}`;
// 变量未配置时 GitHub Actions 会传空字符串，Astro 会报 Invalid URL，所以空值回退到默认地址
const site = (process.env.PUBLIC_SITE_URL ?? '').trim() || 'https://example.github.io';

// 纯静态输出 + GitHub Pages；base 支持仓库名子路径
export default defineConfig({
  site,
  base,
  output: 'static',
  trailingSlash: 'ignore',
  // 样式只有 39KB：直接内联进 HTML，手机少一次往返（约省 150ms）
  build: { format: 'directory', inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
});