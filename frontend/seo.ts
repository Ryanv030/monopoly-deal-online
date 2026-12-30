/*
 * Titles, descriptions and share previews for each page. Link previews (Slack,
 * iMessage, Discord, WhatsApp, X) and most crawlers read the HTML without
 * running the app, so each page that needs its own preview gets its own HTML
 * file at build time. Vercel serves these files at their extensionless paths.
 */

export const SITE = 'https://mdeal.online';
const NAME = 'Monopoly Deal Online';

interface PageHead {
  /** The HTML file served by Vercel */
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
    title: 'Play Monopoly Deal Online Free with Friends',
    description:
      'Play Monopoly Deal online for free with 2–5 players. Share a private room link and play on your phone or computer. No download, ads or sign-up.',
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
    file: 'two-player.html',
    title: 'Monopoly Deal for Two Players | Setup, Rules and Strategy',
    description: 'Play Monopoly Deal with two people. Learn how to start a private game, what to draw and how to protect your last property in a head-to-head match.',
    path: '/two-player',
    image: '/share-rules.png',
    imageAlt: 'A hand of Monopoly Deal cards on a green table.',
  },
  {
    file: 'just-say-no.html',
    title: 'Monopoly Deal Just Say No Rules | Deal Breaker and Rent',
    description: 'Can you cancel a Deal Breaker or answer a Just Say No? Follow a card-by-card example and see what happens to doubled rent and other players.',
    path: '/just-say-no',
    image: '/share-rules.png',
    imageAlt: 'A hand of Monopoly Deal cards on a green table.',
  },
  {
    file: 'rent-calculator.html',
    title: 'Monopoly Deal Rent Calculator | Houses, Hotels and Double Rent',
    description: 'Choose a property colour and the number of cards you hold. Check rent per player with a house, a hotel or Double The Rent, and see who pays.',
    path: '/rent-calculator',
    image: '/share-rules.png',
    imageAlt: 'A hand of Monopoly Deal cards on a green table.',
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
    // Search Console rechecks ownership, so keep this on the public homepage.
    tags.push('<meta name="google-site-verification" content="VbC3X4Z9EvVMuHB5ufUkqXvDnDpQLdDEpmmjzy9Ht0s" />');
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

export function withHead(html: string, page: PageHead) {
  return html.replace(MARK, () => block(page));
}
