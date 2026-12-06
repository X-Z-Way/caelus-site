import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const GET: APIRoute = async (context) => {
  const site = (context.site ?? new URL('https://example.github.io')).toString().replace(/\/$/, '');
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const url = (p: string) => `${site}${base}${p}`;

  const statics = ['/', '/projects/', '/blog/', '/moments/', '/about/', '/search/'];
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  const projects = await getCollection('projects');

  const entries = [
    ...statics.map((p) => ({ loc: url(p), lastmod: new Date().toISOString() })),
    ...posts.map((p) => ({ loc: url(`/blog/${p.id}/`), lastmod: p.data.date.toISOString() })),
    ...projects.map((p) => ({ loc: url(`/projects/${p.id}/`), lastmod: p.data.date.toISOString() })),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map((e) => `  <url><loc>${e.loc}</loc><lastmod>${e.lastmod}</lastmod></url>`)
  .join('\n')}
</urlset>
`;

  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};