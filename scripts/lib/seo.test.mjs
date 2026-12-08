/* ===========================================================
   The checks that keep the SEO work from drifting.

   Most of the site's SEO lives in two places that have to agree:
   the markup a crawler reads and the structured data a rich
   result is built from. These tests are what stop them from
   drifting apart — a question edited in one place and not the
   other, a product page that forgets its price, a sitemap that
   lists a URL the site no longer has.

   Run: node --test scripts/lib/seo.test.mjs
   =========================================================== */

import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

import { products, productUrl, faqs, i18n, COMPANY } from '../../assets/js/data.js';
import { faqBlock, faqPageNode } from './seo.mjs';
import { GUIDES, GUIDE_HUB, guideOgImagePath } from './guides.mjs';
import { LANGS, PAGES, pageUrl } from './langs.mjs';
import { POSTS_PER_PAGE, feedPosts, newsPageNumber, newsPagePaths, postsForPage, titleOf } from './newspages.mjs';
import { escapeText } from './html.mjs';
import { sitemapFor } from './sitemap.mjs';
import { loadSite, ROOT } from './site.mjs';
import { SPOKEN } from './spoken.mjs';

const SITE = 'https://www.tzero-jp.com';

/* The pages the site publishes. 404.html is checked apart — it is
   the one page that asks not to be indexed.

   Every page has a version in every language, and the English and
   Japanese ones live in a folder of their own. */
async function sitePages() {
  const files = await readdir(ROOT);
  const out = files.filter((f) => f.endsWith('.html'));
  for (const dir of ['en', 'ja']) {
    const inner = await readdir(path.join(ROOT, dir)).catch(() => []);
    for (const f of inner) {
      if (f.endsWith('.html')) out.push(`${dir}/${f}`);
    }
  }
  return out;
}

/* The comments are for people; a link inside one is not a link. */
function withoutComments(html) {
  return html.replace(/<!--[\s\S]*?-->/g, '');
}

async function readPage(name) {
  const raw = await readFile(path.join(ROOT, name), 'utf8');
  return raw.replace(/\r\n/g, '\n');
}

/* The structured data of a page, as an object. */
function jsonLdOf(html) {
  const m = html.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(m, 'the page has no JSON-LD block');
  return JSON.parse(m[1]);
}

/* ---------- the FAQ ---------- */

test('the questions are in the markup, so a crawler can read them', async () => {
  const html = await readPage('index.html');
  assert.ok(
    html.includes(faqBlock(faqs)),
    'index.html does not hold the current FAQ — run: node scripts/gen-faq-html.mjs',
  );
});

test('the FAQ in the structured data is the FAQ on the page', () => {
  for (const lang of LANGS) {
    const graph = JSON.parse(i18n[lang]['seo.jsonld.home'])['@graph'];
    const faq = graph.find((n) => n['@type'] === 'FAQPage');
    assert.ok(faq, `${lang}: no FAQPage in the structured data`);
    assert.deepEqual(
      faq,
      faqPageNode(faqs, lang),
      `${lang}: the FAQPage does not match the questions in data.js`,
    );
  }
});

/* ---------- the business ---------- */

