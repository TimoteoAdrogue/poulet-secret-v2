# Poulet Secret — V2 (the making of the Cheesy Bacon, on real footage)

Staging: https://timoteoadrogue.github.io/poulet-secret-v2/ (noindex). V1: https://timoteoadrogue.github.io/poulet-secret/

The page is one scroll through the making of their Cheesy Bacon, on real filmed footage only: a crispy-chicken
hero, then the buns onto the griddle, the frying, the sauce, the bacon, the burger set on their paper, the cheddar
poured over it and the bacon bits (their own reel), ending on their real burger with its price. Then the cheddar
floods the screen and the rest of the site (menu, story, address, contact) is a cheddar-yellow template.

- `docs/` is the published site. No build step.
- `docs/assets/film.js`: draws the shot frames on a canvas from the native scroll position (no wheel smoothing),
  one unit of t per `[data-film]` section; frame blending, dissolves between shots, the hold on the last frame and the
  SVG cheddar flood. On wide screens the portrait shots (the crunch and their reel) fill the screen's height and run off
  its edge; their side towards the copy melts into a plate made from their own edge, out of focus, so shot and copy are
  one frame rather than an image beside text. It repaints only when t moves (or a frame arrives, or the hero loops), and sizes the canvas from
  its own 100lvh box so a phone's toolbar never stretches it. It adds `film-on` to `<html>`: without it (no JS, or a
  failure) the canvas stays hidden and the copy reads over the black sections. `window.__film.set(t)` puts it at any t.
  Land, pour and bits are one locked reel shot of one burger: their joins are match cuts (`REEL`, `joins`), so keep them on a still burger.
- `tools/check.mjs <url>`: cards clear, burger continuous, menu readable by wheel and by link, at five screen sizes.
- Display type on the film cards scales with the height as well as the width, so every card clears the bar from
  2560x1300 down to 1280x600 laptops; phones held sideways get the copy beside the footage, as on desktop.
- `docs/assets/film/<shot>/{d,m}/`: WebP frames, desktop and phone crops, made by `python3 tools/film.py <clips folder>`
  (one warm grade for every clip). The bun and bacon frames were lifted afterwards with Pillow (gamma, colour).
- `docs/assets/site.js`: opening hours, menu tabs and "Menu" prices, the ink of the bar and recipe line.
  `ORDER_URL` re-enables every "Commander" button once the client gives a working ordering link.
- Copy is verbatim from their site, TV menu and hours (`source/SOURCE.md`).
- Check: `node tools/shots.mjs <url> <outdir> 1440x900 0.4 2.5 6.5 8.4` (headless screenshots at any t; uses a local or
  npx-cached Playwright, and installed Chrome or else Playwright's Chromium).

Footage: the client's own Instagram reel (Cheesy Bacon, with @urstory.ch) for the burger, the pour and the bacon bits;
Pexels (free licence, no attribution required): 9829921 (crunch), 12282853 (buns and bacon on the griddle),
3192360 (frying), 7008581 (sauce bottle). Font: Mona Sans (SIL OFL). Photos: the client's own.
Note: their reel's caption says the Cheesy Bacon was available until 31 October 2026.
