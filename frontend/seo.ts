import type { Plugin } from 'vite';

/*
 * Titles, descriptions and share previews for each page. Link previews (Slack,
 * iMessage, Discord, WhatsApp, X) and most crawlers read the HTML without
 * running the app, so each page that needs its own preview gets its own HTML
 * file at build time. vercel.json sends each path to its file.
 */

export const SITE = 'https://mdeal.online';
const NAME = 'Monopoly Deal Online';

interface PageHead {
  /** The built file, served for the paths listed in vercel.json */
  file: string;
  title: string;
  description: string;
  /** The page's address, for canonical and og:url */
  path: string;
  image: string;
  imageAlt: string;
  noindex?: boolean;
}

export const PAGES: PageHead[] = [
  {
    file: 'index.html',
    title: `${NAME} · Play free with friends`,
    description:
      'Play Monopoly Deal online with 2 to 5 friends. Free, no sign-up: make a room, send the code and play in your browser, with US or UK cards.',
    path: '/',
    image: '/share-home.png',
    imageAlt: 'Monopoly Deal, online with friends. A hand of cards fanned over a green card table.',
  },
  {
    file: 'how-to-play.html',
    title: `How to play Monopoly Deal · Rules and card guide`,
    description:
      'The full Monopoly Deal rules: your turn, rent for every colour, wildcards, every action card, Just Say No and paying up.',
    path: '/how-to-play',
    image: '/share-rules.png',
    imageAlt: 'How to play Monopoly Deal. A hand of cards fanned over a green card table.',
  },
  {
    // Every /game/CODE link. The room code isn't known here, so it's a general invite
    file: 'invite.html',
    title: 'You’re invited to a game of Monopoly Deal',
    description: 'A friend saved you a seat. Open the link, add your name and join the table. Free, no sign-up.',
    path: '/',
    image: '/share-invite.png',
    imageAlt: 'You’re invited. Pull up a chair, your game’s waiting.',
    noindex: true,
  },
];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function headFor(page: PageHead): string {
  const url = SITE + page.path;
  const image = SITE + page.image;
  const tags = [
    `<title>${esc(page.title)}</title>`,
    `<meta name="description" content="${esc(page.description)}" />`,
    page.noindex ? '<meta name="robots" content="noindex" />' : `<link rel="canonical" href="${url}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${NAME}" />`,
    `<meta property="og:title" content="${esc(page.title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    '<meta property="og:image:type" content="image/png" />',
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:image:alt" content="${esc(page.imageAlt)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${esc(page.title)}" />`,
    `<meta name="twitter:description" content="${esc(page.description)}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    `<meta name="twitter:image:alt" content="${esc(page.imageAlt)}" />`,
  ];
  if (page.path === '/' && !page.noindex) {
    const app = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: NAME,
      url: `${SITE}/`,
      description: page.description,
      applicationCategory: 'GameApplication',
      operatingSystem: 'Any web browser',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    };
    tags.push(`<script type="application/ld+json">${JSON.stringify(app)}</script>`);
  }
  return tags.map(t => `    ${t}`).join('\n');
}

const MARK = /<!-- page-head -->[\s\S]*?<!-- \/page-head -->/;
const block = (page: PageHead) => `<!-- page-head -->\n${headFor(page)}\n    <!-- /page-head -->`;

/** Fills the page head in index.html, then writes a copy for every other page. */
export function pageHeads(): Plugin {
  return {
    name: 'page-heads',
    transformIndexHtml: html => html.replace(MARK, block(PAGES[0])),
    // Runs after Vite has added index.html, with its hashed script names, to the bundle
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const index = bundle['index.html'];
        if (!index || index.type !== 'asset') throw new Error('page-heads: index.html is not in the bundle');
        const html = String(index.source);
        for (const page of PAGES.slice(1)) {
          this.emitFile({ type: 'asset', fileName: page.file, source: html.replace(MARK, block(page)) });
        }
      },
    },
  };
}