test('the business is described with an address and opening hours', () => {
  for (const lang of LANGS) {
    const graph = JSON.parse(i18n[lang]['seo.jsonld.home'])['@graph'];
    const shop = graph.find((n) => n['@type'] === 'LocalBusiness');
    assert.ok(shop, `${lang}: the business is not described as a LocalBusiness`);
    assert.equal(shop.address.streetAddress, '5/F, D.J. Building, No.173 Hoi Bun Road');
    assert.equal(shop.address.addressLocality, 'Kwun Tong');
    assert.equal(shop.address.addressRegion, 'Kowloon');
    assert.equal(shop.address.addressCountry, 'HK');

    const hours = shop.openingHoursSpecification;
    assert.ok(hours && hours.length, `${lang}: no opening hours`);
    assert.deepEqual(hours[0].dayOfWeek, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']);
    assert.equal(hours[0].opens, '10:00');
    assert.equal(hours[0].closes, '18:00');
  }
});

/* The logo Google shows beside the brand in its results. It used to
   point at the browser icon — a 512-pixel favicon of the same
   picture — which is not a logo. The brand logo is a square
   wordmark, 1182 pixels on a side, and that is the one Google asks
   for. */
const BRAND_LOGO = `${SITE}/assets/images/brand/t-zero-logo.png`;

test('the business is shown with the brand logo', () => {
  for (const lang of LANGS) {
    const graph = JSON.parse(i18n[lang]['seo.jsonld.home'])['@graph'];
    const shop = graph.find((n) => n['@type'] === 'LocalBusiness');
    assert.equal(shop.logo, BRAND_LOGO, `${lang}: the business logo is not the brand logo`);
  }
});

/* The company behind the site. It used to be written out three
   times — once in each language block — and one of those three had a
   letter wrong in it, so the site said "Milan Pacific Asis Limited"
   to a visitor and to a crawler alike. It is written once now, and
   these checks make sure the page and the structured data keep
   saying the same thing about who owns the site.

   The business registration number is on the certificate and is not
   published anywhere — see the check at the end of this file. */
test('the business is named by the company that owns it', () => {
  assert.ok(COMPANY.legalName, 'the company has no name');
  assert.match(COMPANY.legalName, /Limited|Ltd|Inc/i,
    `the company name does not look like a registered company: ${COMPANY.legalName}`);

  for (const lang of LANGS) {
    const graph = JSON.parse(i18n[lang]['seo.jsonld.home'])['@graph'];
    const shop = graph.find((n) => n['@type'] === 'LocalBusiness');

    assert.equal(shop.legalName, COMPANY.legalName, `${lang}: the business is not named`);
    assert.equal(i18n[lang]['contact.distributor.name'], COMPANY.legalName,
      `${lang}: the contact page names a different company`);
  }
});

/* The name has to be on the page as well, not only in the markup a
   crawler reads — a reader looking for the company behind the site
   has to be able to find it. */
test('the contact page names the company', async () => {
  for (const lang of LANGS) {
    const file = lang === 'zh' ? 'contact.html' : `${lang}/contact.html`;
    const html = await readPage(file);
    assert.ok(html.includes(COMPANY.legalName),
      `${file}: the company name is not on the page`);
  }
});

/* The business registration number is not published. Not on a page,
   not in the structured data, not in the markup a crawler reads — the
   structured data is served to every visitor, so a number in it is
   published whether or not it is ever rendered.

   The check cannot look for the number itself, because writing it
   here would publish it. So it looks for the shape of one instead:
   eight digits, three digits, two digits — which is how a Hong Kong
   business registration number is written. If anything of that shape
   ever reaches a page, the build fails.

   The files the browser downloads are checked too, not only the
   pages: a number in data.js is published just as surely as one in
   a page. */
const BR_NUMBER_SHAPE = /\d{8}-\d{3}-\d{2}/;

/* Everything under assets/ is something the browser can download. */
async function publishedAssets() {
  const out = [];
  const walk = async (dir, prefix) => {
    for (const entry of await readdir(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(`${dir}/${entry.name}`, rel);
      else if (/\.(js|json|css|html)$/.test(entry.name)) out.push(`assets/${rel}`);
    }
  };
  await walk('assets', '');
  return out;
}

test('no business registration number is published', async () => {
  for (const file of await sitePages()) {
    const html = await readPage(file);
    assert.ok(!BR_NUMBER_SHAPE.test(html),
      `${file}: something that looks like a business registration number is published`);
  }

  for (const file of await publishedAssets()) {
    const body = await readFile(path.join(ROOT, file), 'utf8');
    assert.ok(!BR_NUMBER_SHAPE.test(body),
      `${file}: something that looks like a business registration number is published`);
  }
});

/* ---------- the news ---------- */

test('the news list uses the term schema.org defines', () => {
  for (const lang of LANGS) {
    const graph = JSON.parse(i18n[lang]['seo.jsonld.news'])['@graph'];
    const list = graph.find((n) => n['@type'] === 'ItemList');
    assert.ok(list, `${lang}: no ItemList in the news structured data`);
    assert.equal(
      list.itemListOrder,
      'https://schema.org/ItemListOrderDescending',
      `${lang}: itemListOrder is not a schema.org term`,
    );
    assert.equal(list.numberOfItems, list.itemListElement.length);
    for (const item of list.itemListElement) {
      assert.equal(item['@type'], 'ListItem', `${lang}: the list holds something that is not a ListItem`);
      assert.ok(item.name, `${lang}: a list entry has no name`);
      assert.ok(item.url, `${lang}: a list entry has no url`);
    }
  }
});

test('the news list describes the posts the site shows', async () => {
  const feed = JSON.parse(await readFile(path.join(ROOT, 'assets', 'data', 'news.json'), 'utf8'));
  const graph = JSON.parse(i18n.zh['seo.jsonld.news'])['@graph'];
  const list = graph.find((n) => n['@type'] === 'ItemList');
  const urls = list.itemListElement.map((i) => i.url);

  for (const post of feed.posts) {
    if (!post.permalink) continue;
    assert.ok(urls.includes(post.permalink), `the news list is missing ${post.permalink}`);
  }
});

/* The news used to stop after the newest few posts: everything older
   sat in the feed file, where no visitor could reach it. The feed is
   now split over several addresses, and every post is on one of
   them. */

const SOCIAL = ['facebook', 'instagram'];

test('every post in the feed is on one of the news pages', async () => {
  const feed = JSON.parse(await readFile(path.join(ROOT, 'assets', 'data', 'news.json'), 'utf8'));
  const social = feed.posts.filter((p) => SOCIAL.includes(String(p.source || '').toLowerCase()));
  const pages = Math.max(1, Math.ceil(social.length / POSTS_PER_PAGE));

  const shown = [];
  for (let n = 1; n <= pages; n++) {
    const file = n === 1 ? 'news.html' : `news-${n}.html`;
    const html = await readPage(file);
    const list = jsonLdOf(html)['@graph'].find((x) => x['@type'] === 'ItemList');
    assert.ok(list, `${file}: no list of posts in the structured data`);
    shown.push(...list.itemListElement.map((i) => i.url));
  }

  for (const post of social) {
    if (!post.permalink) continue;
    assert.ok(shown.includes(post.permalink), `no news page shows ${post.permalink}`);
  }
});

test('each news page holds five posts, and says which page it is', async () => {
  const feed = JSON.parse(await readFile(path.join(ROOT, 'assets', 'data', 'news.json'), 'utf8'));
  const social = feed.posts.filter((p) => SOCIAL.includes(String(p.source || '').toLowerCase()));
  const curated = feed.posts.filter((p) => !SOCIAL.includes(String(p.source || '').toLowerCase()));
  const pages = Math.max(1, Math.ceil(social.length / POSTS_PER_PAGE));

  for (let n = 1; n <= pages; n++) {
    const file = n === 1 ? 'news.html' : `news-${n}.html`;
    const html = await readPage(file);
    const list = jsonLdOf(html)['@graph'].find((x) => x['@type'] === 'ItemList');
    const expected = social.slice((n - 1) * POSTS_PER_PAGE, n * POSTS_PER_PAGE);
    /* The hand-written brand cards ride along on the first page. */
    const cards = n === 1 ? expected.length + curated.length : expected.length;

    assert.equal(list.numberOfItems, cards,
      `${file}: the list holds ${list.numberOfItems} cards, and should hold ${cards}`);
    assert.match(html, new RegExp(`data-news-page="${n}"`),
      `${file}: the page does not say which page of the news it is`);
    assert.match(html, new RegExp(`data-news-limit="${POSTS_PER_PAGE}"`),
      `${file}: the page does not say how many posts it holds`);
  }
});

test('a news page carries its posts in the markup, so a crawler reads them', async () => {
  const posts = feedPosts();
  const paths = newsPagePaths(posts);

  for (const lang of LANGS) {
    const prefix = lang === 'zh' ? '' : `${lang}/`;
    for (const pagePath of paths) {
      const file = `${prefix}${pagePath}`;
      const html = await readPage(file);
      const shown = postsForPage(posts, newsPageNumber(pagePath));
      /* The cards the generator writes, and nothing else on the page
         — the shop's own link to HKTVmall is in the header of every
         page, and it is not a post. */
      const region = html.match(/<!--\s*NEWS CARDS:START\s*-->[\s\S]*?<!--\s*NEWS CARDS:END\s*-->/)?.[0];
      assert.ok(region, `${file}: the page has no NEWS CARDS markers — run: node scripts/gen-lang-pages.mjs`);

      /* One card per post, with the post's own headline. */
      const cards = (region.match(/data-news-card/g) || []).length;
      assert.equal(cards, shown.length,
        `${file}: ${cards} card(s) in the markup, and ${shown.length} post(s) to show`);

      for (const post of shown) {
        assert.ok(region.includes(escapeText(titleOf(post, lang))),
          `${file}: the headline of ${post.permalink} is not in the markup`);
      }

      /* And nothing that belongs on another page. */
      for (const post of posts) {
        if (shown.includes(post) || !post.permalink) continue;
        assert.ok(!region.includes(post.permalink),
          `${file}: carries ${post.permalink}, which belongs on another page`);
      }
    }
  }
});

test('the news pages link to each other', async () => {
  const feed = JSON.parse(await readFile(path.join(ROOT, 'assets', 'data', 'news.json'), 'utf8'));
  const social = feed.posts.filter((p) => SOCIAL.includes(String(p.source || '').toLowerCase()));
  const pages = Math.max(1, Math.ceil(social.length / POSTS_PER_PAGE));
  const files = Array.from({ length: pages }, (_, i) => (i === 0 ? 'news.html' : `news-${i + 1}.html`));

  for (const lang of LANGS) {
    for (let n = 1; n <= pages; n++) {
      const file = files[n - 1];
      const prefix = lang === 'zh' ? '' : `${lang}/`;
      const html = await readPage(`${prefix}${file}`);

      /* The page it is on, and the links to the others. */
      const current = html.match(/<span class="news-pager__number is-current" aria-current="page">(\d+)<\/span>/);
      assert.ok(current, `${prefix}${file}: the pager does not say which page it is`);
      assert.equal(current[1], String(n), `${prefix}${file}: the pager says it is page ${current[1]}`);

      const links = [...html.matchAll(/<a class="news-pager__number" href="([^"]+)">/g)].map((m) => m[1]);
      assert.deepEqual(links, files.filter((_, i) => i !== n - 1),
        `${prefix}${file}: the pager does not link to every other page of the news`);

      for (const link of links) {
        await access(path.join(ROOT, prefix, link));
      }
    }
  }
});

/* The news card shows a title and a summary the site wrote itself,
   so they are written Chinese like the rest of the site. The
   caption underneath them — the "message" — is the post as it was
   published, and it stays in the voice it was posted in.

   That copy is written by hand, and it lives in assets/data/manual.json.
   A post nobody has written a headline for falls back to the headline
   the post itself carries — those are the post's words, the same as
   the caption, so they are left alone. */
test('the Chinese of a news card is written Chinese, not Cantonese speech', async () => {
  const manual = JSON.parse(await readFile(path.join(ROOT, 'assets', 'data', 'manual.json'), 'utf8'));
  const local = JSON.parse(await readFile(path.join(ROOT, 'assets', 'data', 'news.local.json'), 'utf8'));
  const feed = JSON.parse(await readFile(path.join(ROOT, 'assets', 'data', 'news.json'), 'utf8'));

  const written = [];
  /* The copy a person wrote for a post. */
  for (const entry of manual.posts || []) {
    written.push([`manual.json ${entry.url} title_zh`, entry.title_zh]);
    written.push([`manual.json ${entry.url} excerpt_zh`, entry.excerpt_zh]);
  }
  /* The brand's own cards, which the site wrote from the start. */
  for (const post of feed.posts) {
    if (post.id.startsWith('manual-')) continue;
    written.push([`news.json ${post.id} title`, post.title]);
    written.push([`news.json ${post.id} excerpt`, post.excerpt]);
  }
  /* The mirror of the hand-written copy, which is what a sync reads. */
  for (const [id, override] of Object.entries(local.posts || {})) {
    if (!override || id.startsWith('manual-')) continue;
    written.push([`news.local.json ${id} title_zh`, override.title_zh]);
    written.push([`news.local.json ${id} excerpt_zh`, override.excerpt_zh]);
  }

  for (const [where, text] of written) {
    for (const [spoken, instead] of SPOKEN) {
      assert.ok(!String(text ?? '').includes(spoken),
        `${where}: "${spoken}" is Cantonese speech — write "${instead}" instead. In: ${text}`);
    }
  }
});

/* The card has to show the copy that was written by hand. When the
   hand-written copy was put in the wrong file, running the script
   again quietly put the spoken version back — the page looked fine
   until the next sync ran. These two files have to agree. */
test('a news card shows the copy that was written by hand', async () => {
  const manual = JSON.parse(await readFile(path.join(ROOT, 'assets', 'data', 'manual.json'), 'utf8'));
  const feed = JSON.parse(await readFile(path.join(ROOT, 'assets', 'data', 'news.json'), 'utf8'));

  const source = new Map();
  for (const entry of manual.posts || []) source.set(entry.url, entry);

  for (const post of feed.posts) {
    if (!post.id.startsWith('manual-')) continue;
    const entry = source.get(post.permalink);
    assert.ok(entry, `news.json ${post.id}: no post with this link in manual.json`);
    if (entry.title_zh) {
      assert.equal(post.title, entry.title_zh,
        `news.json ${post.id}: the headline is not the one written by hand`);
    }
    if (entry.excerpt_zh) {
      assert.equal(post.excerpt, entry.excerpt_zh,
        `news.json ${post.id}: the summary is not the one written by hand`);
    }
  }
});

/* ---------- the product pages ---------- */

test('every product has a page of its own', async () => {
  for (const product of products) {
    const file = productUrl(product.id);
    const html = await readPage(file);

    assert.match(
      html,
      new RegExp(`<link rel="canonical" href="${SITE}/${file.replace('.', '\\.')}">`),
      `${file}: the canonical link does not point at this page`,
    );
    assert.ok(
      html.includes(`<body data-product-id="${product.id}">`),
      `${file}: the page does not say which product it is`,
    );

    const data = jsonLdOf(html);
    const node = data['@graph'].find((n) => n['@type'] === 'Product');
    assert.ok(node, `${file}: no Product in the structured data`);
    assert.equal(node.sku, product.id);
    assert.equal(node.url, `${SITE}/${file}`);
    assert.equal(node.offers.price, String(product.price_hkd));
    assert.equal(node.offers.priceCurrency, 'HKD');
    assert.equal(node.offers.availability, 'https://schema.org/InStock');

    /* The reviews are gone, and they are not to come back as a
       placeholder. The only reviews this site had were written as
       examples, and marking those up as customer reviews — with
       names, dates and a "verified purchase" badge — is exactly what
       Google's structured data policy forbids. When there are real
       reviews they can be marked up; until then there is nothing
       here to mark up. */
    assert.equal(node.aggregateRating, undefined, `${file}: the rating is back`);
    assert.equal(node.review, undefined, `${file}: the reviews are back`);

    const crumbs = data['@graph'].find((n) => n['@type'] === 'BreadcrumbList');
    assert.ok(crumbs, `${file}: no breadcrumb`);
    assert.equal(crumbs.itemListElement[crumbs.itemListElement.length - 1].item, `${SITE}/${file}`);
  }
});

test('the product pages point at the site\'s own brand and business', async () => {
  /* A product page used to name its seller with nothing but a name:
     an "Organization" that appeared on that page and nowhere else.
     The brand and the business are the same two things everywhere on
     the site, so they are named by their address instead — #brand,
     and #org, which is the business the home page describes with its
     address and its telephone number. A crawler that follows the
     pointer learns that these four products are sold by that one
     company. */
  for (const product of products) {
    const file = productUrl(product.id);
    for (const lang of LANGS) {
      const page = lang === 'zh' ? file : `${lang}/${file}`;
      const data = jsonLdOf(await readPage(page));

      const node = data['@graph'].find((n) => n['@type'] === 'Product');
      assert.ok(node, `${page}: no Product in the structured data`);
      assert.equal(node.brand?.['@id'], `${SITE}/#brand`, `${page}: the brand is not named`);
      assert.equal(node.publisher?.['@id'], `${SITE}/#org`, `${page}: the publisher is not named`);
      assert.equal(node.offers?.seller?.['@id'], `${SITE}/#org`, `${page}: the seller is not named`);

      const brand = data['@graph'].find((n) => n['@type'] === 'Brand');
      assert.ok(brand, `${page}: the brand is pointed at but never defined`);
      assert.equal(brand['@id'], `${SITE}/#brand`);
      assert.ok(brand.name, `${page}: the brand has no name`);
      assert.equal(brand.logo, BRAND_LOGO, `${page}: the brand logo is not the brand logo`);
    }
  }
});

test('no page still links to the old product query string', async () => {
  for (const file of await sitePages()) {
    const html = withoutComments(await readPage(file));
    assert.doesNotMatch(html, /product\.html\?id=/, `${file}: still links to product.html?id=`);
  }
});

/* ---------- every page ---------- */

test('every page tells a crawler what it is', async () => {
  for (const file of await sitePages()) {
    const html = await readPage(file);

    assert.match(html, /<title>[^<]+<\/title>/, `${file}: no title`);
    assert.match(html, /<meta name="description" content="[^"]+">/, `${file}: no description`);
    assert.match(html, /<link rel="canonical" href="https:\/\/www\.tzero-jp\.com\/[^"]*">/, `${file}: no canonical link`);

    /* The sharing picture. It has to be a raster picture on this
       site — a social platform cannot read an SVG, and a picture on
       somebody else's server is a picture that can go missing. */
    const ogImage = html.match(/<meta property="og:image" content="([^"]+)">/)?.[1];
    assert.ok(ogImage, `${file}: no sharing picture`);
    assert.ok(
      ogImage.startsWith(`${SITE}/assets/images/`),
      `${file}: the sharing picture is not a picture of this site`,
    );
    assert.ok(!ogImage.endsWith('.svg'), `${file}: the sharing picture is an SVG — social platforms cannot read those`);
    assert.match(html, /<meta property="og:image:width" content="1200">/, `${file}: the sharing picture has no width`);
    assert.match(html, /<meta property="og:image:height" content="630">/, `${file}: the sharing picture has no height`);
    assert.match(html, /<meta name="twitter:card" content="summary_large_image">/, `${file}: no Twitter card`);

    /* And the picture Twitter shows is the same one. */
    const twitterImage = html.match(/<meta name="twitter:image" content="([^"]+)">/)?.[1];
    assert.equal(twitterImage, ogImage, `${file}: Twitter shows a different picture`);
  }
});

