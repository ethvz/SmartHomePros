/* One light map straight from post.py's uncompressed .png (the webp in the pack throws away most of the colour detail, which came out as faint pink
   and green patches on white walls):  node lm.mjs int.png int.webp.ktx2   then packset.py k/bake/int.webp.ktx2 int.webp.ktx2 */
import { encodeToKTX2 } from 'ktx2-encoder'; import sharp from 'sharp'; import fs from 'fs';
const [, , src, out] = process.argv, L = console.log;
const imageDecoder = async b => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
console.log = () => {};
const r = await encodeToKTX2(new Uint8Array(fs.readFileSync(src)), { isUASTC:true, uastcLDRQualityLevel:2, needSupercompression:true, enableRDO:true, rdoQualityLevel:+(process.env.RDO || 1), generateMipmap:true, isYFlip:false, isSetKTX2SRGBTransferFunc:true, isPerceptual:true, isNormalMap:false, imageDecoder });
console.log = L; fs.writeFileSync(out, r); console.log(out, (r.length/1024 | 0) + ' KB');
