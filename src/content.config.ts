import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

/** 博客文章 —— 以后在 src/content/blog/ 里加 md 文件 */
const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    category: z.string().default('随笔'),
    tags: z.array(z.string()).default([]),
    summary: z.string().default(''),
    draft: z.boolean().default(false),
  }),
});

/** 作品集 —— src/content/projects/ */
const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    summary: z.string().default(''),
    tags: z.array(z.string()).default([]),
    status: z.enum(['ongoing', 'done']).default('ongoing'),
    archived: z.boolean().default(false),
    link: z.string().optional(),
    repo: z.string().optional(),
    date: z.coerce.date(),
  }),
});

/** 短动态 —— src/content/moments/ */
const moments = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/moments' }),
  schema: z.object({
    date: z.coerce.date(),
    text: z.string(),
    image: z.string().optional(),
  }),
});

export const collections = { blog, projects, moments };