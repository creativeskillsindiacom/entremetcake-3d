# Entremetcake — entremets, layer by layer

A scroll-driven 3D showcase for French entremets, built on the same engine and choreography as the Lay's "Crunch Lab" concept (Vite · Three.js · GSAP ScrollTrigger · Lenis).

```
npm install
npm run dev
```

## Sections

| Section | What happens |
| --- | --- |
| Preloader | A bare mousse cake gets glazed as assets load, with chocolate shards, gold leaf and raspberries swirling around it. Then the first slice is cut and the page appears. |
| Flavours (hero) | 9 glazed 3D entremets on an arc over flavour-coloured rings. Drag, use the arrows or autoplay; click the centre cake to slide its slice out. |
| Inside | Four scroll chapters that follow how an entremet is built: glaze → mousse → insert → base. The slice slides out and callouts name each layer for the active flavour. |
| Storm | Shards, gold leaf and berries cross the screen. |
| Grab a Cake | Tilt cards; + adds a petit gâteau to your box. |
| Build-a-Box | Pick 3 petits gâteaux, $28.50 → $24.00. |
| Vitrine | Cakes on a glass shelf that wobble like mousse; tap one to spin it and see it sliced. |
| Q&A / Join | Storage, serving, allergens, glaze. The email form is concept-only. |

## Where things live

- `src/flavors.js` — the 9 entremets: colours, glaze finish (mirror / velvet), layer colours and names, decorations, prices.
- `src/cake.js` — 3D entremet modelled on real patisserie cakes: one low 8" drum (or a dome) with straight sides, a clean mirror or velvet finish, a crumb / nut / pearl collar round the base, a crescent of decor on top, a thin gold board, and a slice that slides out to show base, crunch, two inserts and mousse.
- `src/textures.js` — generated cross-section and glaze textures.
- `src/ingredients.js` — procedural raspberries, pistachios, mango, cherries, macarons, gold leaf and so on.
- `src/bits.js` — the instanced shards / gold / berries.
- `src/scene.js` — the one WebGL scene behind the page; `src/story.js`, `src/shop.js`, `src/rack.js`, `src/hero.js` drive each section.

## Research behind the content

- Entremet structure (base → crunch → insert → mousse → glaze), inserts pressed in frozen, crémeux served cold: [dessertisans.com](https://dessertisans.com/insight/what-is-an-entremet/), [parisgourmet.com](https://www.parisgourmet.com/blog/what-is-entremet), [Callebaut — The Architecture of Entremets](https://www.callebaut.com/system/files/2026-02/Cal_The%20Architecture%20of%20Entremets_preview_only%20US.pdf), [honestcooking.com](https://honestcooking.com/banana-dulcey-entremet/), [Dacquoise (Wikipedia)](https://en.wikipedia.org/wiki/Dacquoise)
- Popular flavours (chocolate, raspberry, caramel, strawberry; chocolate-hazelnut; red fruits; matcha; mango-passion; pistachio-raspberry; yuzu): [delifrance.com](https://delifrance.com/blog/post/layer-cakes-the-dessert-that-ticks-every-box), [aftouch-cuisine.com](https://aftouch-cuisine.com/cat4-recettes/entremets.html), [lapatisseriecyrillignac.com](https://lapatisseriecyrillignac.com/en/pastries/548-saint-honore-raspberry-pistachio-lignac.html), [lejournaldupatissier.com](https://www.lejournaldupatissier.com/praline-yuzu-entremets), [laduree.fr](https://laduree.fr/en/our-pastries-and-entremets)
- Finishes (mirror glaze on a cake frozen to −18°C, velvet spray, gold leaf): [patissland.fr](https://patissland.fr/en/collections/spray-velours), [Barry Callebaut — velvet sprays](https://www.barry-callebaut.com/en-US/artisans/ibc/adding-color-and-texture-frozen-desserts-velvet-sprays)

Prices ($68 for an 8-inch entremet that serves 8–10, $9.50 a petit gâteau) are placeholders. Set the real ones in `src/flavors.js`.

## Look and lighting

- `src/studio.js`: a product-photography studio used as the environment map (dark cyclorama with softboxes and strip lights), plus a shadow-casting key light. The mirror glaze picks up crisp softbox highlights, as in a real cake shoot.
- `src/textures.js`: procedural PBR maps: marbled glaze colour with a wavy normal map, fine velvet spray grain, and a cross-section with sponge pores, crunch flakes and aerated mousse (each with its own normal map).
- Tone mapping is Khronos PBR Neutral, so glaze colours stay true.

## 3D cake models

The cakes come from `.glb` models in `public/models/` (Blender exports, Draco-compressed), listed in `public/models/manifest.json`:

- `cakes`: the whole cake for each flavour id, e.g. `raspberry-pistachio.glb`. Loaded during the preloader.
- `cuts`: the same cake with a slice taken out, e.g. `raspberry-pistachio_cut.glb`. The cake's meshes end in `_cake`, and the slice's meshes sit under a node named `slice_pivot`, placed beside the cake. Cut models load in the background after the page appears. The site finds the gap and the slice tip, then animates the slice from inside the gap to its spot beside the cake.
- `ingredients` (optional): models for the floating ingredients, keyed by type from `src/ingredients.js`.

Models are centred and scaled automatically (the gold board = the cake's footprint), and the cut model reuses its whole model's scale so the two swap without a jump. Any flavour without a model falls back to the procedural cake in `src/cake.js`. `MODEL_GAP_ANGLE` in `src/models.js` is the slice direction measured on the supplied models; if a re-export changes it, the console warns and that cut model uses its own measurement.