test('the guides are shared under a picture of their own', async () => {
  /* Every page of the site pointed at one picture — the brand mark —
     so a guide shared on WhatsApp looked like the home page shared
     on WhatsApp. Now each guide has a picture of its own, in the
     language of the page, with the guide's own heading on it. */
  for (const page of [...GUIDES.map((g) => g.path), GUIDE_HUB.path]) {
    for (const lang of LANGS) {
      const file = lang === 'zh' ? page : `${lang}/${page}`;
      const html = await readPage(file);
      const expected = `${SITE}/${guideOgImagePath(page, lang)}`;

      const ogImage = html.match(/<meta property="og:image" content="([^"]+)">/)?.[1];
      assert.equal(ogImage, expected, `${file}: the sharing picture is not the guide's own`);

      const there = await access(path.join(ROOT, guideOgImagePath(page, lang))).then(() => true, () => false);
      assert.ok(there, `${file}: the sharing picture is missing — run: node scripts/gen-guide-og-images.mjs`);
    }
  }
});

test('the other pages keep the brand picture', async () => {
  const guides = new Set([...GUIDES.map((g) => g.path), GUIDE_HUB.path]);

  for (const file of await sitePages()) {
    const name = file.includes('/') ? file.split('/')[1] : file;
    if (guides.has(name)) continue;

    const html = await readPage(file);
    assert.match(
      html,
      /<meta property="og:image" content="https:\/\/www\.tzero-jp\.com\/assets\/images\/og-image\.png">/,
      `${file}: the sharing picture is not the brand one`,
    );
  }
});

