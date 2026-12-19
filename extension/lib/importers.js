/* TTD Pilgrim Forms — CSV / TXT / XLSX import. No external libraries.
 * parseImportFile(file) → { pilgrims:[{name,age,gender,aadhaar,profile?,_row}], errors:[{row,message}], warnings:[], format }
 */
(function () {
  'use strict';
  const PF = (globalThis.PF = globalThis.PF || {});

  /* ----------------------------- CSV / TXT ----------------------------- */
  function detectDelimiter(text) {
    const firstLines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 5);
    const cands = [',', '\t', ';', '|'];
    let best = ',', bestScore = -1;
    cands.forEach((d) => {
      const counts = firstLines.map((l) => splitLine(l, d).length);
      const min = Math.min(...counts);
      const consistent = counts.every((c) => c === counts[0]);
      const score = (consistent ? 100 : 0) + min;
      if (min > 1 && score > bestScore) { bestScore = score; best = d; }
    });
    return best;
  }
  function splitLine(line, d) {
    return parseDelimited(line, d)[0] || [];
  }
  /** RFC 4180 parser; returns array of rows (arrays of strings). */
  function parseDelimited(text, d) {
    const rows = [];
    let row = [], field = '', i = 0, q = false;
    while (i < text.length) {
      const ch = text[i];
      if (q) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          q = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field.trim() === '') { q = true; field = ''; i++; continue; }
      if (ch === d) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }
  PF.parseDelimited = parseDelimited;

  /* ------------------------------- XLSX -------------------------------- */
  async function inflateRaw(bytes) {
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function unzip(buf) {
    const dv = new DataView(buf);
    const u8 = new Uint8Array(buf);
    let eocd = -1;
    for (let p = buf.byteLength - 22; p >= Math.max(0, buf.byteLength - 65557); p--) {
      if (dv.getUint32(p, true) === 0x06054b50) { eocd = p; break; }
    }
    if (eocd < 0) throw new Error('Not a valid XLSX file (zip directory not found)');
    const total = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const files = new Map();
    const dec = new TextDecoder();
    for (let k = 0; k < total; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Corrupt XLSX file');
      const method = dv.getUint16(p + 10, true);
      const csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
      const lofs = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      const lnlen = dv.getUint16(lofs + 26, true), lxlen = dv.getUint16(lofs + 28, true);
      const start = lofs + 30 + lnlen + lxlen;
      const data = u8.subarray(start, start + csize);
      files.set(name, { method, data });
      p += 46 + nlen + xlen + clen;
    }
    return {
      async text(name) {
        const f = files.get(name) || files.get(name.replace(/^\//, ''));
        if (!f) return null;
        const raw = f.method === 0 ? f.data : f.method === 8 ? await inflateRaw(f.data) : null;
        if (!raw) throw new Error('Unsupported compression in XLSX file');
        return new TextDecoder().decode(raw);
      },
    };
  }
  function xml(text) { return new DOMParser().parseFromString(text, 'application/xml'); }
  function byTag(doc, tag) { return Array.from(doc.getElementsByTagNameNS('*', tag)); }
  function colIndex(ref) {
    const m = /^([A-Z]+)/.exec(ref || '');
    if (!m) return -1;
    let n = 0;
    for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  }
  function numToText(v) {
    // Excel stores numbers; keep integers exact (no scientific notation).
    if (/^-?\d+$/.test(v)) return v;
    const n = Number(v);
    if (Number.isFinite(n) && Number.isInteger(n)) return BigInt(Math.round(n)).toString();
    return v;
  }
  async function parseXlsx(buf) {
    const z = await unzip(buf);
    const wb = xml(await z.text('xl/workbook.xml'));
    const firstSheet = byTag(wb, 'sheet')[0];
    if (!firstSheet) throw new Error('The workbook has no sheets');
    const rid = firstSheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || firstSheet.getAttribute('r:id');
    let target = 'worksheets/sheet1.xml';
    const relsText = await z.text('xl/_rels/workbook.xml.rels');
    if (relsText) {
      const rel = byTag(xml(relsText), 'Relationship').find((r) => r.getAttribute('Id') === rid);
      if (rel) target = rel.getAttribute('Target');
    }
    const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
    const shared = [];
    const ssText = await z.text('xl/sharedStrings.xml');
    if (ssText) byTag(xml(ssText), 'si').forEach((si) => shared.push(byTag(si, 't').map((t) => t.textContent).join('')));
    const sheetText = await z.text(path);
    if (!sheetText) throw new Error('Could not read the first worksheet');
    const rows = [];
    byTag(xml(sheetText), 'row').forEach((r) => {
      const rn = parseInt(r.getAttribute('r'), 10) || rows.length + 1;
      const arr = [];
      byTag(r, 'c').forEach((c, idx) => {
        const ci = c.getAttribute('r') ? colIndex(c.getAttribute('r')) : idx;
        const t = c.getAttribute('t');
        const vEl = byTag(c, 'v')[0];
        let v = '';
        if (t === 's') v = shared[parseInt(vEl ? vEl.textContent : '-1', 10)] || '';
        else if (t === 'inlineStr') v = byTag(c, 't').map((x) => x.textContent).join('');
        else if (t === 'str' || t === 'e') v = vEl ? vEl.textContent : '';
        else if (t === 'b') v = vEl && vEl.textContent === '1' ? 'TRUE' : 'FALSE';
        else v = vEl ? numToText(vEl.textContent) : '';
        arr[ci] = v;
      });
      for (let k = 0; k < arr.length; k++) if (arr[k] === undefined) arr[k] = '';
      rows[rn - 1] = arr;
    });
    for (let k = 0; k < rows.length; k++) if (!rows[k]) rows[k] = [];
    return rows;
  }
  PF.parseXlsx = parseXlsx;

  /* --------------------------- Row mapping ----------------------------- */
  const HEADER_MAP = [
    ['profile', /^(profile|group|profile\s*name|group\s*name)$/i],
    ['idType', /^(photo\s*id\s*(proof|type)?|id\s*(proof|type)|proof\s*type|photo\s*id\s*proof\s*type)$/i],
    ['idNumber', /^(photo\s*id\s*(proof\s*)?(number|no\.?)|id\s*(proof\s*)?(number|no\.?)|proof\s*(number|no\.?))$/i],
    ['aadhaar', /^(aadha?a?r(\s*(card)?\s*(number|no\.?|#))?|uid(ai)?)$/i],
    ['passport', /^passport(\s*(number|no\.?|#))?$/i],
    ['gender', /^(gender|sex)$/i],
    ['age', /^(age|age\s*\(years\)|years)$/i],
    ['name', /^((pilgrim|devotee|full)\s*)?name$/i],
    ['order', /^(#|no\.?|s\.?\s*no\.?|sl\.?\s*no\.?|order|serial)$/i],
  ];
  function mapHeader(cells) {
    const map = {};
    cells.forEach((c, i) => {
      const t = String(c || '').replace(/[\s ]+/g, ' ').trim();
      for (const [key, re] of HEADER_MAP) if (re.test(t) && map[key] === undefined) { map[key] = i; break; }
    });
    return map;
  }

  /* Columns: Name, Age, Gender, then either
   *   Photo ID Proof (Aadhaar | Passport) + ID Number, or
   *   an Aadhaar column and/or a Passport column (the filled one decides the proof;
   *   with both filled and no Photo ID Proof column, Aadhaar is used). */
  function rowsToPilgrims(rows, opts) {
    opts = opts || {};
    const errors = [], warnings = [], pilgrims = [];
    const nonEmpty = rows.map((r, i) => ({ r: r.map((c) => String(c === undefined || c === null ? '' : c)), line: i + 1 })).filter((x) => x.r.some((c) => c.trim()));
    if (!nonEmpty.length) return { pilgrims, errors: [{ row: 0, message: 'The file is empty.' }], warnings };
    let map = mapHeader(nonEmpty[0].r);
    let data = nonEmpty;
    const hasIdCol = map.aadhaar !== undefined || map.passport !== undefined || map.idNumber !== undefined;
    if (map.name !== undefined && (hasIdCol || map.age !== undefined || map.gender !== undefined)) data = nonEmpty.slice(1);
    else {
      map = { name: 0, age: 1, gender: 2, aadhaar: 3 };
      warnings.push('No header row found; columns were read as Name, Age, Gender, Aadhaar.');
    }
    if (map.aadhaar === undefined && map.passport === undefined && map.idNumber === undefined) {
      errors.push({ row: nonEmpty[0].line, message: 'No ID number column found. Add "Aadhaar", "Passport", or "Photo ID Proof" + "ID Number".' });
    }
    data.forEach(({ r, line }) => {
      const get = (k) => (map[k] === undefined ? '' : String(r[map[k]] === undefined ? '' : r[map[k]]).trim());
      const rowErrs = [];
      const typeText = get('idType');
      let idType = typeText ? PF.normalizeIdType(typeText) : '';
      if (typeText && !idType) rowErrs.push(`Photo ID Proof "${typeText}" is not supported; use Aadhaar or Passport`);
      const ids = { Aadhaar: get('aadhaar'), Passport: get('passport') };
      const num = get('idNumber');
      if (!idType && !typeText) idType = ids.Aadhaar ? 'Aadhaar' : ids.Passport ? 'Passport' : 'Aadhaar';
      if (num && idType) ids[idType] = num;
      const p = PF.cleanPilgrim({ name: get('name'), age: get('age'), gender: get('gender'), idType: idType || 'Aadhaar', ids });
      p._row = line;
      if (map.profile !== undefined) p.profile = get('profile');
      if (!rowErrs.length) {
        PF.validatePilgrim(p).errors.forEach((e) => {
          if (/12 digits/.test(e) && /^\d{1,11}$/.test(PF.aadhaarDigits(p.ids.Aadhaar)) && opts.fromExcel) e += '. If this came from Excel, format the column as Text to keep leading zeros';
          rowErrs.push(e);
        });
      }
      if (rowErrs.length) rowErrs.forEach((m) => errors.push({ row: line, message: m }));
      else { p.age = PF.normalizeAge(p.age); p.gender = PF.normalizeGender(p.gender); pilgrims.push(p); }
    });
    // Same ID number twice within a profile group
    const seen = {};
    pilgrims.forEach((p) => {
      const key = (p.profile || '') + '|' + p.idType + ':' + PF.idNumberOf(p);
      if (seen[key]) errors.push({ row: p._row, message: `Same ${p.idType} number as row ${seen[key]}` });
      else seen[key] = p._row;
    });
    const dupRows = new Set(errors.filter((e) => /^Same (Aadhaar|Passport) number/.test(e.message)).map((e) => e.row));
    return { pilgrims: pilgrims.filter((p) => !dupRows.has(p._row)), errors: errors.sort((a, b) => a.row - b.row), warnings };
  }
  PF.rowsToPilgrims = rowsToPilgrims;

  PF.parseImportText = function (text) {
    text = String(text || '').replace(/^﻿/, '');
    const d = detectDelimiter(text);
    return rowsToPilgrims(parseDelimited(text, d));
  };

  PF.parseImportFile = async function (file) {
    const name = (file.name || '').toLowerCase();
    if (/\.xlsx$/.test(name)) {
      const rows = await parseXlsx(await file.arrayBuffer());
      return Object.assign(rowsToPilgrims(rows, { fromExcel: true }), { format: 'XLSX' });
    }
    if (/\.xls$/.test(name)) throw new Error('Old .xls files are not supported. Save as .xlsx or .csv.');
    const text = await file.text();
    return Object.assign(PF.parseImportText(text), { format: /\.txt$/.test(name) ? 'TXT' : 'CSV' });
  };

  PF.SAMPLE_CSV = 'Name,Age,Gender,Photo ID Proof,ID Number\nRavi Kumar,45,Male,Aadhaar,0123 4567 8901\nLakshmi Devi,41,Female,Aadhaar,0987 6543 2109\nArjun Rao,17,Male,Aadhaar,1029 3847 5610\n';
})();
