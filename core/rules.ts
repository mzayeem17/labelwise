// Layer 1: deterministic sender rules (from packs, learned, or added by the user).
// The same rules are later compiled into native Gmail filters, so matching here only uses
// what a Gmail filter can see: the sender and the subject.

import { isCategoryId } from './taxonomy.ts';

export interface SenderRule {
  name: string;
  match: string; // domain (subdomains included) or one exact address
  category: string;
  subject?: string[]; // apply only if the subject contains one of these (case-insensitive)
}

export interface Pack {
  region: string;
  rules: SenderRule[];
}

// Subjects that mark a brand's marketing mail. A rule without subject keywords hands these
// to Promotions, so "Amazon sale" never lands in Shopping/Orders.
export const PROMO_WORDS = [
  // 'offers' not 'offer', so an "offer letter" is never treated as marketing
  'sale', '% off', 'flat off', 'discount', 'coupon', 'deals', 'deal of', 'offers', 'special offer', 'cashback up to',
  'limited time', 'shop now', 'new arrivals', 'exclusive', 'pre-approved', 'free shipping',
  'last chance', 'ऑफर', 'सेल',
];

const escape = (w: string): string => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const reCache = new Map<string, RegExp>();

/** Whole-word, case-insensitive match, like Gmail search, so filters and this engine agree. */
export function containsAny(text: string, words: string[]): boolean {
  const key = words.join('\u0000');
  let re = reCache.get(key);
  if (!re) {
    const wordy = /[\p{L}\p{M}\p{N}]/u;
    const edge = '[^\\p{L}\\p{M}\\p{N}]';
    // Word edges only where the keyword itself starts/ends with a letter or digit ("50% off").
    const parts = words.map((w) =>
      (wordy.test(w[0]) ? `(?:^|${edge})` : '') + escape(w) + (wordy.test(w.at(-1)!) ? `(?=$|${edge})` : ''));
    re = new RegExp(parts.join('|'), 'iu');
    reCache.set(key, re);
  }
  return re.test(text);
}

const has = containsAny;

export const looksPromotional = (subject: string): boolean => has(subject, PROMO_WORDS);

export function senderMatches(from: string, match: string): boolean {
  const addr = from.trim().toLowerCase();
  const m = match.toLowerCase();
  if (m.includes('@')) return addr === m;
  const domain = addr.slice(addr.lastIndexOf('@') + 1);
  return domain === m || domain.endsWith('.' + m);
}

// Most specific first: exact address before domain, longer domain before shorter,
// keyword rules before catch-alls. Stable, so pack order breaks ties.
const specificity = (r: SenderRule): number =>
  (r.match.includes('@') ? 10_000 : 0) + r.match.length * 10 + (r.subject ? 1 : 0);

export function sortRules(rules: SenderRule[]): SenderRule[] {
  return [...rules].sort((a, b) => specificity(b) - specificity(a));
}

export interface RuleHit {
  category: string;
  rule: SenderRule;
}

/** `rules` must already be sorted with sortRules. Returns null for unknown senders. */
export function classifyByRules(from: string, subject: string, rules: SenderRule[]): RuleHit | null {
  for (const rule of rules) {
    if (!senderMatches(from, rule.match)) continue;
    if (rule.subject) {
      if (has(subject, rule.subject)) return { category: rule.category, rule };
      continue;
    }
    const category = looksPromotional(subject) ? 'promotions' : rule.category;
    return { category, rule };
  }
  return null;
}

/** Packs are user-editable data: reject anything that would mislabel silently. */
export function validatePack(pack: Pack): string[] {
  const errors: string[] = [];
  pack.rules.forEach((r, i) => {
    if (!isCategoryId(r.category)) errors.push(`${pack.region}[${i}] ${r.name}: unknown category ${r.category}`);
    if (r.match !== r.match.toLowerCase()) errors.push(`${pack.region}[${i}] ${r.name}: match must be lowercase`);
  });
  return errors;
}
