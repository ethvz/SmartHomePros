# 3D Home house pipeline

The 3D Home tour (`pitch/assets/tour/index.html`) shows a one-storey 3 bed / 2 bath ranch with an attached two-car
garage. The house (walls, trim, windows, doors, floors, ceilings, roofs, porch, kitchen, baths, beds, yard, street)
is built in Blender and lit with a Cycles bake at night (moonlight, warm cans and lamps, soffit downlights, LED strips).
Decor (walnut slat walls, monstera plants, LED coves, backlit mirrors) is built in `ranch.py`. The page adds the stock furniture models, the Vivint products, the
front door and garage door (they move), and the live demo.

The tour loads three packs, both `[u32 n][json index {key:[offset,len,mime]}][data]`:

- `pitch/assets/tour/pack.jpg` - products, furniture, the car, catalogue images.
- `pitch/assets/tour/house.jpg` - the house: `mdl/ranch.glb`, `mdl/ranch.json` (the plan the page reads: rooms,
  walls for camera collision, the walk graph, product spots, furniture), the lightmaps `bake/{int,ext,gnd}.webp/.json`
  and the tiling textures `tex/*.jpg` (Poly Haven, CC0).

- `pitch/assets/tour/ktx.jpg` (plus `k/bake/*` entries in house.jpg) - compressed GPU copies (KTX2 / Basis Universal) of the
  lightmaps, tiling textures and furniture, made by `tools/house/ktx/build.mjs` (`cd tools/house/ktx && npm install && node build.mjs`,
  ~15 min; lightmaps UASTC, colour ETC1S, furniture glbs re-saved with KHR_texture_basisu). The page uses `k/<key>.ktx2` (or
  `k/mdl/<name>.glb`) instead of `<key>` when it exists, through three's KTX2Loader vendored in `pitch/assets/tour/ktx/`
  (with a fix: its two format lists were one array sorted twice). They take about a third of the memory of plain pictures
  (crash report #37, iPhones running out of memory in the 3D Home). `?noktx` on the tour page turns them off for comparison.
  Product models (`dec/`, `ph/`) stay plain: they draw those pictures into canvases. Re-run build.mjs after changing any
  lightmap, texture or furniture glb, or the page keeps showing the old compressed copy.

`packset.py key file ...` replaces entries (`key -` removes one); `TOUR_PACK=<path>` picks the pack (default pack.jpg).
Each pack must stay under 15 MB (the artifact's binary limit). After changing a pack, bump its `?v=` in the tour page
(`fetch('pack.jpg?v=N')`, `fetch('house.jpg?v=N')`), `TOURV`, and the tour iframe `?v=` in `pitch/index.html`.

## The plan

`ranch_layout.py` is the single source of truth: rooms, outer and inner walls with their doors and windows, the walk
graph (`NODES`, `EDGES`: room centres and doorways, so the walking camera never passes through a wall), product spots
(`PRODUCTS`, numbered like the floor plan's markers) and furniture (`FURN`). Plan x maps to world x - 9; z is world z
(back wall at z = -5, front of the house at z = 5.2, garage door at z = 11.7). The layout follows `ranch_plan.png`:
kitchen, laundry and dining on the left behind the garage, entry and great room in the middle, bedroom wing on the right.
`ranch.py` writes the recessed cans, lamps and outdoor fixtures to `ranch_cans.json` for the bake.

## Rebuild

`B=/Applications/Blender.app/Contents/MacOS/Blender` (5.x), `HOUSE_WORK=<scratch folder>` (default ./work).
`$HOUSE_WORK/mdl` needs the stock furniture glbs from pack.jpg (the bake casts their shadows).

1. `python3 ranch_layout.py $HOUSE_WORK/ranch.json`
2. `$B -b -P ranch.py` - builds `ranch.blend` and `ranch_cans.json` (recessed light positions).
3. `$B -b -P ranch_bake.py -- --samples 64 --scale .75` (what the current pack uses: with the room mouldings the full
   `--samples 128 --scale 1` bake takes over an hour instead of 15 min)
   or `$B -b -P ranch_bake.py -- --samples 128 --scale 1` - lightmap UVs, `ranch.glb`, and the Cycles bake of three atlases
   (interior 4096, exterior 2048, ground 1024) into `bake/*.exr`. About 30-40 min on Metal. `--scale .5 --samples 16`
   gives a quick draft; `--nobake` only exports.
   The current pack (Dec 2026) is `--samples 256 --scale .75`; the rooms get 2x (night) and 4x (day) those samples, or their walls come out smudged,
   so night + day takes about an hour. Night and day must come from the same model build and the same `--scale` (the layout differs otherwise).
   `--dayin 4.5` = how much brighter the sun and sky are baked into the rooms by day than outside (an eye adapted indoors). `panes` in
   ranch_cans.json lists every window; the day bake marks each one as a way in for the sky, which takes most of the grain out.
   Cloth and leaves (`sheet()` in ranch.py) keep their lightmap in one piece, so no seam shows across a pillow.
   Then `$B -b -P hidden.py` marks the texels that lie under a board or a cabinet (3 min). post.py refills those from the lit side;
   without it the walls and doors get dark smudges along every trim.
   (`--calm` evens out the smoky mottling the denoiser leaves on plain walls and doors. After packing, make the light maps' KTX2 from the
   uncompressed `int.png`, not the webp: `RDO=1.4 node tools/house/ktx/lm.mjs int.png int.webp.ktx2`, then packset.py `k/bake/int.webp.ktx2`, `k/day/...`.)
4. `cd $HOUSE_WORK/bake; $B -b -P post.py -- --in int.exr --out int.webp --sigma .6 --pct 99.2 --wb .55 --calm` (and `ext`, `gnd` with the
   default `--pct`), which also writes the .json. It runs Blender's OIDN denoiser on the bake first (`--nodn` skips it),
   which keeps the walls clean instead of blotchy.
5. `$B -b -P coplanar.py -- $HOUSE_WORK/ranch.glb $HOUSE_WORK/ranch_fix.glb $HOUSE_WORK/bake` - always run this before
   packing. Wherever two faces share a plane (wall ends reaching the outside face, trim flush with siding, ceiling edges)
   the page cannot tell which is in front and they flicker black and white as the camera moves. This sets the hidden one
   back 2 mm (geometry only, lightmap UVs untouched) and must end on `0 pairs`.
6. `TOUR_PACK=../../pitch/assets/tour/house.jpg python3 packset.py mdl/ranch.glb $HOUSE_WORK/ranch_fix.glb mdl/ranch.json $HOUSE_WORK/ranch.json bake/int.webp $HOUSE_WORK/bake/int.webp bake/int.json $HOUSE_WORK/bake/int.json ...`
7. Bump the versions (above), then sync the artifact.

The older two-storey house scripts (`shell.py`, `lmuv.py`, `bexp.py`, `bake_all.py`, `view.py`) are retired.

Car: "Tesla 2018 Model 3" by Ameer Studio, CC BY 4.0, modified (badges removed, grey paint, decimated) - see car_LICENSE.txt.
