/**
 * 网络与设备判断：决定「要不要提前下载素材 / 要不要播人物过场」。
 * 手机、省流量模式、2G/3G 都算「节省模式」，不预取、不播视频过场。
 */

type ConnectionLike = {
  saveData?: boolean;
  effectiveType?: string;
};

function connection(): ConnectionLike | undefined {
  const nav = navigator as Navigator & { connection?: ConnectionLike };
  return nav.connection;
}

/** 手机 / 窄屏：直接按屏幕宽度判断，比 UA 稳 */
export function isPhone(): boolean {
  try {
    return window.matchMedia('(max-width: 767px)').matches;
  } catch {
    return false;
  }
}

/** 省流量或 2G/3G 网络 */
export function isSlowNet(): boolean {
  const c = connection();
  if (!c) return false;
  if (c.saveData) return true;
  return c.effectiveType === 'slow-2g' || c.effectiveType === '2g' || c.effectiveType === '3g';
}

/** 节省模式：不预取素材、不播视频过场 */
export function isSaving(): boolean {
  return isPhone() || isSlowNet();
}