test('no page promises reviews it does not have', async () => {
  /* The old copy called the examples "真實評價" — real reviews. It
     was not true then and it is not true now, so the words are gone
     as well as the markup. */
  for (const file of await sitePages()) {
    const html = withoutComments(await readPage(file));
    assert.doesNotMatch(html, /真實評價/, `${file}: still says 真實評價`);
    assert.doesNotMatch(html, /顧客真實評價/, `${file}: still says 顧客真實評價`);
    assert.doesNotMatch(html, /aggregateRating/, `${file}: still marks up a rating`);
  }
});

test('the pages that ask not to be indexed say so', async () => {
  const html = await readPage('404.html');
  assert.match(html, /<meta name="robots" content="noindex,follow">/);
});

/* ---------- the structured data a crawler reads ---------- */

test('the structured data is in the markup, not only in the script', async () => {
  for (const file of await sitePages()) {
    const html = await readPage(file);

    for (const m of html.matchAll(
      /<script type="application\/ld\+json"([^>]*)>([\s\S]*?)<\/script>/g,
    )) {
      const attrs = m[1];
      const body = m[2].trim();
      const key = attrs.match(/data-i18n-json="([^"]+)"/)?.[1];

      assert.ok(body.length > 0, `${file}: the structured data block is empty — run: node scripts/gen-jsonld.mjs`);
      let data;
      try {
        data = JSON.parse(body);
      } catch (e) {
        assert.fail(`${file}: the structured data is not valid JSON — ${e.message}`);
      }
      assert.ok(data['@graph'] || data['@type'], `${file}: the structured data has no nodes`);
      if (key) {
        const graph = JSON.parse(i18n.zh[key])['@graph'];
        assert.deepEqual(
          data['@graph'],
          graph,
          `${file}: the structured data does not match data.js["${key}"]`,
        );
      }
    }
  }
});

