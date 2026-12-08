/* ===========================================================
   scripts/lib/newspages.mjs — the news pages, and how many there are.

   The site used to show the newest few posts and stop. Everything
   older sat in the feed file, where no visitor could reach it and
   no crawler could read it. The news is now split over as many
   addresses as it needs — news.html, news-2.html, news-3.html —
   and each one shows its own handful of posts.

   How many pages there are depends on how many posts the feed
   holds, so this file reads the feed. That is the one thing here
   that touches the disk: everything else is worked out from it.

   The words the pages need are here too, in the three languages.
   They are not in assets/js/data.js because these pages are drawn
   by the generator, not swapped in the browser — the same way the
   buying guides carry their own words.

   Pure apart from reading the feed file.
   =========================================================== */

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { i18n } from '../../assets/js/data.js';
import { photoPicture, SIZES } from '../../assets/js/photos.js';
import { sortByDate } from './feed.mjs';
import { escapeAttr, escapeText } from './html.mjs';
import { ROOT } from './site.mjs';

const FEED_FILE = path.join(ROOT, 'assets', 'data', 'news.json');
const LOCAL_FILE = path.join(ROOT, 'assets', 'data', 'news.local.json');

/* How many posts a page shows. */
export const POSTS_PER_PAGE = 5;

/* The posts a page shows are the ones from a social network. The
   hand-written brand cards — the launch announcement, the shop
   card — are page furniture, and they ride along on the first
   page however long the feed gets. */
const SOCIAL_SOURCES = ['facebook', 'instagram'];

/** Whether a post is one of the social posts, or a hand-written card. */
export function isCurated(post) {
  return !SOCIAL_SOURCES.includes(String(post?.source || '').toLowerCase());
}

/**
 * The posts the feed holds, newest first.
 *
 * news.json is what the pages read, so it is the source of truth.
 * When it is empty — before the first sync — the hand-written cards
 * are used instead, so that the pages are never empty.
 */
export function feedPosts() {
  for (const file of [FEED_FILE, LOCAL_FILE]) {
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8'));
      const posts = Array.isArray(raw.posts) ? raw.posts : [];
      if (posts.length) return sortByDate([...posts]);
    } catch (e) {
      /* No file, or no posts in it — try the next one. */
    }
  }
  return [];
}

/** How many pages the posts need. */
export function newsPageCount(posts = feedPosts()) {
  const social = posts.filter((p) => !isCurated(p)).length;
  return Math.max(1, Math.ceil(social / POSTS_PER_PAGE));
}

/**
 * The addresses of the news pages.
 *
 * The first one is news.html — the address the site has always had.
 * The rest are news-2.html, news-3.html and so on.
 */
export function newsPagePaths(posts = feedPosts()) {
  const total = newsPageCount(posts);
  return Array.from({ length: total }, (_, i) => (i === 0 ? 'news.html' : `news-${i + 1}.html`));
}

/** Which page an address is — news.html is the first, news-2.html the second. */
export function newsPageNumber(pagePath) {
  const m = String(pagePath || '').match(/^news(?:-(\d+))?\.html$/);
  if (!m) return 1;
  return m[1] ? Number(m[1]) : 1;
}

/**
 * The posts one page shows.
 *
 * The social posts are split into pages of five; the hand-written
 * cards ride along on the first page.
 */
export function postsForPage(posts, pageNumber) {
  const social = posts.filter((p) => !isCurated(p));
  const curated = posts.filter(isCurated);
  const start = (pageNumber - 1) * POSTS_PER_PAGE;
  const slice = social.slice(start, start + POSTS_PER_PAGE);
  if (!slice.length) return curated;
  return pageNumber === 1 ? [...slice, ...curated] : slice;
}

/* ---------- the words ---------- */

/* What the pager says, in the three languages. */
const PAGER = {
  zh: { prev: '上一頁', next: '下一頁', page: '第 {n} 頁，共 {total} 頁', label: '最新動態分頁' },
  en: { prev: 'Previous', next: 'Next', page: 'Page {n} of {total}', label: 'News pages' },
  ja: { prev: '前へ', next: '次へ', page: '全{total}ページ中{n}ページ目', label: '最新ニュースのページ' },
};

/** The pager's words in one language, with the numbers filled in. */
export function pagerWords(lang, page, total) {
  const w = PAGER[lang] || PAGER.zh;
  return {
    prev: w.prev,
    next: w.next,
    page: w.page.replace('{n}', String(page)).replace('{total}', String(total)),
    label: w.label,
  };
}

