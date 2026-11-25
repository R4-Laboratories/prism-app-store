// The store's page. The model decides which apps are listed and in what order; this file reads the catalog
// (catalog.js, written from the Prism registry's index by tools/catalog.mjs), asks the model, and shows the answers.
// No rule lives here (R1).
//
// The protocol, one request and one answer, both plain text, every number six decimal digits:
//   admit <passed> <total>                         answer: listed | hidden
//   order <stars> <examples> <stars> <examples>    answer: first | second | tie
//   anything else                                  answer: invalid request
// A tie is only ever two identical keys (Contract.tie_only_for_equal_keys); the page then keeps the fingerprints'
// order, so the same index always shows the same page.
const { invoke } = globalThis.prism;
const catalog = globalThis.catalog ?? { apps: [], rejected: 0 };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const six = (n) => String(n).padStart(6, '0');
const byKey = new Map(catalog.apps.map((app) => [app.fingerprint, app]));
let listed = [];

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

const short = (fp) => `blake3:${fp.slice(0, 6)}…${fp.slice(-4)}`;
const passLine = (app) => `${app.passed} of ${app.total} examples pass`;
const icon = (app, size) =>
  app.icon
    ? `<img src="${esc(app.icon)}" alt="" class="${size} rounded-lg border object-cover shrink-0">`
    : `<span data-slot="avatar" data-name="${esc(app.name)}" data-tone="tint" aria-hidden="true"></span>`;
const card = (app, shape) =>
  app.card
    ? `<img src="${esc(app.card)}" alt="" class="w-full ${shape} object-cover">`
    : `<div class="w-full ${shape} grid place-items-center bg-muted">${app.icon ? `<img src="${esc(app.icon)}" alt="" class="size-16 rounded-xl object-cover">` : `<span data-slot="avatar" data-size="lg" data-name="${esc(app.name)}" aria-hidden="true"></span>`}</div>`;

function hero(app) {
  $('hero').innerHTML = app
    ? `<article data-slot="card" class="grid md:grid-cols-2 gap-0 p-0 overflow-hidden" aria-labelledby="hero-title">
        <button type="button" class="block self-center cursor-pointer" data-key="${esc(app.fingerprint)}" aria-label="Details of ${esc(app.name)}">${card(app, 'aspect-video')}</button>
        <div class="grid content-center gap-4 p-8">
          <p data-slot="eyebrow">Featured</p>
          <h3 id="hero-title" class="font-display text-3xl font-semibold tracking-tight text-balance">${esc(app.name)}</h3>
          <p class="text-muted-foreground line-clamp-3 text-pretty">${esc(app.purpose)}</p>
          <span data-slot="status" data-tone="success">${passLine(app)}</span>
          <div class="flex flex-wrap items-center gap-3">
            <a data-slot="button" data-size="lg" href="${esc(app.live)}" target="_blank" rel="noopener">Open <span data-slot="icon" data-icon="arrow-up-right" aria-hidden="true"></span></a>
            <button data-slot="button" data-variant="outline" data-size="lg" type="button" data-key="${esc(app.fingerprint)}">Details</button>
            <span class="font-mono text-xs text-muted-foreground-subtle">${short(app.fingerprint)}</span>
          </div>
        </div>
      </article>`
    : '';
}

function grid(list, query) {
  $('grid').innerHTML = list.length
    ? list
        .map(
          (app) => `<li>
        <article data-slot="card" class="h-full gap-0 p-0 overflow-hidden transition hover:shadow-md hover:border-border-strong">
          <button type="button" class="grid h-full text-start cursor-pointer" data-key="${esc(app.fingerprint)}">
            ${card(app, 'aspect-video')}
            <span class="flex items-center gap-3 px-5 pt-4">
              ${icon(app, 'size-8')}
              <span class="grid min-w-0">
                <span class="font-semibold truncate">${esc(app.name)}</span>
                <span class="text-xs text-muted-foreground truncate">${esc(app.owner)}</span>
              </span>
            </span>
            <span class="flex items-center justify-between gap-3 px-5 pt-3 pb-5">
              <span data-slot="status" data-tone="success">${app.passed}/${app.total} pass</span>
              <span class="font-mono text-xs text-muted-foreground-subtle">${short(app.fingerprint)}</span>
            </span>
          </button>
        </article>
      </li>`,
        )
        .join('')
    : `<li class="col-span-full"><div data-slot="empty"><h3>No app matches “${esc(query)}”</h3><p>Try a shorter word or an owner's name.</p></div></li>`;
}

