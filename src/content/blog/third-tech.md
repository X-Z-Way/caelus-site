---
title: 示例 · 一篇技术笔记
date: 2026-11-05
category: 技术
tags: [CSS, 动画]
summary: 第三篇示例文章，讲一点点 CSS 动画的写法。
draft: false
---

**示例内容，请替换。**

用 Web Animations API 做一次性动画，比一堆 CSS class 更好控制时序。

```js
el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'both' });
```