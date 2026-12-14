// Scores the classifier against hand-labeled synthetic emails and lists every miss.
// Phase 1 scores the no-AI path; Phase 5 adds the AI path to the same report.
// Usage: npm run eval            (exit 1 if the known-sender path drops below its bar)

import { readFileSync, readdirSync } from 'node:fs';
import { classifyDeterministic, type Email } from '../core/classify.ts';
import { redact } from '../core/redact.ts';
import { sortRules, type Pack } from '../core/rules.ts';

interface Fixture { from: string; subject: string; snippet: string; days: number; unsub?: boolean; cat: string; pri: string }

const NOW = new Date('2026-12-14T10:00:00Z');
const RULE_BAR = 0.95; // known senders are deterministic, so they must be near-perfect

const fixtures: Fixture[] = JSON.parse(readFileSync('tests/fixtures/emails.json', 'utf8'));
const rules = sortRules(readdirSync('packs')
  .filter((f) => f.endsWith('.json') && f !== 'schema.json')
  .flatMap((f) => (JSON.parse(readFileSync(`packs/${f}`, 'utf8')) as Pack).rules));

const rows = fixtures.map((f) => {
  const email: Email = {
    from: f.from, subject: redact(f.subject), snippet: redact(f.snippet),
    date: new Date(NOW.getTime() - f.days * 86_400_000), listUnsubscribe: !!f.unsub,
  };
  return { f, got: classifyDeterministic(email, rules, NOW) };
});

const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}%` : '—');
const score = (subset: typeof rows) => {
  const cat = subset.filter((r) => r.got.category === r.f.cat).length;
  const both = subset.filter((r) => r.got.category === r.f.cat && r.got.priority === r.f.pri).length;
  const pri = subset.filter((r) => r.got.priority === r.f.pri).length;
  return { n: subset.length, cat, pri, both };
};

const byRule = rows.filter((r) => r.got.source === 'rule');
const byHeuristic = rows.filter((r) => r.got.source === 'heuristic');
console.log(`Fixtures: ${rows.length}\n`);
console.log('Path         Emails  Category  Priority  Both');
for (const [name, s] of [['Known sender', score(byRule)], ['Heuristic', score(byHeuristic)], ['All', score(rows)]] as const) {
  console.log(`${name.padEnd(12)} ${String(s.n).padStart(6)}  ${pct(s.cat, s.n).padStart(8)}  ${pct(s.pri, s.n).padStart(8)}  ${pct(s.both, s.n).padStart(6)}`);
}

const perCat = new Map<string, { n: number; ok: number }>();
for (const r of rows) {
  const c = perCat.get(r.f.cat) ?? { n: 0, ok: 0 };
  c.n++; if (r.got.category === r.f.cat) c.ok++;
  perCat.set(r.f.cat, c);
}
console.log('\nPer category (category correct / emails):');
for (const [cat, c] of [...perCat].sort()) console.log(`  ${cat.padEnd(26)} ${c.ok}/${c.n}`);

const misses = rows.filter((r) => r.got.category !== r.f.cat || r.got.priority !== r.f.pri);
console.log(`\nMisses (${misses.length}):`);
for (const { f, got } of misses) {
  console.log(`  [${got.source}] ${f.from} | ${f.subject}\n      want ${f.cat} ${f.pri}, got ${got.category} ${got.priority}`);
}

const rule = score(byRule);
if (rule.both / rule.n < RULE_BAR) {
  console.error(`\nFAIL: known-sender accuracy ${pct(rule.both, rule.n)} is below ${RULE_BAR * 100}%`);
  process.exit(1);
}
