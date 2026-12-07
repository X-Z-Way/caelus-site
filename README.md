# caelus-site

五命途主题的个人网站：Astro 纯静态 + GitHub Pages。切换页面时播放「丢掉旧道具 → 拿起新道具」的过场动画。

## 跑起来

```powershell
# PowerShell 执行策略会拦 npm.ps1，用 npm.cmd
& "C:\Program Files\nodejs\npm.cmd" install
& "C:\Program Files\nodejs\npm.cmd" run dev      # http://localhost:4321
& "C:\Program Files\nodejs\npm.cmd" run build    # 产物在 dist/
```

> 构建结束会执行 `scripts/postbuild.mjs`，把 `dist/assets/paths` 移除（角色素材不进公开产物）。
> 本地想带素材预览：`$env:KEEP_PRIVATE_ASSETS=1; npm run build`。

## 怎么改内容（照着改就行）

1. **站点信息**：`src/data/site.ts` —— 站点名、简介、作者、所在地、邮箱、状态、社交链接（`links`）。内容来自 `src/data/copy/site.json`，也可以在编辑台「页面文案 · 站点」里改。
2. **写文章**：在 `src/content/blog/` 新建 `my-post.md`，frontmatter 填 `title / date / category / tags / summary / draft`。保存即出现在列表、详情、RSS、搜索索引里。
3. **加项目**：`src/content/projects/` 新建 md，frontmatter 填 `title / summary / tags / status(ongoing|done) / archived / link / repo / date`。
4. **发动态**：`src/content/moments/` 新建 md，frontmatter 只需 `date` + `text`（可选 `image`）。
5. **收藏清单**：`src/data/collections.ts` —— 书 / 影 / 音 / 游。
6. **关于页**：`src/data/about.ts` —— 简介段落、技能、版权与同人声明。
7. **换命途配色/锚点**：`src/data/paths.ts` —— 主色、背景渐变、道具名、终结技文案、`hand` 握点（百分比）。
8. **换角色素材**：`public/assets/paths/<id>/char.webp`（已含道具），1600×1500、透明底。道具层 `weapon.webp` 已于 2026-12-08 删除，站内不再使用。

## 部署到 GitHub Pages（两个仓库）

| 仓库 | 内容 | Pages 方式 |
|---|---|---|
| `caelus-site`（公开） | 代码，不含角色素材 | GitHub Actions |
| `caelus-assets`（公开） | `assets/paths/<主题>/char.webp`、`pickup.mp4`、`discard.mp4` | Deploy from a branch：`main`、根目录 |

1. 把本仓库推到 `caelus-site`（`public/assets/paths/` 已被 `.gitignore` 忽略）。
2. 把 `assets/paths/` 推到 `caelus-assets`，并在该仓库 Settings → Pages 把 Source 设为 **Deploy from a branch**，分支 `main`、目录 `/ (root)`。
3. 在 `caelus-site` 的 Settings → Secrets and variables → Actions → **Variables** 添加三个仓库变量：

   | 变量 | 值 |
   |---|---|
   | `PUBLIC_SITE_URL` | `https://x-z-way.github.io` |
   | `PUBLIC_BASE_PATH` | `/caelus-site` |
   | `PUBLIC_ASSET_BASE` | `https://x-z-way.github.io/caelus-assets` |

4. 在 `caelus-site` 的 Settings → Pages 把 Source 设为 **GitHub Actions**。
5. 推送到 `main`（或在 Actions 里 Re-run）即自动构建部署（`.github/workflows/deploy.yml`）。
6. 线上地址：`https://x-z-way.github.io/caelus-site/`

## 以后怎么更新上线

1. 改完文件后，打开 GitHub Desktop，左上角 Current repository 选 `caelus-site`。
2. 左下角 Summary 填一句话，点 **Commit to main**。
3. 点顶部 **Push origin**。
4. 等 1–2 分钟，GitHub Actions 自动构建并部署，刷新线上页面即可。

角色素材在 `caelus-assets` 仓库，改完图后同样在 GitHub Desktop 里切到 `caelus-assets` 提交并推送。

## 目录

```
src/
  components/   Stage TopBar InfoCard Tabs PathSwitcher PathTag StarBadge
  content/      blog / projects / moments 的 Markdown
  data/         site.ts paths.ts collections.ts about.ts
  layouts/      Base.astro（舞台 + 顶栏 + 切换器 + 过场挂载点）
  pages/        五个主页面 + [slug] 详情 + search + rss.xml + sitemap.xml + search-index.json
  scripts/      ui.ts（面板/筛选/搜索/粒子） transition.ts（T4 过场）
  styles/       global.css（全部设计令牌与响应式）
public/         fonts / emblems / favicon / robots.txt / assets（素材，不进仓库）
```

## 版权

个人非商业同人站点。角色形象「开拓者」相关版权归 miHoYo；本站不使用其 UI 截图，界面均为自行绘制。MDD/MMD 模型仅本地渲染，不随仓库分发。