test('every page a crawler is told to read has structured data', async () => {
  for (const file of await sitePages()) {
    if (NOT_IN_SITEMAP.includes(file)) continue;
    const html = await readPage(file);
    const m = html.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/);
    assert.ok(m, `${file}: no structured data at all`);
    let data;
    try {
      data = JSON.parse(m[1]);
    } catch (e) {
      assert.fail(`${file}: the structured data is not valid JSON — ${e.message}`);
    }
    const graph = data['@graph'] || [data];
    assert.ok(graph.length > 0, `${file}: the structured data is empty`);
  }
});

/* ---------- the markup itself ---------- */

test('every page opens and closes the same number of divs', async () => {
  for (const file of await sitePages()) {
    const html = await readPage(file);
    const tag = /<div\b[^>]*>|<\/div>/g;
    let depth = 0;
    let lowest = 0;
    let match;
    while ((match = tag.exec(html)) !== null) {
      if (match[0] === '</div>') depth--;
      else depth++;
      if (depth < lowest) lowest = depth;
    }
    assert.equal(depth, 0, `${file}: ${depth} div(s) are never closed`);
    assert.equal(lowest, 0, `${file}: a </div> has no matching <div>`);
  }
});

/* ---------- the sitemap ---------- */

/* The pages that are published but must not be indexed: the error page
   and the old catch-all product page, whose products each have a page
   of their own. */
