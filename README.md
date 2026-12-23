# Secret Santa

Plain HTML, CSS and JavaScript. No build step.

## Try it
Open `index.html`. Until Supabase is connected the site is in preview mode: groups and links work only in the browser that made them.

## Go live
1. In Supabase, open the SQL editor, paste `supabase.sql`, run it once.
2. Put your project URL and anon key in `js/config.js`. Both are safe to publish: the tables refuse all direct access.
3. Upload this folder to any static host over https (Netlify, Vercel, Cloudflare Pages, GitHub Pages).

## Where things are
| File | Job |
|---|---|
| `index.html`, `js/landing.js` | Scroll story |
| `create.html`, `js/create.js` | Names, draw, links |
| `reveal.html`, `js/reveal.js` | Gift box; links look like `reveal.html#<token>` |
| `js/store.js` | All backend calls, plus preview mode |
| `supabase.sql` | Tables, draw, checks, permissions |
| `test/supabase_test.sql` | Rule checks. On a scratch database only: `psql -f test/supabase_test.sql` |

## Credits
Scene artwork was modelled and rendered for this project. Moon and brick/wood textures: three.js examples.
Reindeer icon by Delapouite, game-icons.net (CC BY 3.0). Sleigh icon by Font Awesome (CC BY 4.0). Both modified.
Fonts: Mountains of Christmas (Apache 2.0), Poppins (OFL). Libraries in `vendor/`: GSAP, Lenis, canvas-confetti.
