/* Ανάγνωση πακέτων Anki (.apkg / .colpkg). Υποστηρίζει: collection.anki2 / .anki21 (παλιά μορφή, schema 11)
   και collection.anki21b (νέα μορφή Anki 2.1.50+, zstd + schema 18). Επιστρέφει έτοιμες (rendered) κάρτες. */
var APKG = (() => {
  /* --- ελάχιστος αναγνώστης protobuf --- */
  function pbRead(buf) {
    const out = {}; let i = 0;
    const varint = () => { let r = 0, s = 0, b; do { b = buf[i++]; r += (b & 0x7f) * Math.pow(2, s); s += 7; } while (b & 0x80); return r; };
    while (i < buf.length) {
      const key = varint(), f = Math.floor(key / 8), t = key & 7; let v;
      if (t === 0) v = varint();
      else if (t === 2) { const l = varint(); v = buf.subarray(i, i + l); i += l; }
      else if (t === 1) { v = null; i += 8; }
      else if (t === 5) { v = null; i += 4; }
      else break;
      (out[f] = out[f] || []).push(v);
    }
    return out;
  }
  const td = new TextDecoder();
  const pbStr = (m, f) => (m[f] && m[f][0] instanceof Uint8Array) ? td.decode(m[f][0]) : "";

  /* --- απόδοση προτύπων Anki --- */
  const isEmpty = h => !String(h || "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
  const stripHtml = h => String(h || "").replace(/<[^>]*>/g, "");
  const CLOZE_RE = /\{\{c(\d+)::([\s\S]*?)(?:::([^}]*?))?\}\}/g;
  function cloze(text, n, side) {
    return String(text || "").replace(CLOZE_RE, (all, num, body, hint) => {
      if (+num !== n) return body;
      if (side === "q") return '<span class="cloze">[' + (hint ? hint : "…") + "]</span>";
      return '<span class="cloze">' + body + "</span>";
    });
  }
  function clozeNumbers(fields) {
    const s = new Set();
    for (const v of Object.values(fields)) { let m; CLOZE_RE.lastIndex = 0; while ((m = CLOZE_RE.exec(v))) s.add(+m[1]); }
    return [...s].sort((a, b) => a - b);
  }
  function render(tpl, fields, opts) {
    let s = String(tpl || "");
    /* Υπό συνθήκη τμήματα {{#F}}...{{/F}} και {{^F}}...{{/F}} (επαναληπτικά, για εμφωλευμένα) */
    for (let k = 0; k < 20; k++) {
      const before = s;
      s = s.replace(/\{\{([#^])\s*([^}]+?)\s*\}\}([\s\S]*?)\{\{\/\s*\2\s*\}\}/g, (a, op, name, inner) => {
        let empty;
        const m = /^c(\d+)$/.exec(name);
        if (m && opts.clozeN) empty = +m[1] !== opts.clozeN; else empty = isEmpty(fields[name]);
        return (op === "#" ? !empty : empty) ? inner : "";
      });
      if (s === before) break;
    }
    s = s.replace(/\{\{([^}]+?)\}\}/g, (a, inner) => {
      inner = inner.trim();
      if (inner === "FrontSide") return opts.front || "";
      const parts = inner.split(":");
      const name = parts.pop().trim();
      const filters = parts.map(x => x.trim().split(" ")[0]);
      if (filters.includes("type")) return "";
      if (filters.some(f => f === "tts" || f === "tts-voices")) return "";
      if (!(name in fields)) return "";
      let v = fields[name];
      if (filters.includes("cloze")) v = cloze(v, opts.clozeN || 1, opts.side);
      if (filters.includes("text")) v = stripHtml(v);
      if (filters.some(f => f === "kana" || f === "kanji" || f === "furigana")) v = v.replace(/\[[^\]]*\]/g, "");
      return v;
    });
    return s.replace(/\[sound:[^\]]*\]/g, "");
  }

  /* Image Occlusion (Anki 23.10+): μάσκες σε σχετικές συντεταγμένες πάνω στην εικόνα */
  function occlusion(fields, n) {
    const shapes = [];
    String(fields["Occlusion"] || "").replace(CLOZE_RE, (a, num, body) => {
      const mm = /image-occlusion:(rect|ellipse|polygon)((?::[a-z]+=[^:]*)*)/.exec(body);
      if (!mm) return a;
      const p = {}; mm[2].split(":").filter(Boolean).forEach(kv => { const [k, v] = kv.split("="); p[k] = v; });
      shapes.push({ n: +num, kind: mm[1], p });
      return a;
    });
    if (!shapes.length) return null;
    const img = (fields["Image"] || "").match(/<img[^>]*>/i);
    if (!img) return null;
    const draw = (side) => shapes.map(s => {
      const active = s.n === n;
      if (side === "a" && active) return "";
      if (!active && !(s.p.oi === "1")) return "";
      const fill = active ? "#ff8e8e" : "#ffeba2", st = 'fill="' + fill + '" stroke="#212121" stroke-width="0.003"';
      const P = k => Math.max(0, Math.min(1, parseFloat(s.p[k]) || 0));
      if (s.kind === "rect") return '<rect x="' + P("left") + '" y="' + P("top") + '" width="' + P("width") + '" height="' + P("height") + '" ' + st + "/>";
      if (s.kind === "ellipse") { const rx = (parseFloat(s.p.rx) || 0), ry = (parseFloat(s.p.ry) || 0); return '<ellipse cx="' + (P("left") + rx) + '" cy="' + (P("top") + ry) + '" rx="' + rx + '" ry="' + ry + '" ' + st + "/>"; }
      if (s.kind === "polygon") return '<polygon points="' + String(s.p.points || "").replace(/[^0-9., -]/g, "") + '" ' + st + "/>";
      return "";
    }).join("");
    const box = side => '<div class="io"><div class="io-in">' + img[0] + '<svg viewBox="0 0 1 1" preserveAspectRatio="none">' + draw(side) + "</svg></div></div>";
    const head = isEmpty(fields["Header"]) ? "" : "<div>" + fields["Header"] + "</div>";
    const extra = ["Back Extra", "Comments"].filter(k => !isEmpty(fields[k])).map(k => "<div>" + fields[k] + "</div>").join("");
    return { front: head + box("q"), back: head + box("a") + (extra ? '<hr id="answer">' + extra : "") };
  }

  async function readZip(bytes, fflate) {
    return fflate.unzipSync(bytes);
  }

  async function parse(bytes, libs) {
    const { SQL, fflate, fzstd } = libs;
    const files = await readZip(bytes, fflate);
    let dbBytes, modern = false;
    if (files["collection.anki21b"]) { dbBytes = fzstd.decompress(files["collection.anki21b"]); modern = true; }
    else if (files["collection.anki21"]) dbBytes = files["collection.anki21"];
    else if (files["collection.anki2"]) dbBytes = files["collection.anki2"];
    else throw new Error("Δεν βρέθηκε συλλογή Anki μέσα στο αρχείο.");

    /* Αρχεία πολυμέσων: όνομα → bytes */
    const media = {};
    if (files["media"]) {
      let raw = files["media"];
      let map = null;
      try {
        if (modern) raw = fzstd.decompress(raw);
        if (raw[0] === 0x7b) map = JSON.parse(td.decode(raw));
      } catch (e) { map = null; }
      if (map) { for (const [k, name] of Object.entries(map)) if (files[k]) media[name] = files[k]; }
      else {
        const entries = (pbRead(raw)[1] || []);
        entries.forEach((e, idx) => {
          const m = pbRead(e); const name = pbStr(m, 1);
          const zipName = m[255] ? String(m[255][0]) : String(idx);
          let data = files[zipName];
          if (data && modern) { try { data = fzstd.decompress(data); } catch (er) {} }
          if (name && data) media[name] = data;
        });
      }
    }

    let db = new SQL.Database(dbBytes);
    /* Η νέα μορφή χρησιμοποιεί τη δική της σύγκριση κειμένου «unicase»· την αφαιρούμε από το σχήμα για να διαβάζεται. */
    try {
      if (db.exec("select 1 from sqlite_master where sql like '%unicase%'").length) {
        db.exec("PRAGMA writable_schema=ON; UPDATE sqlite_master SET sql=replace(sql,'COLLATE unicase','') WHERE sql LIKE '%unicase%'; PRAGMA writable_schema=OFF;");
        const fixed = db.export(); db.close(); db = new SQL.Database(fixed);
      }
    } catch (e) {}
    const q = (sql) => { const r = db.exec(sql); if (!r.length) return []; const { columns, values } = r[0]; return values.map(v => Object.fromEntries(columns.map((c, i) => [c, v[i]]))); };
    const tables = new Set(q("select name from sqlite_master where type='table'").map(r => r.name));

    const models = {}; const decks = {};
    if (tables.has("notetypes")) {
      for (const r of q("select id, name, config from notetypes")) {
        const cfg = pbRead(r.config || new Uint8Array());
        models[r.id] = { name: r.name, cloze: (cfg[1] && cfg[1][0]) === 1, flds: [], tmpls: [] };
      }
      for (const r of q("select ntid, ord, name from fields order by ntid, ord")) if (models[r.ntid]) models[r.ntid].flds[r.ord] = r.name;
      for (const r of q("select ntid, ord, name, config from templates order by ntid, ord")) {
        if (!models[r.ntid]) continue;
        const cfg = pbRead(r.config || new Uint8Array());
        models[r.ntid].tmpls[r.ord] = { name: r.name, qfmt: pbStr(cfg, 1), afmt: pbStr(cfg, 2) };
      }
      for (const r of q("select id, name from decks")) decks[r.id] = String(r.name).split("\x1f").join("::");
    } else {
      const col = q("select models, decks from col")[0];
      const ms = JSON.parse(col.models || "{}"), ds = JSON.parse(col.decks || "{}");
      for (const [id, m] of Object.entries(ms)) {
        models[id] = { name: m.name, cloze: m.type === 1, flds: [], tmpls: [] };
        for (const f of m.flds) models[id].flds[f.ord] = f.name;
        for (const t of m.tmpls) models[id].tmpls[t.ord] = { name: t.name, qfmt: t.qfmt, afmt: t.afmt };
      }
      for (const [id, d] of Object.entries(ds)) decks[id] = d.name;
    }

    const notes = {};
    for (const r of q("select id, mid, flds, tags from notes")) notes[r.id] = r;
    const cards = [];
    const rows = q("select id, nid, did, odid, ord, queue from cards order by did, due, id");
    for (const c of rows) {
      const n = notes[c.nid]; if (!n) continue;
      const m = models[n.mid]; if (!m) continue;
      const vals = String(n.flds).split("\x1f");
      const fields = {}; m.flds.forEach((name, i) => { fields[name] = vals[i] || ""; });
      let tmpl, clozeN = 0;
      if (m.cloze) { tmpl = m.tmpls[0]; clozeN = c.ord + 1; } else tmpl = m.tmpls[c.ord];
      if (!tmpl) continue;
      if (m.cloze && "Occlusion" in fields && /image-occlusion/.test(tmpl.qfmt + tmpl.afmt)) {
        const io = occlusion(fields, clozeN);
        if (io) { cards.push({ ankiId: c.id, noteId: c.nid, deck: decks[c.odid && c.odid !== 0 ? c.odid : c.did] || "Εισαγωγή", front: io.front, back: io.back, tags: String(n.tags || "").trim(), suspended: c.queue === -1 }); continue; }
      }
      const front = render(tmpl.qfmt, fields, { side: "q", clozeN });
      if (isEmpty(front) && !/<img/i.test(front)) continue;
      const back = render(tmpl.afmt, fields, { side: "a", clozeN, front });
      const deck = decks[c.odid && c.odid !== 0 ? c.odid : c.did] || "Εισαγωγή";
      cards.push({ ankiId: c.id, noteId: c.nid, deck, front, back, tags: String(n.tags || "").trim(), suspended: c.queue === -1 });
    }
    db.close();
    /* Η νέα μορφή περιέχει και ένα «κενό» collection.anki2 με οδηγία αναβάθμισης: το αγνοούμε αφού διαβάσαμε το anki21b. */
    return { cards, media, decks: [...new Set(cards.map(c => c.deck))] };
  }
  return { parse, render, cloze, clozeNumbers };
})();
if (typeof module !== "undefined") module.exports = APKG;
