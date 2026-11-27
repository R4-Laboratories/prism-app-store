# Prism App Store

Every Prism app that verifies, in one place. Which apps are listed, and in what
order, is decided by this app's own model, whose rules Lean's kernel proves.

Built with `npx prism-code@latest init`, from the canonical
[UOR Prism template](https://github.com/UOR-Foundation/template).

## What the model proves

The model is `app/src/Contract.lex.tex`. Its claims are registered in
`model/ids.toml`, specified in `features/suites/store.feature`, and listed in
the generated `CONFORMANCE.md`.

| ID | Claim | Theorems |
| --- | --- | --- |
| AS-01 | An app is listed exactly when it declares at least one example and every one passes | `listed_needs_every_example`, `listed_needs_an_example`, `every_pass_is_listed` |
| AS-02 | Apps are ordered by stars, then by examples; the order is antisymmetric and ties only identical keys | `more_stars_first`, `examples_break_star_ties`, `order_is_antisymmetric`, `tie_only_for_equal_keys` |
| AS-03 | Any other request is answered `invalid request` | `accepts_exactly_a_request` |

The protocol is plain text, every number six digits:

```
admit <passed> <total>                         -> listed | hidden
order <stars> <examples> <stars> <examples>    -> first | second | tie
anything else                                  -> invalid request
```

## How it stays populated

A Prism View has no network wherever it runs, so the store cannot read the
index itself. `tools/catalog.mjs` reads the
[Prism registry's index](https://uor-foundation.github.io/prism-registry/index/current.json)
([UOR-Foundation/prism-registry](https://github.com/UOR-Foundation/prism-registry): every app made with
`npx prism-code@latest init`, found on GitHub, rebuilt from source, verified and addressed by BLAKE3)
the way `<prism-frame>` does (the pointer, then the snapshot it names, used only
when its SHA-256 matches) and writes `app/view/catalog.js`, carrying each app's
icon as data, and the store's one line for it (`tools/taglines.json`, by its
repository; an app with none shows its own first sentence). That file is data
only; the page asks the model about every app.

Each app's cover is a picture of it running, taken by `tools/covers.mjs` with no hand in it. The workflow opens
every listed app in the holospace in headless Chromium, exactly as the store opens it, and pictures it once it has
drawn. Covers are kept by each holo's SHA-256, so only a new or changed app is pictured again. An app that never
draws keeps its icon. The feature and the stories show covers, and every line is held to two rows.

What Discover shows first, the feature and then the stories, is published beside the store as `featured.json`, with
each pick's cover in `covers/`, so a page outside the store can show the same apps; Foundry's Home shows the first
four. `tools/featured.mjs` writes it after each build by asking the holo that build made, through
`app/view/discover.js`, the same file the store's page runs. Nothing chooses an app twice.

What the store shows is curated in three data files under `tools/`. `withheld.json` names apps it does not list, each with
its reason. For now it lists only apps with a working interface of their own: no kernels, nothing that opens
blank, no bare request forms. `categories.json` names each listed app's category. `external.json` names playable
games that publish no Prism holo yet. They are shown after every verified app, labelled Not verified, and open their
own site. None of this changes what the model decides about verified apps.

An app missing from `categories.json` gets a category read from its own name
and first sentence (Finance, Games, Security and so on, else Utilities). An app
whose icon is the template's default gets a mark of its own instead: a line
glyph read the same way, or its initials, on a tile coloured by its
fingerprint. Both are presentation. Which apps are listed, and their order,
are only ever the model's answers.

`.github/workflows/catalog.yml` runs every ten minutes, and on a `prism-registry-index` dispatch. When the index differs from
the one the published store was built from (its `index.txt`), it writes the
catalog again, runs `check`, `build` and `verify`, and publishes the verified
holo to GitHub Pages. Every app made with `npx prism-code@latest init` appears here once the
registry has verified it (it runs every fifteen minutes), with no hand edit and
nothing to add to the app. The `catalog.js` committed here is a snapshot
for local runs; the published store carries its own.

## Run it

```sh
node tools/catalog.mjs        # read the index into app/view/catalog.js
npx prism-code check          # the model checks and every theorem is proved
npx prism-code build          # write the holo and replay every vector
npx prism-code verify         # judge what was built
npx prism-code run            # serve it locally
```

## Known limits

Inside a holospace, a View is sandboxed with no way to navigate its window, so
the Open buttons work on the store's own page and under `prism-code run`, but
not yet inside the holospace shell. The index's star counts and example tallies
are the registry's report; the model decides from them, it does not re-run each
app.

## For coding agents

[AGENTS.md](AGENTS.md) holds rules R1 to R6 and the order of work.
[TEMPLATE-VERIFICATION.md](TEMPLATE-VERIFICATION.md) records this repository's
gate and planted defects.

Licensed under [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE).