/**
 * What is added to the title and the description of a page after
 * the first — so that no two of them say exactly the same thing.
 */
export function pageSuffix(lang, page, total) {
  if (page <= 1) return '';
  const w = PAGER[lang] || PAGER.zh;
  const text = w.page.replace('{n}', String(page)).replace('{total}', String(total));
  if (lang === 'en') return ` (${text})`;
  return `（${text}）`;
}

/**
 * The pager under the list: a link to the page before, the numbers,
 * and a link to the page after.
 *
 * The links are real addresses, so a crawler can follow them and a
 * visitor can share one. They are written into the page, not drawn
 * by a script, for the same reason.
 */
export function pagerMarkup(lang, page, total, paths) {
  const w = pagerWords(lang, page, total);
  const parts = [];

  if (page > 1) {
    parts.push(
      `    <a class="news-pager__link news-pager__link--prev" href="${paths[page - 2]}" rel="prev">${w.prev}</a>`,
    );
  } else {
    parts.push('    <span class="news-pager__link news-pager__link--prev is-disabled" aria-hidden="true">&nbsp;</span>');
  }

  const numbers = paths
    .map((p, i) => {
      const n = i + 1;
      if (n === page) {
        return `      <span class="news-pager__number is-current" aria-current="page">${n}</span>`;
      }
      return `      <a class="news-pager__number" href="${p}">${n}</a>`;
    })
    .join('\n');
  parts.push(numbers);

  if (page < total) {
    parts.push(
      `    <a class="news-pager__link news-pager__link--next" href="${paths[page]}" rel="next">${w.next}</a>`,
    );
  } else {
    parts.push('    <span class="news-pager__link news-pager__link--next is-disabled" aria-hidden="true">&nbsp;</span>');
  }

  return [
    `  <nav class="news-pager" aria-label="${w.label}">`,
    `    <p class="news-pager__count">${w.page}</p>`,
    '    <div class="news-pager__numbers">',
    parts.join('\n'),
    '    </div>',
    '  </nav>',
  ].join('\n');
}

/**
 * One of a post's fields in one language, falling back to the Chinese
 * source — the same rule the pages use.
 */
export function fieldOf(post, field, lang) {
  const localised = post?.[`${field}_${lang}`];
  if (localised != null && localised !== '') return localised;
  return post?.[field] ?? '';
}

/**
 * The headline of a post in one language, falling back to the Chinese
 * source — the same rule the pages use.
 */
export function titleOf(post, lang) {
  return fieldOf(post, 'title', lang);
}

/* ---------- the cards ---------- */

/* Where the "follow" button goes when a post names no page of its
   own. The same address assets/js/news.js falls back to. */
const FALLBACK_PAGE_URL = 'https://www.facebook.com/Tzerohk';

/** The address of the page the feed belongs to. */
export function feedPageUrl() {
  for (const file of [FEED_FILE, LOCAL_FILE]) {
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8'));
      if (raw.page && raw.page.url) return raw.page.url;
    } catch (e) {
      /* No file, or no address in it — try the next one. */
    }
  }
  return FALLBACK_PAGE_URL;
}

/* The two network icons. The same drawings as the ones in
   assets/js/news.js, which redraws these cards when the page loads —
   so the copy here is what a crawler reads, not what a visitor
   sees, and the two cannot drift apart on screen. */
const FB_ICON =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
  '<path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z"/>' +
  '</svg>';

const IG_ICON =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
  '<path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.85-.07-3.252-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.059 1.689.073 4.948.073 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.785-2.619 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 8.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>' +
  '</svg>';

/** A word the cards need, in one language. */
function word(lang, key) {
  const cur = i18n[lang];
  if (cur && cur[key] != null) return cur[key];
  const zh = i18n.zh;
  if (zh && zh[key] != null) return zh[key];
  const en = i18n.en;
  if (en && en[key] != null) return en[key];
  return key;
}

/**
 * One post as a card, in one language.
 *
 * The same shape assets/js/news.js builds in the browser: the picture
 * with its network on it, the date, the headline, the summary, and
 * the two buttons. The words are written in, so a crawler that runs
 * no script reads the post; the script then redraws the same card
 * from the feed, which is what a visitor sees.
 *
 * The card is not given the `reveal` class the script adds — that
 * class hides a card until a script shows it, and this one has to be
 * there whether or not a script runs.
 */
