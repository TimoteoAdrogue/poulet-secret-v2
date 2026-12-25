# Poulet Secret V2: the making of the burger of the month

Staging: https://timoteoadrogue.github.io/poulet-secret-v2/ (noindex). V1: https://timoteoadrogue.github.io/poulet-secret/

The page is one scroll through the making of their Raclette burger, cut only from the restaurant's own two reels: each
ingredient goes on as its name comes up, the raclette slides off its pan, the bun goes on, then the price and the
countdown. The cheese floods the screen and the rest (favourites, menu with photos, reviews, story, address, contact) is a
yellow template. French, German and English, from the client's own translations.

- `docs/` is the published site. No build step.
- `docs/assets/film.js`: draws the shot frames on a canvas from the native scroll position, one unit of t per
  `[data-film]` section. Only the shots near the reader are loaded. On wide screens a portrait shot melts into the paper on
  the copy's side. `data-join` marks a shot filmed from the same spot as the one before (match cut, no dissolve);
  `data-hold` is the last shot, held under the price. `window.__film.set(t)` puts it at any t.
- `docs/assets/site.js`: opening hours sign, countdown, languages, menu tabs and "Menu" prices, recipe line, phone bar.
- `docs/assets/i18n.json`: `{ French: [German, English] }`; `"*"` is the burger's description.
- `tools/film.py`: reels to frames (burned-in captions removed, in-betweens, one grade). `--look` previews.
- `tools/check.mjs <url>`: layout at six screen sizes, links, sign, countdown, languages. About 20 s; run it on its own.
- `tools/shots.mjs <url> <outdir> 1440x900 0.3 2.5 11.35`: headless screenshots at any t.

## Every month

1. Put the new reel in `source/reels/`, edit `SHOTS` in `tools/film.py`, run it.
2. `docs/index.html`: the film sections (one per shot), the recipe line, the `#secret` card (price, `data-until`), the
   `#item-…` dish in the menu. Add the new description to `i18n.json`.
3. `node tools/check.mjs http://localhost:8790/`.

When `data-until` passes, the price card, countdown and menu entry go by themselves and "Poulet Secret Stars" takes the
card's place. The film itself stays until step 1 is done.
Holidays: add the closing days to `CLOSED` in `site.js`; every sign on the page skips them.

Footage and photos: the client's own. Font: Mona Sans (SIL OFL).