const NOT_IN_SITEMAP = ['404.html', 'product.html'];

test('the sitemap lists every page, and only pages that exist', async () => {
  const xml = (await readFile(path.join(ROOT, 'sitemap.xml'), 'utf8')).replace(/\r\n/g, '\n');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

  assert.ok(!locs.some((u) => u.includes('?')), 'the sitemap still lists query-string URLs');

  /* Every page, in every language. */
  for (const page of PAGES) {
    for (const lang of LANGS) {
      const url = pageUrl(SITE, lang, page.path);
      assert.ok(locs.includes(url), `${lang}: ${page.path || '/'} is not in the sitemap`);
    }
  }

  /* And nothing that is not there. */
  for (const loc of locs) {
    const rest = loc.replace(`${SITE}/`, '');
    const file = rest === '' ? 'index.html' : rest.endsWith('/') ? `${rest}index.html` : rest;
    const there = await access(path.join(ROOT, file)).then(() => true, () => false);
    assert.ok(there, `the sitemap lists ${loc}, which does not exist`);
  }
});

test('the sitemap does not list the same address twice', async () => {
  const xml = (await readFile(path.join(ROOT, 'sitemap.xml'), 'utf8')).replace(/\r\n/g, '\n');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const seen = new Set();
  for (const loc of locs) {
    assert.ok(!seen.has(loc), `${loc} is in the sitemap twice`);
    seen.add(loc);
  }
});