function render() {
  const q = ($('q').value || $('q-small').value).trim().toLowerCase();
  const list = q ? listed.filter((a) => [a.name, a.purpose, a.owner, a.address, a.fingerprint].some((f) => String(f).toLowerCase().includes(q))) : listed;
  hero(q ? null : list[0]);
  grid(q ? list : list.slice(1), q);
  $('all-title').textContent = q ? `${list.length} result${list.length === 1 ? '' : 's'}` : 'All apps';
}

function detail(app) {
  $('detail-title').textContent = app.name;
  $('detail-owner').textContent = `by ${app.owner || 'unknown'} · holo://${app.address}`;
  $('detail-icon').innerHTML = icon(app, 'size-12');
  $('detail-body').innerHTML = `
    <div class="rounded-lg overflow-hidden border">${card(app, 'aspect-video')}</div>
    <p class="text-sm text-muted-foreground text-pretty">${esc(app.purpose)}</p>
    ${app.proposition ? `<div data-slot="alert" data-variant="success"><span data-slot="icon" data-icon="shield-check" aria-hidden="true"></span><p data-slot="alert-title">What its model guarantees</p><p data-slot="alert-description">${esc(app.proposition)}</p></div>` : ''}
    <div class="grid grid-cols-3 gap-3">
      <div data-slot="stat"><p data-slot="stat-label">Examples</p><p data-slot="stat-value" class="tabular-nums">${app.passed}/${app.total}</p></div>
      <div data-slot="stat"><p data-slot="stat-label">Size</p><p data-slot="stat-value" class="tabular-nums">${app.holo?.bytes ? `${Math.max(1, Math.round(app.holo.bytes / 1024))} KB` : '–'}</p></div>
      <div data-slot="stat"><p data-slot="stat-label">Stars</p><p data-slot="stat-value" class="tabular-nums">${app.stars}</p></div>
    </div>
    <dl class="grid gap-3 text-sm">
      <div class="grid gap-1"><dt class="text-muted-foreground">Fingerprint</dt><dd class="font-mono text-xs break-words">blake3:${esc(app.fingerprint)}</dd></div>
      ${app.holo ? `<div class="grid gap-1"><dt class="text-muted-foreground">Holo</dt><dd class="font-mono text-xs break-words">sha256:${esc(app.holo.sha256)}</dd></div>` : ''}
      ${app.repository ? `<div class="grid gap-1"><dt class="text-muted-foreground">Source</dt><dd><a data-slot="button" data-variant="link" class="p-0" href="${esc(app.repository)}" target="_blank" rel="noopener">${esc(app.repository.replace('https://github.com/', ''))}</a></dd></div>` : ''}
    </dl>
    <a data-slot="button" data-size="lg" href="${esc(app.live)}" target="_blank" rel="noopener">Open ${esc(app.name)} <span data-slot="icon" data-icon="arrow-up-right" aria-hidden="true"></span></a>`;
  $('detail').showModal();
}

document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-key]');
  if (el && byKey.has(el.dataset.key)) detail(byKey.get(el.dataset.key));
});
document.addEventListener('keydown', (event) => {
  const typing = ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
  if (event.key === '/' && !typing) {
    event.preventDefault();
    (getComputedStyle($('q')).display === 'none' ? $('q-small') : $('q')).focus();
  }
});
for (const id of ['q', 'q-small']) $(id).addEventListener('input', render);

(async () => {
  try {
    const answers = await Promise.all(catalog.apps.map(admitted));
    listed = await sorted(catalog.apps.filter((_, i) => answers[i]));
    const hidden = catalog.apps.length - listed.length;
    $('sub').innerHTML = `<strong class="text-foreground">${listed.length}</strong> verified apps, listed and ordered by this app's proved model.`;
    $('note').textContent =
      `Read from the Prism registry's index ${catalog.index ? catalog.index.slice(0, 12) + '…' : ''}, checked against its SHA-256. ` +
      `${catalog.rejected} submitted app${catalog.rejected === 1 ? '' : 's'} did not verify at the registry` +
      (hidden ? `, and the model hid ${hidden} more whose examples do not all pass.` : '.');
    if (listed.length) render();
    else $('grid').innerHTML = '<li class="col-span-full"><div data-slot="empty"><h3>No verified apps yet</h3><p>Apps appear here once the registry has checked them.</p></div></li>';
  } catch (error) {
    $('sub').textContent = 'The model could not be asked.';
    $('grid').innerHTML = `<li class="col-span-full"><div data-slot="alert" data-variant="destructive" role="alert"><p data-slot="alert-title">The store could not list its apps</p><p data-slot="alert-description">${esc(error.message)}</p></div></li>`;
  } finally {
    $('main').removeAttribute('aria-busy');
  }
})();
