// The website must receive the same data as before. Expected differences: only your own alerts, and the order of equal rows.
import fs from 'node:fs';
const dir = process.argv[2]; let bad = 0;
const sortKeys = (v) => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v;
const rows = (a) => a.map((x) => JSON.stringify(sortKeys(x.items ? { ...x, items: rows(x.items) } : x))).sort();
for (const who of ['admin', 'server', 'kitchen', 'bar']) {
  const id = { admin: 's20', server: 's3', kitchen: 's1', bar: 's2' }[who];
  const [a, b] = ['plain', 'run'].map((d) => fs.readFileSync(`${dir}/${d}.${who}`, 'utf8').trim().split('\n').map((l) => JSON.parse(l)));
  ['full', 'changes', 'dashboard', 'history'].slice(0, a.length).forEach((name, i) => {
    for (const k of Object.keys(a[i])) {
      if (['now', 'ver'].includes(k)) continue;
      let x = a[i][k];
      const y = b[i][k];
      if (k === 'notes') x = x.filter((n) => n.to === id);
      const same = Array.isArray(x) && Array.isArray(y) ? JSON.stringify(rows(x)) === JSON.stringify(rows(y)) : JSON.stringify(sortKeys(x)) === JSON.stringify(sortKeys(y));
      if (!same) { bad += 1; console.log('DIFFERENT', who, name, k, x?.length, y?.length, JSON.stringify(x)?.slice(0, 160), JSON.stringify(y)?.slice(0, 160)); }
    }
  });
}
console.log(bad ? `${bad} differences` : 'ok  the website receives the same data as before, for all four roles');
process.exit(bad ? 1 : 0);
