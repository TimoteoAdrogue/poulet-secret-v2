# Poulet Secret — V2 (the burger build)

Staging: https://timoteoadrogue.github.io/poulet-secret-v2/ (noindex). V1: https://timoteoadrogue.github.io/poulet-secret/

The whole page is one scroll from the bare bun to the finished **Burger Spicy**, built live in WebGL:
bun sliced → fillet floured and fried → cheddar poured from above (after their Cheesy Bacon reel) until it
overflows and floods the screen, and the site turns into a cheddar-yellow template → lettuce cut and dropped →
chilli sliced → sauce zigzag → top bun and flag → the burger flies off for the menu, story and address, and lands
back for the contact.

- `docs/` is the published site. No build step.
- `docs/assets/main.js`: the scene. `pose(t)` is a pure function of the scroll position `t` (one unit per
  `[data-scene]` section), so jumps, reversals and deep links land on exact states. Everything is modelled in code
  (lathe buns, a morphing fried fillet, a draped cheddar puddle, instanced lettuce, a chef's knife); no AI imagery.
- `docs/assets/site.js`: opening hours, menu tabs and "Menu" prices, the ink of the bar and recipe line.
  `ORDER_URL` re-enables every "Commander" button once the client gives a working ordering link.
- Copy is verbatim from their site, TV menu and hours (`source/SOURCE.md`). The "+ L'Original · MCB…" lines
  under each ingredient are cross-references read off their own menu.
- Check: `node tools/shots.mjs <url> <outdir> 1440x900 0.5 2.5 3.6 7.55` (headless Chrome screenshots at any t).

Font: Mona Sans (SIL OFL). 3D: three.js r169 (MIT, `docs/assets/vendor/three-LICENSE.txt`). Photos: the client's own.
