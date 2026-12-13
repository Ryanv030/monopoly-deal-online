import { readFile, writeFile } from 'node:fs/promises';
import { build } from 'vite';

// Reuse the client build's asset URLs. The SSR bundle stays outside dist.
await build({
  build: { ssr: 'src/prerender.tsx', outDir: 'dist-ssr', copyPublicDir: false },
});
const { render, pages, sitemap } = await import('../dist-ssr/prerender.js');
const template = await readFile('dist/index.html', 'utf8');
for (const page of pages) {
  const html = render(template, page);
  if (!page.noindex && !html.includes('<h1>')) throw new Error('Missing content for ' + page.path);
  await writeFile('dist/' + page.file, html);
}
await writeFile('dist/sitemap.xml', sitemap);
