// node tests/validate_data.js [packNumber]  (no argument: all 5 packs)
import fs from 'node:fs';
const want = process.argv[2] ? [Number(process.argv[2])] : [1, 2, 3, 4, 5];
const errors = [];
const seen = new Set(); // shared: headwords are unique across every pack checked
for (const n of want) {
  let pack;
  try { pack = (await import(`../data/pack${n}.js`)).default; }
  catch (e) { errors.push(`pack${n}: ${e.message}`); continue; }
  if (!Array.isArray(pack) || pack.length !== 10) { errors.push(`pack${n}: need 10 topics`); continue; }
  pack.forEach((t, i) => {
    const id = (n - 1) * 10 + i + 1;
    if (t.id !== id) errors.push(`pack${n}: topic #${i} must have id ${id}`);
    if (!Array.isArray(t.words) || t.words.length !== 12) { errors.push(`topic ${id}: need 12 words`); return; }
    const vis = new Set();
    for (const x of t.words) {
      const at = `topic ${id} "${x.w}"`;
      for (const k of ['w', 'pos', 'ipa', 'vi', 'ex', 'exVi']) if (typeof x[k] !== 'string' || !x[k].trim()) errors.push(`${at}: missing ${k}`);
      if (!/^[a-z][a-z-]{2,13}$/.test(x.w)) errors.push(`${at}: bad headword`);
      if (!['n', 'v', 'adj', 'adv'].includes(x.pos)) errors.push(`${at}: bad pos`);
      if (!new RegExp(`(^|[^a-z-])${x.w}($|[^a-z-])`, 'i').test(x.ex || '')) errors.push(`${at}: ex must contain the headword`);
      if (seen.has(x.w)) errors.push(`${at}: duplicate headword`);
      if (vis.has(x.vi)) errors.push(`${at}: duplicate vi in topic`);
      seen.add(x.w); vis.add(x.vi);
    }
  });
}
if (errors.length) { errors.slice(0, 40).forEach(e => console.log('[FAIL] ' + e)); process.exit(1); }
console.log('PASS data: pack ' + want.join(','));
