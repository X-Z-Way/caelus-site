/** 关于页内容 —— 以后改这里 */
export const ABOUT = {
  intro: [
    '示例，请替换：这里写两三段自我介绍。可以说你在做什么、喜欢什么、为什么做这个网站。',
    '第二段可以写经历：什么时候开始学代码、做过哪些项目、现在在学什么。',
  ],
  skills: [
    { label: '前端', value: 'TypeScript · Astro · CSS' },
    { label: '三维', value: 'Blender · MMD · 三渲二' },
    { label: '工具', value: 'Git · Vite · Photoshop' },
    { label: '在学', value: '示例 · 写在这里' },
  ],
  /** 版权与同人声明 */
  credits: [
    '本站为个人非商业同人网站，代码开源。',
    '角色形象「开拓者」及相关设定版权归 miHoYo 所有；本站不使用官方 UI 截图，界面均为自行绘制。',
    '本站使用的 MMD 模型仅用于本地渲染，遵守原作者「请勿二次配布、请勿用于商业用途」的要求，模型文件不包含在仓库中。',
    '字体：Anton（SIL Open Font License）。',
  ],
} as const;