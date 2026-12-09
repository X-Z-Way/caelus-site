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

/** 省流量模式（用户自己在浏览器里开的数据节省） */
export function isSlowNet(): boolean {
  const c = connection();
  return !!c?.saveData;
}

/**
 * 节省模式：不预取素材、不播视频过场。
 * 只按「手机」和「用户手动开的数据节省」判断——不再看 effectiveType，
 * 否则桌面在网络波动时会被误判成 3G，连人物过场都不播。
 */
export function isSaving(): boolean {
  return isPhone() || isSlowNet();
}
