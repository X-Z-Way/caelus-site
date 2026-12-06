/**
 * 构建后处理：把角色/道具素材从公开产物里剔除。
 * 计划书约定：角色素材走私有仓库或图床（PUBLIC_ASSET_BASE），不进公开仓库/产物。
 * 本地需要预览站内素材时：KEEP_PRIVATE_ASSETS=1 npm run build
 */
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';

const dist = path.resolve('dist');
const privateDir = path.join(dist, 'assets', 'paths');
const keep = process.env.KEEP_PRIVATE_ASSETS === '1';

if (!existsSync(privateDir)) {
  console.log('[postbuild] 没有 dist/assets/paths，跳过');
} else if (keep) {
  console.log('[postbuild] KEEP_PRIVATE_ASSETS=1，保留 dist/assets/paths（仅本地预览用）');
} else {
  await rm(privateDir, { recursive: true, force: true });
  console.log('[postbuild] 已移除 dist/assets/paths（角色素材不进公开产物）');
}