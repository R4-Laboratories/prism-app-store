// The store's page. The model decides which apps are listed and in what order; this file reads the catalog
// (catalog.js, written from the Prism registry's index by tools/catalog.mjs), asks the model, and shows the answers.
// No rule lives here (R1): the categories and marks are the catalog's data, and every list keeps the model's order.
//
// The protocol, one request and one answer, both plain text, every number six decimal digits:
//   admit <passed> <total>                         answer: listed | hidden
//   order <stars> <examples> <stars> <examples>    answer: first | second | tie
//   anything else                                  answer: invalid request
// A tie is only ever two identical keys (Contract.tie_only_for_equal_keys); the page then keeps the fingerprints'
// order, so the same index always shows the same page.
const { invoke } = globalThis.prism;
const catalog = globalThis.catalog ?? { apps: [] };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const six = (n) => String(n).padStart(6, '0');
const first = (s) => { const t = String(s ?? '').split(/(?<=\.)\s/)[0].trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
const byKey = new Map(catalog.apps.map((app) => [app.fingerprint, app]));
// Each category's icon, written out whole: the build bundles only the icons it finds named in the page's files.
const ICONS = {
  Discover: '<span data-slot="icon" data-icon="sparkles" aria-hidden="true"></span>',
  Games: '<span data-slot="icon" data-icon="gamepad-2" aria-hidden="true"></span>',
  Finance: '<span data-slot="icon" data-icon="wallet" aria-hidden="true"></span>',
  'Health & Fitness': '<span data-slot="icon" data-icon="dumbbell" aria-hidden="true"></span>',
  Events: '<span data-slot="icon" data-icon="calendar" aria-hidden="true"></span>',
  Commerce: '<span data-slot="icon" data-icon="truck" aria-hidden="true"></span>',
  'Developer Tools': '<span data-slot="icon" data-icon="terminal" aria-hidden="true"></span>',
  Security: '<span data-slot="icon" data-icon="shield-check" aria-hidden="true"></span>',
  Community: '<span data-slot="icon" data-icon="users" aria-hidden="true"></span>',
  Utilities: '<span data-slot="icon" data-icon="sliders-horizontal" aria-hidden="true"></span>',
};
const OTHER = '<span data-slot="icon" data-icon="grid-3x3" aria-hidden="true"></span>';
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
let listed = [];
let categories = [];

async function admitted(app) {
  const answer = await invoke(`admit ${six(app.passed)} ${six(app.total)}`);
  if (answer !== 'listed' && answer !== 'hidden') throw new Error(answer);
  return answer === 'listed';
}

async function before(a, b) {
  const answer = await invoke(`order ${six(a.stars)} ${six(a.total)} ${six(b.stars)} ${six(b.total)}`);
  if (answer === 'first') return true;
  if (answer === 'second') return false;
  if (answer === 'tie') return a.fingerprint < b.fingerprint;
  throw new Error(answer);
}

// Merge sort, so the page asks the model about n log n pairs and nothing else decides the order.
async function sorted(list) {
  if (list.length < 2) return list;
  const middle = list.length >> 1;
  const [left, right] = [await sorted(list.slice(0, middle)), await sorted(list.slice(middle))];
  const out = [];
  while (left.length && right.length) out.push((await before(left[0], right[0])) ? left.shift() : right.shift());
  return [...out, ...left, ...right];
}

// The pieces every view is made of.
const icon = (app, size) => `<img src="${esc(app.icon)}" alt="" class="${size} rounded-xl border object-cover shrink-0">`;
// Open runs the app in a holospace, by the SHA-256 the index names its holo by and where it is published: the
// holospace takes the bytes only if they are that name. The holospace running this store opens it, in place or in
// its host's window. An app the index names no holo for opens its own page instead.
const HOLOSPACE = 'https://hologram-technologies.github.io/holospace-shell/space.html';
const opens = (app) => (app.holo ? `${HOLOSPACE}#${new URLSearchParams({ app: `sha256:${app.holo.sha256}`, holo: app.holo.url })}` : app.live);
const open = (app, variant = 'secondary') => `<a data-slot="button" data-variant="${variant}" data-size="sm" class="rounded-full px-4" href="${esc(opens(app))}" target="_blank" rel="noopener" aria-label="Open ${esc(app.name)}">Open</a>`;
const glyph = (name) => ICONS[name] ?? OTHER;
const heading = (text, to) => to
  ? `<h2><button type="button" class="inline-flex items-center gap-1 text-2xl font-display font-semibold tracking-tight cursor-pointer" data-category="${esc(to)}">${esc(text)}<span data-slot="icon" data-icon="chevron-right" class="text-muted-foreground" aria-hidden="true"></span></button></h2>`
  : `<h2 class="text-2xl font-display font-semibold tracking-tight">${esc(text)}</h2>`;

function row(app) {
  return `<div data-slot="item" role="listitem" class="px-0">
    <button type="button" class="flex flex-1 min-w-0 items-center gap-3 text-start cursor-pointer" data-key="${esc(app.fingerprint)}">
      ${icon(app, 'size-16')}
      <div data-slot="item-content" class="min-w-0">
        <div data-slot="item-title" class="text-base w-full min-w-0"><span class="block min-w-0 truncate">${esc(app.name)}</span></div>
        <p data-slot="item-description" class="truncate">${esc(first(app.purpose))}</p>
      </div>
    </button>
    <div data-slot="item-actions">${open(app)}</div>
  </div>`;
}
const rows = (list) => `<div data-slot="item-group" role="list" class="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">${list.map(row).join('')}</div>`;

function hero(apps) {
  const slides = apps.map((app, i) => `<div class="grid items-center gap-8 md:grid-cols-5" data-slide="${i}"${i ? ' hidden' : ''}>
      <div class="grid gap-3 md:col-span-2">
        <p class="text-xs font-semibold uppercase tracking-caps text-brand">${esc(app.category)}</p>
        <h2 class="font-display text-4xl font-bold tracking-display text-balance">${esc(app.name)}</h2>
        <p class="text-lg text-muted-foreground text-pretty line-clamp-3">${esc(first(app.purpose))}</p>
        <div class="flex items-center gap-3 pt-2">${open(app, 'default')}<button type="button" data-slot="button" data-variant="ghost" data-size="sm" class="rounded-full" data-key="${esc(app.fingerprint)}">Details</button></div>
      </div>
      <button type="button" class="md:col-span-3 cursor-pointer" data-key="${esc(app.fingerprint)}" aria-label="${esc(app.name)}">
        ${app.card ? `<img src="${esc(app.card)}" alt="" class="w-full aspect-video rounded-xl border object-cover shadow-overlay">` : `<span class="grid w-full aspect-video place-items-center rounded-xl border bg-muted">${icon(app, 'size-24')}</span>`}
      </button>
    </div>`).join('');
  const dots = apps.length > 1 ? `<div class="flex justify-center gap-2 pt-6" role="group" aria-label="Featured apps">${apps.map((app, i) => `<button type="button" class="size-2 rounded-full cursor-pointer ${i ? 'bg-foreground/20' : 'bg-foreground'}" data-dot="${i}" aria-label="${esc(app.name)}"${i ? '' : ' aria-current="true"'}></button>`).join('')}</div>` : '';
  return `<section data-slot="card" class="p-8 md:p-12" aria-roledescription="carousel" aria-label="Featured" id="hero">${slides}${dots}</section>`;
}

function editorial(apps) {
  return `<div class="grid gap-5 md:grid-cols-3">${apps.map((app) => `<button type="button" class="grid gap-3 content-start text-start cursor-pointer" data-key="${esc(app.fingerprint)}">
      ${app.card ? `<img src="${esc(app.card)}" alt="" class="w-full aspect-video rounded-xl border object-cover">` : `<span class="grid w-full aspect-video place-items-center rounded-xl border bg-muted">${icon(app, 'size-16')}</span>`}
      <p class="text-xs font-semibold uppercase tracking-caps text-muted-foreground">${esc(app.category)}</p>
      <h3 class="text-xl font-semibold leading-snug">${esc(app.name)}</h3>
      <p class="text-muted-foreground line-clamp-2">${esc(first(app.purpose))}</p>
    </button>`).join('')}</div>`;
}

function tiles() {
  return `<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">${categories.map(([name, apps]) => `<button type="button" data-slot="card" class="flex-row items-center gap-3 p-5 cursor-pointer text-start" data-category="${esc(name)}">
      <span class="grid size-10 place-items-center rounded-lg bg-muted">${glyph(name)}</span>
      <span class="grid flex-1 min-w-0"><span class="font-semibold truncate">${esc(name)}</span><span class="text-sm text-muted-foreground">${apps.length} app${apps.length === 1 ? '' : 's'}</span></span>
      <span data-slot="icon" data-icon="chevron-right" class="text-muted-foreground" aria-hidden="true"></span>
    </button>`).join('')}</div>`;
}

// The views: Discover, one per category, and an app's own page over them.
function draw() {
  const names = ['Discover', ...categories.map(([name]) => name)];
  $('categories').setAttribute('role', 'tablist');
  $('categories').innerHTML = names.map((name, i) => `<button data-slot="tabs-trigger" type="button" role="tab" id="tab-${slug(name)}" aria-controls="panel-${slug(name)}" class="gap-2" data-state="${i ? 'inactive' : 'active'}" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${glyph(name)}${esc(name)}</button>`).join('');
  const discover = `<div data-slot="tabs-content" id="panel-discover" class="grid gap-12 pt-8">
      <h1 class="font-display text-5xl font-bold tracking-display">Discover</h1>
      ${hero(listed.slice(0, 3))}
      ${listed.length > 3 ? editorial(listed.slice(3, 6)) : ''}
      <section class="grid gap-5">${heading('Top apps')}${rows(listed)}</section>
      <section class="grid gap-5">${heading('Browse by category')}${tiles()}</section>
    </div>`;
  const panels = categories.map(([name, apps]) => `<div data-slot="tabs-content" id="panel-${slug(name)}" class="grid gap-8 pt-8" hidden>
      <header class="grid gap-1"><h1 class="font-display text-5xl font-bold tracking-display">${esc(name)}</h1><p class="text-muted-foreground">${apps.length} app${apps.length === 1 ? '' : 's'}</p></header>
      ${rows(apps)}
    </div>`).join('');
  $('panels').innerHTML = discover + panels;
  for (const panel of $('panels').children) { panel.setAttribute('role', 'tabpanel'); panel.setAttribute('aria-labelledby', panel.id.replace('panel-', 'tab-')); }
}

// The category tabs are drawn after the page loads, so the store switches them itself: one selected, its panel
// shown, and the arrow keys, Home and End moving between them as a tab list does.
function selectTab(trigger, focus = false) {
  for (const t of $('categories').children) {
    const on = t === trigger;
    t.dataset.state = on ? 'active' : 'inactive';
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !on;
  }
  closeMore();
  fitTabs();
  if (focus) (trigger.hidden ? $('more') : trigger).focus();
}

// No sideways scrolling: the tabs that fit the row are shown, in order, and the rest wait under More at its end.
// When the chosen tab is one of those, More says its name, so where you are is always in sight. Measured again
// whenever the row's width changes: a wider window or a folded sidebar brings tabs back.
function fitTabs() {
  const row = $('tab-row');
  const tabs = [...$('categories').children];
  if (!tabs.length) return;
  for (const t of tabs) t.hidden = false;
  $('more').hidden = false;
  const room = row.clientWidth - $('more').offsetWidth - 8;
  const gap = 4;
  let used = 0;
  const away = [];
  for (const t of tabs) {
    used += t.offsetWidth + gap;
    if (used > room) away.push(t);
  }
  if (!away.length) { $('more').hidden = true; return; }
  for (const t of away) t.hidden = true;
  const chosen = away.find((t) => t.getAttribute('aria-selected') === 'true');
  $('more-label').textContent = chosen ? chosen.textContent.trim() : 'More';
  $('more').dataset.variant = chosen ? 'secondary' : 'ghost';
  $('more-menu').innerHTML = away.map((t) => `<button type="button" role="menuitem" data-slot="button" data-variant="ghost" data-size="sm" class="justify-start gap-2" data-tab="${t.id}">${t.innerHTML}</button>`).join('');
}
function closeMore() { $('more-menu').hidden = true; $('more').setAttribute('aria-expanded', 'false'); }
function toggleMore() {
  const open = $('more-menu').hidden;
  $('more-menu').hidden = !open;
  $('more').setAttribute('aria-expanded', String(open));
  if (open) $('more-menu').querySelector('button')?.focus();
}

function showCategory(name) {
  closeApp();
  const trigger = [...$('categories').children].find((b) => b.getAttribute('aria-controls') === `panel-${slug(name)}`);
  if (trigger) selectTab(trigger);
  scrollTo({ top: 0 });
}

let backTo = null;
function openApp(app) {
  backTo = scrollY;
  const kb = app.holo?.bytes ? Math.max(1, Math.round(app.holo.bytes / 1024)) : null;
  let cells = 0;
  // A thin line between facts, none before the first.
  const fact = (label, value, caption) => { const edge = cells++ ? "border-l" : ""; return `<div class="grid gap-1 px-5 text-center min-w-0 ${edge}"><p class="text-xs font-medium uppercase tracking-caps text-muted-foreground-subtle">${label}</p><p class="text-2xl font-semibold tabular-nums truncate">${value}</p><p class="text-sm text-muted-foreground truncate">${caption}</p></div>`; };
  $('app').innerHTML = `
    <div><button type="button" data-slot="button" data-variant="ghost" data-size="sm" id="back"><span data-slot="icon" data-icon="chevron-left" aria-hidden="true"></span>Back</button></div>
    <header class="flex flex-wrap items-center gap-8">
      ${icon(app, 'size-24')}
      <div class="grid flex-1 gap-1 min-w-0">
        <h1 id="app-name" class="font-display text-4xl font-bold tracking-display">${esc(app.name)}</h1>
        <p class="text-lg text-muted-foreground">${esc(first(app.purpose))}</p>
        <div class="flex items-center gap-3 pt-3">${open(app, 'default')}<span data-slot="status" data-tone="success">Verified</span></div>
      </div>
    </header>
    <div class="grid grid-cols-2 gap-y-5 border-t border-b py-5 md:grid-cols-5">
      ${fact('Stars', app.stars, 'on GitHub')}
      ${fact('Tests', `${app.passed}/${app.total}`, 'pass')}
      ${fact('Category', `<button type="button" class="cursor-pointer" data-category="${esc(app.category)}">${glyph(app.category)}</button>`, esc(app.category))}
      ${fact('Developer', `<span data-slot="icon" data-icon="user" aria-hidden="true"></span>`, esc(app.owner || 'unknown'))}
      ${fact('Size', kb ?? '–', kb ? 'KB' : '')}
    </div>
    <section class="grid gap-3 max-w-prose">${heading('About')}<p class="text-muted-foreground text-pretty">${esc(app.purpose)}</p></section>
    ${app.proposition ? `<section class="grid gap-3 max-w-prose">${heading('Guarantee')}<div data-slot="card" class="p-5"><p class="text-pretty">${esc(app.proposition)}</p></div></section>` : ''}
    ${app.card ? `<section class="grid gap-3">${heading('Preview')}<img src="${esc(app.card)}" alt="${esc(app.name)}" class="w-full max-w-2xl aspect-video rounded-xl border object-cover"></section>` : ''}
    ${app.repository ? `<p><a data-slot="button" data-variant="link" class="p-0" href="${esc(app.repository)}" target="_blank" rel="noopener">Source code<span data-slot="icon" data-icon="arrow-up-right" aria-hidden="true"></span></a></p>` : ''}`;
  $('browse').hidden = true;
  $('app').hidden = false;
  scrollTo({ top: 0 });
  $('back').focus();
}
function closeApp() {
  if ($('app').hidden) return;
  $('app').hidden = true;
  $('browse').hidden = false;
  if (backTo !== null) scrollTo({ top: backTo });
}

// The featured carousel turns every 6 seconds, rests while it is pointed at or focused, and never moves for a
// reader who asks for reduced motion.
let slide = 0;
let resting = false;
function show(i) {
  const hero = $('hero');
  if (!hero) return;
  slide = i;
  for (const s of hero.querySelectorAll('[data-slide]')) s.hidden = Number(s.dataset.slide) !== i;
  for (const d of hero.querySelectorAll('[data-dot]')) {
    const on = Number(d.dataset.dot) === i;
    d.classList.toggle('bg-foreground', on);
    d.classList.toggle('bg-foreground/20', !on);
    d.toggleAttribute('aria-current', on);
  }
}
setInterval(() => {
  const hero = $('hero');
  if (!hero || resting || !$('app').hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const count = hero.querySelectorAll('[data-slide]').length;
  if (count > 1) show((slide + 1) % count);
}, 6000);
document.addEventListener('pointerover', (event) => { resting = !!event.target.closest('#hero'); });
document.addEventListener('focusin', (event) => { resting = !!event.target.closest('#hero'); });

document.addEventListener('click', (event) => {
  if (event.target.closest('#more')) return toggleMore();
  const pick = event.target.closest('[data-tab]');
  if (pick) { closeApp(); return selectTab($(pick.dataset.tab), true); }
  if (!event.target.closest('#more-menu')) closeMore();
  const tab = event.target.closest('[data-slot="tabs-trigger"]');
  if (tab) { closeApp(); return selectTab(tab); }
  const dot = event.target.closest('[data-dot]');
  if (dot) return show(Number(dot.dataset.dot));
  if (event.target.closest('#back')) return closeApp();
  const to = event.target.closest('[data-category]');
  if (to) return showCategory(to.dataset.category);
  const key = event.target.closest('[data-key]');
  if (key && byKey.has(key.dataset.key)) openApp(byKey.get(key.dataset.key));
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { if (!$('more-menu').hidden) { closeMore(); return $('more').focus(); } return closeApp(); }
  const tab = event.target.closest?.('[data-slot="tabs-trigger"]');
  if (!tab) return;
  const all = [...$('categories').children];
  const at = all.indexOf(tab);
  const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  selectTab(all[(to + all.length) % all.length], true);
});

(async () => {
  try {
    const answers = await Promise.all(catalog.apps.map(admitted));
    listed = await sorted(catalog.apps.filter((_, i) => answers[i]));
    // Categories in the order their best app holds, each keeping the model's order within it.
    const groups = new Map();
    for (const app of listed) groups.set(app.category, [...(groups.get(app.category) ?? []), app]);
    categories = [...groups];
    if (listed.length) { draw(); fitTabs(); new ResizeObserver(() => fitTabs()).observe($("tab-row")); }
    else $('state').innerHTML = '<div data-slot="empty"><h3>No apps yet</h3><p>Apps appear here once the Prism registry has checked them.</p></div>';
  } catch (error) {
    $('state').innerHTML = `<div data-slot="alert" data-variant="destructive" role="alert"><p data-slot="alert-title">The store could not list its apps</p><p data-slot="alert-description">${esc(error.message)}</p></div>`;
  } finally {
    $('main').removeAttribute('aria-busy');
  }
})();
