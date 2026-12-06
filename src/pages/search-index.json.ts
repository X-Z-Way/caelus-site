import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const GET: APIRoute = async () => {
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  const projects = await getCollection('projects');
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');

  const docs = [
    ...posts.map((p) => ({
      kind: '文章',
      title: p.data.title,
      summary: p.data.summary,
      tags: [p.data.category, ...p.data.tags],
      url: `${base}/blog/${p.id}/`,
    })),
    ...projects.map((p) => ({
      kind: '项目',
      title: p.data.title,
      summary: p.data.summary,
      tags: p.data.tags,
      url: `${base}/projects/${p.id}/`,
    })),
  ];

  return new Response(JSON.stringify(docs), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};