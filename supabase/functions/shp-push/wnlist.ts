/* What's New entries for the 7 AM summary: read connect/whatsnew.js (window.SHP_WN = [ {...}, ... ]) as plain data, never run it.
   A small reader for the object literals that file uses: line and block comments, '...' and "..." strings with escapes, bare keys,
   numbers, true / false / null. Anything else (code) makes it give up, so a broken file sends nothing rather than something wrong. */
export type WN = { d: string; t: string; s: string; go?: string; lv?: number; div?: string; f?: string };

export function parseWN(src: string): WN[] {
  const at = src.indexOf("SHP_WN");
  if (at < 0) throw new Error("no SHP_WN");
  let i = src.indexOf("[", at);
  if (i < 0) throw new Error("no list");
  const ws = () => {
    for (;;) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src.startsWith("//", i)) { const e = src.indexOf("\n", i); i = e < 0 ? src.length : e + 1; continue; }
      if (src.startsWith("/*", i)) { const e = src.indexOf("*/", i + 2); if (e < 0) throw new Error("comment"); i = e + 2; continue; }
      return;
    }
  };
  const str = (): string => {
    const q = src[i++]; let out = "";
    while (i < src.length && src[i] !== q) {
      let c = src[i++];
      if (c === "\\") {
        c = src[i++];
        if (c === "n") c = "\n"; else if (c === "t") c = "\t"; else if (c === "r") c = "";
        else if (c === "u") { c = String.fromCharCode(parseInt(src.slice(i, i + 4), 16)); i += 4; }
      } else if (c === "\n") throw new Error("string");
      out += c;
    }
    if (src[i++] !== q) throw new Error("string end");
    return out;
  };
  const val = (): unknown => {
    ws(); const c = src[i];
    if (c === "'" || c === '"') return str();
    if (c === "{") {
      i++; const o: Record<string, unknown> = {};
      for (;;) {
        ws(); if (src[i] === "}") { i++; return o; }
        let k: string;
        if (src[i] === "'" || src[i] === '"') k = str();
        else { const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i, i + 64)); if (!m) throw new Error("key"); k = m[0]; i += k.length; }
        ws(); if (src[i++] !== ":") throw new Error("colon");
        o[k] = val(); ws();
        if (src[i] === ",") { i++; continue; }
        if (src[i] === "}") { i++; return o; }
        throw new Error("object");
      }
    }
    if (c === "[") {
      i++; const a: unknown[] = [];
      for (;;) {
        ws(); if (src[i] === "]") { i++; return a; }
        a.push(val()); ws();
        if (src[i] === ",") { i++; continue; }
        if (src[i] === "]") { i++; return a; }
        throw new Error("list");
      }
    }
    const m = /^(-?\d+(\.\d+)?|true|false|null)/.exec(src.slice(i, i + 32));
    if (!m) throw new Error("value at " + i);
    i += m[0].length;
    return m[0] === "true" ? true : m[0] === "false" ? false : m[0] === "null" ? null : +m[0];
  };
  const list = val();
  if (!Array.isArray(list)) throw new Error("not a list");
  /* only what the summary needs, checked */
  return list.flatMap((x) => {
    const o = x as Record<string, unknown>;
    if (!o || typeof o.d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(o.d) || typeof o.t !== "string" || !o.t) return [];
    const w: WN = { d: o.d, t: o.t.slice(0, 187), s: typeof o.s === "string" ? o.s.slice(0, 400) : "" };
    if (typeof o.go === "string" && /^(pitch|recruit|shp):[\w\/-]*$/.test(o.go)) w.go = o.go;
    if (typeof o.lv === "number" && o.lv > 0) w.lv = Math.min(3, Math.floor(o.lv));
    if (typeof o.div === "string" && o.div) w.div = o.div.slice(0, 24);
    if (typeof o.f === "string" && /^[a-z0-9_]{1,24}$/.test(o.f)) w.f = o.f;   /* its feature switch: left out for anyone it's off for */
    return [w];
  }).slice(0, 300);
}
