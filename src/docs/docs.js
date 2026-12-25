import { GROUPS, PAGES, VERSIONS } from './manifest.js';
import { renderMarkdown } from './markdown.js';
import { buildSearchIndex, searchDocs } from './search.js';

const $ = (s) => document.querySelector(s);
const root = document.documentElement;
const pageMap = new Map(PAGES.map((p) => [p.id, p]));
const searchIndex = buildSearchIndex(PAGES);

const sidebarNav = $('#sidebar-nav');
const articleEl = $('#doc-article');
const breadcrumbEl = $('#doc-breadcrumb');
const titleEl = $('#doc-title');
const summaryEl = $('#doc-summary');
const pagerEl = $('#doc-pager');
const tocListEl = $('#doc-toc-list');
const searchInput = $('#doc-search');
const searchClear = $('#search-clear');
const searchResults = $('#search-results');
const menuBtn = $('#menu-btn');
const backdrop = $('#doc-backdrop');

let activeObserver = null;
let currentPageId = null;

function setVersionSummary() {
  $('#ver-app').textContent = VERSIONS.appVersion;
  $('#ver-fw').textContent = VERSIONS.firmwareVersion;
  $('#ver-meta').textContent = `Protocol v${VERSIONS.protocolVersion}, schema v${VERSIONS.configSchemaVersion}`;
}

function renderSidebar() {
  const frag = document.createDocumentFragment();
  for (const group of GROUPS) {
    const groupPages = PAGES.filter((p) => p.group === group);
    if (!groupPages.length) continue;
    const section = document.createElement('div');
    section.className = 'sidebar-group';
    const heading = document.createElement('p');
    heading.className = 'sidebar-group-title';
    heading.textContent = group;
    section.append(heading);
    for (const page of groupPages) {
      const a = document.createElement('a');
      a.className = 'sidebar-link';
      a.href = `#${page.id}`;
      a.dataset.page = page.id;
      a.textContent = page.title;
      section.append(a);
    }
    frag.append(section);
  }
  sidebarNav.replaceChildren(frag);
}

function parseHash() {
  const raw = location.hash.replace(/^#/, '');
  if (!raw) return { pageId: PAGES[0].id, headingId: null };
  const slash = raw.indexOf('/');
  const pageId = slash >= 0 ? raw.slice(0, slash) : raw;
  const headingId = slash >= 0 ? raw.slice(slash + 1) : null;
  if (!pageMap.has(pageId)) return { pageId: PAGES[0].id, headingId: null };
  return { pageId, headingId: headingId || null };
}

function setSidebarOpen(open) {
  root.classList.toggle('sidebar-open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  backdrop.hidden = !open;
}

function renderPager(pageId) {
  const idx = PAGES.findIndex((p) => p.id === pageId);
  const items = [];
  if (idx > 0) {
    const prev = PAGES[idx - 1];
    const a = document.createElement('a');
    a.className = 'pager-link prev';
    a.href = `#${prev.id}`;
    const dir = document.createElement('span');
    dir.className = 'pager-dir';
    dir.textContent = 'Previous';
    const title = document.createElement('span');
    title.className = 'pager-title';
    title.textContent = prev.title;
    a.append(dir, title);
    items.push(a);
  }
  if (idx >= 0 && idx < PAGES.length - 1) {
    const next = PAGES[idx + 1];
    const a = document.createElement('a');
    a.className = 'pager-link next';
    a.href = `#${next.id}`;
    const dir = document.createElement('span');
    dir.className = 'pager-dir';
    dir.textContent = 'Next';
    const title = document.createElement('span');
    title.className = 'pager-title';
    title.textContent = next.title;
    a.append(dir, title);
    items.push(a);
  }
  pagerEl.replaceChildren(...items);
}

function renderToc(pageId, headings) {
  if (activeObserver) {
    activeObserver.disconnect();
    activeObserver = null;
  }
  const links = headings.map((h) => {
    const a = document.createElement('a');
    a.className = `toc-link level-${h.level}`;
    a.href = `#${pageId}/${h.id}`;
    a.dataset.target = h.id;
    a.textContent = h.text;
    return a;
  });
  tocListEl.replaceChildren(...links);

  if (!links.length || !('IntersectionObserver' in window)) return;
  const headingEls = headings.map((h) => document.getElementById(h.id)).filter(Boolean);
  const setActive = (id) => {
    for (const a of links) a.classList.toggle('active', a.dataset.target === id);
  };
  if (headingEls[0]) setActive(headingEls[0].id);

  activeObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) setActive(visible[0].target.id);
    },
    { rootMargin: '-76px 0px -65% 0px', threshold: 0.1 }
  );
  for (const el of headingEls) activeObserver.observe(el);
}

