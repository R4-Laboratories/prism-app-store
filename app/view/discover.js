// What the Discover page shows first, in one place for the two that show it: this store's page (app.js) and the
// list the store publishes beside itself (tools/featured.mjs writes featured.json), which Foundry's Home shows as
// its Featured row. Neither decides anything here: which apps are listed, and in what order, are the model's
// answers, asked through `invoke` (one request, one plain-text answer; the protocol is in app.js). A classic script,
// so the page loads it before app.js and Node imports it as it is; it adds `discover` to the global object.
(() => {
  const six = (n) => String(n).padStart(6, '0');
  // An app's opening sentence, whole, in the publisher's words; and its line: the store's few plain words for what
  // it does for you (catalog tagline), else that sentence.
  const first = (s) => { const t = String(s ?? '').split(/(?<=\.)\s/)[0].trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
  const line = (app) => app.tagline || first(app.purpose);

  async function admitted(invoke, app) {
    const answer = await invoke(`admit ${six(app.passed)} ${six(app.total)}`);
    if (answer !== 'listed' && answer !== 'hidden') throw new Error(answer);
    return answer === 'listed';
  }

  async function before(invoke, a, b) {
    const answer = await invoke(`order ${six(a.stars)} ${six(a.total)} ${six(b.stars)} ${six(b.total)}`);
    if (answer === 'first') return true;
    if (answer === 'second') return false;
    if (answer === 'tie') return a.fingerprint < b.fingerprint;
    throw new Error(answer);
  }

  // Merge sort, so the model is asked about n log n pairs and nothing else decides the order.
  async function sorted(invoke, list) {
    if (list.length < 2) return list;
    const middle = list.length >> 1;
    const [left, right] = [await sorted(invoke, list.slice(0, middle)), await sorted(invoke, list.slice(middle))];
    const out = [];
    while (left.length && right.length) out.push((await before(invoke, left[0], right[0])) ? left.shift() : right.shift());
    return [...out, ...left, ...right];
  }

  // The feature: these three, in this order, as far as the store shows them, by repository name (whoever publishes
  // it); the first three apps otherwise. The stories under it are the next four apps, the feature's left out.
  const FEATURED = ['prism-serpent', 'uor-cs1.618', 'frontiers-and-foundations'];

  // The catalog's apps the model lists, in its order, then the unverified games; and of those, the feature and the
  // stories, as Discover shows them.
  async function choose(invoke, catalog) {
    const answers = [];
    for (const app of catalog.apps) answers.push(await admitted(invoke, app));
    const listed = await sorted(invoke, catalog.apps.filter((_, i) => answers[i]));
    const shown = [...listed, ...(catalog.external ?? [])];
    const picks = FEATURED.map((repo) => shown.find((app) => (app.repository ?? '').toLowerCase().split('/').pop() === repo)).filter(Boolean);
    const feature = picks.length ? picks : listed.slice(0, 3);
    const stories = listed.filter((app) => !feature.includes(app)).slice(0, 4);
    return { listed, shown, feature, stories };
  }

  globalThis.discover = Object.freeze({ first, line, choose });
})();
