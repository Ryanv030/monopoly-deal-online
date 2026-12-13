import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import App from './App';
import { PAGES, SITE, withHead } from '../seo';

export const pages = PAGES;
export const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.filter(page => !page.noindex).map(page => `  <url><loc>${SITE}${page.path}</loc></url>`).join('\n')}
</urlset>
`;

export function render(template: string, page: typeof pages[number]) {
  const html = withHead(template, page);
  if (page.noindex) return html;
  const body = renderToString(<StaticRouter location={page.path}><App /></StaticRouter>);
  return html.replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
}