function wireCopyButtons() {
  articleEl.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const code = btn.closest('.code-block')?.querySelector('code')?.textContent ?? '';
      const done = () => {
        btn.textContent = 'Copied';
        btn.classList.add('copied');
        setTimeout(() => {
          btn.textContent = 'Copy';
          btn.classList.remove('copied');
        }, 1500);
      };
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(code).then(done).catch(() => {});
      }
    });
  });
}

function renderRoute(scrollBehavior = 'auto') {
  const { pageId, headingId } = parseHash();
  const page = pageMap.get(pageId);
  const changedPage = pageId !== currentPageId;

  if (changedPage) {
    currentPageId = pageId;
    document.title = `${page.title} - OctoPad Docs`;
    breadcrumbEl.replaceChildren(document.createTextNode(`${page.group} / `), Object.assign(document.createElement('strong'), { textContent: page.title }));
    titleEl.textContent = page.title;
    summaryEl.textContent = page.summary;

    const { html, headings } = renderMarkdown(page.markdown, page.id);
    articleEl.innerHTML = html;
    wireCopyButtons();
    renderToc(page.id, headings);
    renderPager(page.id);

    sidebarNav.querySelectorAll('.sidebar-link').forEach((a) => {
      if (a.dataset.page === page.id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  setSidebarOpen(false);

  if (headingId) {
    const target = document.getElementById(headingId);
    if (target) {
      target.scrollIntoView({ behavior: scrollBehavior, block: 'start' });
      return;
    }
  }
  if (changedPage) {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}

function renderSearch(query) {
  const trimmed = query.trim();
  searchClear.hidden = !trimmed;
  if (!trimmed) {
    searchResults.hidden = true;
    searchResults.replaceChildren();
    return;
  }
  const hits = searchDocs(searchIndex, trimmed, 8);
  searchResults.hidden = false;
  if (!hits.length) {
    const empty = document.createElement('p');
    empty.className = 'search-empty';
    empty.textContent = `No matches for "${trimmed}".`;
    searchResults.replaceChildren(empty);
    return;
  }
  const frag = document.createDocumentFragment();
  for (const hit of hits) {
    const a = document.createElement('a');
    a.className = 'search-hit';
    a.href = hit.href;
    const pageLabel = document.createElement('span');
    pageLabel.className = 'search-hit-page';
    pageLabel.textContent = hit.heading ? `${hit.pageTitle} > ${hit.heading}` : hit.group;
    const title = document.createElement('span');
    title.className = 'search-hit-title';
    title.textContent = hit.heading || hit.pageTitle;
    const snippet = document.createElement('span');
    snippet.className = 'search-hit-snippet';
    snippet.textContent = hit.snippet;
    a.append(pageLabel, title, snippet);
    a.addEventListener('click', () => {
      searchInput.value = '';
      renderSearch('');
      setSidebarOpen(false);
    });
    frag.append(a);
  }
  searchResults.replaceChildren(frag);
}

function focusSearch() {
  if (matchMedia('(max-width: 860px), (max-height: 540px)').matches) {
    setSidebarOpen(true);
  }
  setTimeout(() => searchInput.focus(), 20);
}

// Event bindings
menuBtn.addEventListener('click', () => setSidebarOpen(!root.classList.contains('sidebar-open')));
backdrop.addEventListener('click', () => setSidebarOpen(false));
$('#search-trigger').addEventListener('click', focusSearch);
searchInput.addEventListener('input', () => renderSearch(searchInput.value));
searchClear.addEventListener('click', () => {
  searchInput.value = '';
  renderSearch('');
  searchInput.focus();
});

addEventListener('keydown', (e) => {
  const inField = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !inField) {
    e.preventDefault();
    focusSearch();
  } else if (e.key === 'Escape') {
    if (searchInput.value) {
      searchInput.value = '';
      renderSearch('');
    }
    if (document.activeElement === searchInput) searchInput.blur();
    setSidebarOpen(false);
  }
});

addEventListener('hashchange', () => renderRoute('smooth'));

// Initial render
setVersionSummary();
renderSidebar();
renderRoute('auto');

// Optional live release tags from GitHub API (falls back silently to versions.json).
Promise.allSettled([
  fetch('https://api.github.com/repos/SamVivan1/octopad-rs/releases/latest').then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
  fetch('https://api.github.com/repos/SamVivan1/octopad-firmware/releases/latest').then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
]).then(([appRes, fwRes]) => {
  if (appRes.status === 'fulfilled' && appRes.value?.tag_name) {
    const tag = appRes.value.tag_name.replace(/^v/, '');
    $('#ver-app').textContent = tag === VERSIONS.appVersion ? tag : `${VERSIONS.appVersion} (rel ${tag})`;
  }
  if (fwRes.status === 'fulfilled' && fwRes.value?.tag_name) {
    $('#ver-fw').textContent = fwRes.value.tag_name.replace(/^v/, '');
  }
});
