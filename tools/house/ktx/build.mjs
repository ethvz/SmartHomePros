/* The 3D Home's compressed textures (KTX2, Basis Universal). The GPU keeps them compressed (4-8x smaller than plain pictures)
   and the page keeps no decoded copy, which is what ran iPhones out of memory (crash reports #33/#37).
   Reads pitch/assets/tour/pack.jpg and house.jpg and writes, next to each picture the tour loads as a texture, a compressed copy
   under k/<key>.ktx2, and for each furniture model a copy with compressed textures under k/mdl/<name>.glb (house.jpg's in house.jpg,
   pack.jpg's in their own pack, ktx.jpg). The originals stay
   (the page falls back to them if KTX2 can't run). Then packs them back in with packset.py.
     cd tools/house/ktx && npm install && node build.mjs            (about 10-20 minutes)
     node build.mjs --only bake/int.webp                              one entry (or every entry that starts so: --only bake/)
   Pictures loaded with three's TextureLoader (flipY) are flipped here; glTF textures and the baked light maps are not. */
import { encodeToKTX2 } from 'ktx2-encoder'; import sharp from 'sharp'; import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..'), TOUR = ROOT + '/pitch/assets/tour';
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const dec = async buf => { const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
const quiet = async f => { const L = console.log; console.log = () => {}; try { return await f(); } finally { console.log = L; } };
/* colour, decals, photos: ETC1S (smallest); the light maps and normal maps: UASTC (keeps smooth gradients and directions) */
const ETC1S = (flip, srgb) => ({ isUASTC:false, qualityLevel:230, compressionLevel:2, generateMipmap:true, isYFlip:flip, isSetKTX2SRGBTransferFunc:srgb, isPerceptual:srgb, imageDecoder:dec });
const UASTC = (flip, srgb, normal) => ({ isUASTC:true, uastcLDRQualityLevel:2, needSupercompression:true, enableRDO:!normal, rdoQualityLevel:1, generateMipmap:true, isYFlip:flip,
  isSetKTX2SRGBTransferFunc:srgb, isPerceptual:srgb, isNormalMap:!!normal, imageDecoder:dec });
const readPack = f => { const b = fs.readFileSync(f), n = b.readUInt32LE(0), idx = JSON.parse(b.subarray(4, 4 + n)), base = 4 + n; const m = {};
  for (const k in idx) { const [o, l, t] = idx[k]; m[k] = { buf: b.subarray(base + o, base + o + l), type: t }; } return m; };
const OUT = '/tmp/shp-ktx'; fs.mkdirSync(OUT, { recursive: true });
async function one(key, buf, opt) { const t0 = Date.now(); const r = await quiet(() => encodeToKTX2(new Uint8Array(buf), opt)); const f = OUT + '/' + key.replace(/\//g, '__') + '.ktx2';
  fs.writeFileSync(f, r); console.log(key, (buf.length / 1e3 | 0) + ' KB ->', (r.length / 1e3 | 0) + ' KB', ((Date.now() - t0) / 1e3).toFixed(1) + ' s'); return f; }
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
async function glb(key, buf) { const t0 = Date.now(), doc = await io.readBinary(new Uint8Array(buf)), root = doc.getRoot(); let n = 0;
  for (const tx of root.listTextures()) { if (tx.getMimeType() === 'image/ktx2') continue;
    const slots = new Set(doc.getGraph().listParentEdges(tx).filter(e => e.getParent() !== root).map(e => e.getName()));
    const normal = slots.has('normalTexture'), srgb = slots.has('baseColorTexture') || slots.has('emissiveTexture');
    const r = await quiet(() => encodeToKTX2(new Uint8Array(tx.getImage()), normal ? { ...ETC1S(false, false), isNormalMap:true } : ETC1S(false, srgb)));
    tx.setImage(r).setMimeType('image/ktx2'); n++; }
  if (n) doc.createExtension(KHRTextureBasisu).setRequired(true);
  const out = await io.writeBinary(doc), f = OUT + '/' + key.replace(/\//g, '__');
  fs.writeFileSync(f, out); console.log(key, n + ' textures', (buf.length / 1e3 | 0) + ' KB ->', (out.length / 1e3 | 0) + ' KB', ((Date.now() - t0) / 1e3).toFixed(1) + ' s'); return f; }
for (const pack of ['house.jpg', 'day.jpg', 'pack.jpg']) {
  const P = readPack(TOUR + '/' + pack), set = [];
  for (const key of Object.keys(P).sort()) { if (only && !key.startsWith(only)) continue; const { buf, type } = P[key];
    let f = null;
    /* compressed blocks are 4x4: a picture whose sides aren't multiples of 4 stays plain. (dec/ and ph/ pictures stay plain too: the
       product models draw some of them into canvases, e.g. DEC.logo, which needs a plain picture; they are small.) */
    if (/^image\//.test(type)) { const m = await sharp(buf).metadata(); if (m.width % 4 || m.height % 4) { console.log(key, 'skipped:', m.width + 'x' + m.height); continue; } }
    if (/^(bake|day)\/.*\.webp$/.test(key)) f = await one(key, buf, UASTC(false, true));                    // light maps: glTF UVs, no flip
    else if (/^tex\/.*_[nr]\.jpg$/.test(key)) f = await one(key, buf, ETC1S(true, false));             // normal / roughness tiles: linear
    else if (/^tex\/.*\.(jpe?g|png|webp)$/.test(key)) f = await one(key, buf, ETC1S(true, true));   // TextureLoader pictures (flipY)
    else if (/^mdl\/.*\.glb$/.test(key) && !/ranch|car/.test(key)) f = await glb(key, buf);   // (the car is mostly geometry: its small textures stay)
    if (f) set.push('k/' + key + (key.endsWith('.glb') ? '' : '.ktx2'), f); }
  /* the house's own light maps go into house.jpg; everything from pack.jpg into a pack of its own, ktx.jpg (each pack stays under 15 MB) */
  const to = pack !== 'pack.jpg' ? pack : 'ktx.jpg';
  if (set.length) console.log(execFileSync('python3', [ROOT + '/tools/house/packset.py', ...set], { env: { ...process.env, TOUR_PACK: TOUR + '/' + to } }).toString().trim(), to);
}