test('the pages that ask not to be indexed are not in the sitemap', async () => {
  const xml = (await readFile(path.join(ROOT, 'sitemap.xml'), 'utf8')).replace(/\r\n/g, '\n');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

  for (const file of NOT_IN_SITEMAP) {
    assert.ok(!locs.includes(`${SITE}/${file}`), `${file} is in the sitemap but asks not to be indexed`);
    const html = await readPage(file);
    assert.match(html, /<meta name="robots" content="noindex,follow">/, `${file}: no noindex`);
  }
});

test('every page in the sitemap says when it last changed', async () => {
  const xml = (await readFile(path.join(ROOT, 'sitemap.xml'), 'utf8')).replace(/\r\n/g, '\n');
  const dates = [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
  assert.ok(dates.length, 'the sitemap has no lastmod');
  for (const date of dates) {
    /* Bing asks for a full ISO 8601 timestamp — the day on its own
       is valid, but too coarse to schedule a recrawl with. */
    assert.match(date, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/,
      `lastmod is not a full timestamp: ${date}`);
    assert.ok(!Number.isNaN(Date.parse(date)), `lastmod is not a real time: ${date}`);
    assert.ok(Date.parse(date) <= Date.now() + 60_000, `lastmod is in the future: ${date}`);
  }
});

test('the sitemap on disk is the one the script would write', async () => {
  /* If somebody edited the sitemap by hand, or the generator is out
     of date, the file and the script disagree. The file is the one
     that goes to the search engine, so it is the file that has to
     be right. */
  const site = await loadSite();
  const { text } = await sitemapFor(site.url);
  const onDisk = (await readFile(path.join(ROOT, 'sitemap.xml'), 'utf8')).replace(/\r\n/g, '\n');
  assert.equal(onDisk, text, 'sitemap.xml has been edited by hand, or the generator is out of date');
});

test('the sitemap names the pictures on each page', async () => {
  /* A sitemap may name the pictures that belong to a page. That is
     how a product shot reaches the image results instead of only
     the page it happens to sit on. */
  const xml = (await readFile(path.join(ROOT, 'sitemap.xml'), 'utf8')).replace(/\r\n/g, '\n');

  for (const block of xml.match(/<url>[\s\S]*?<\/url>/g) || []) {
    const loc = block.match(/<loc>([^<]+)<\/loc>/)?.[1];
    const pictures = [...block.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map((m) => m[1]);
    assert.ok(pictures.length, `${loc}: the sitemap names no pictures for this page`);
  }
});

test('the pictures the sitemap names are really there', async () => {
  const xml = (await readFile(path.join(ROOT, 'sitemap.xml'), 'utf8')).replace(/\r\n/g, '\n');
  const images = [...xml.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map((m) => m[1]);
  assert.ok(images.length, 'the sitemap names no pictures at all');

  for (const image of images) {
    const file = image.replace(`${SITE}/`, '');
    const there = await access(path.join(ROOT, file)).then(() => true, () => false);
    assert.ok(there, `the sitemap names ${image}, which does not exist`);
  }
});