export function newsCardHtml(post, lang, pageUrl = FALLBACK_PAGE_URL) {
  const suffix = String(post?.source || '') === 'Instagram' ? '.instagram' : '';
  const title = titleOf(post, lang) || word(lang, `home.news.latest.title${suffix}`);
  const excerpt = fieldOf(post, 'excerpt', lang);
  const permalink = post?.permalink || pageUrl;
  const cta = fieldOf(post, 'cta', lang) || word(lang, `home.news.cta${suffix}`);
  const link = post?.link || permalink;
  const source = post?.source || word(lang, 'home.news.source');
  const icon = post?.source === 'Instagram' ? IG_ICON
    : (post?.source === 'HKTVmall' || post?.source === 'Watsons') ? ''
      : FB_ICON;

  const picture = post?.image
    ? photoPicture(post.image, { alt: title, sizes: SIZES.news, width: 1200, height: 1200, loading: 'lazy' })
    : '';

  const lines = [
    '      <article class="news-card" data-news-card>',
    `        <a class="news-card__media${post?.image ? '' : ' news-card__media--empty'}" href="${escapeAttr(permalink)}" target="_blank" rel="noopener" aria-label="${escapeAttr(title)}">`,
  ];
  if (picture) lines.push(`          ${picture}`);
  lines.push(
    `          <span class="news-card__source">${icon}<span>${escapeText(source)}</span></span>`,
    '        </a>',
    '        <div class="news-card__body">',
  );
  if (post?.datePublished) lines.push(`          <span class="news-card__date">${escapeText(post.datePublished)}</span>`);
  lines.push(`          <h3 class="news-card__title">${escapeText(title)}</h3>`);
  if (excerpt) lines.push(`          <p class="news-card__excerpt">${escapeText(excerpt)}</p>`);
  lines.push(
    '          <div class="news-card__actions">',
    `            <a class="btn btn--primary btn--sm" href="${escapeAttr(link)}" target="_blank" rel="noopener">${escapeText(cta)}</a>`,
  );
  /* A hand-written card — the launch announcement, the shop card —
     is not a post on a page, so it gets no "follow" button. */
  if (post?.follow !== false) {
    const followUrl = post?.followUrl || pageUrl;
    lines.push(
      `            <a class="btn btn--ghost btn--sm" href="${escapeAttr(followUrl)}" target="_blank" rel="noopener">${escapeText(word(lang, `home.news.follow${suffix}`))}</a>`,
    );
  }
  lines.push(
    '          </div>',
    '        </div>',
    '      </article>',
  );
  return lines.join('\n');
}

/** The cards of one news page, as markup. */
export function newsCardsHtml(posts, lang, pageUrl = feedPageUrl()) {
  return posts.map((post) => newsCardHtml(post, lang, pageUrl)).join('\n\n');
}

/**
 * The structured data of one news page: the breadcrumb and the list
 * of the posts that page shows.
 *
 * The shape comes from the block in assets/js/data.js, so that the
 * three languages agree with each other; the list is then narrowed
 * to the posts this page shows. The structured data has to describe
 * what a visitor can see — a list of every post in the feed would
 * describe a page that is not there.
 */
export function newsGraphFor({ siteUrl, lang, pagePath, posts }) {
  const base = JSON.parse(i18n[lang]?.['seo.jsonld.news'] || '{"@graph":[]}');
  const graph = base['@graph'] || [];

  const crumbs = graph.find((n) => n['@type'] === 'BreadcrumbList');
  if (crumbs && Array.isArray(crumbs.itemListElement) && crumbs.itemListElement.length) {
    const last = crumbs.itemListElement[crumbs.itemListElement.length - 1];
    last.item = `${siteUrl}${pagePath}`;
  }

  const list = graph.find((n) => n['@type'] === 'ItemList');
  if (list) {
    list.itemListElement = posts.map((post, i) => {
      const item = { '@type': 'ListItem', position: i + 1 };
      if (post.datePublished) item.datePublished = post.datePublished;
      item.url = post.permalink || siteUrl;
      item.name = titleOf(post, lang);
      return item;
    });
    list.numberOfItems = posts.length;
    list.itemListOrder = 'https://schema.org/ItemListOrderDescending';
  }

  return base;
}
