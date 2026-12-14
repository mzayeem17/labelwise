// The no-AI path: sender rules first, then a keyword heuristic for unknown senders,
// then a priority. The AI (Phase 5) replaces the heuristic, never the sender rules.

import { category, P1_KEYWORDS, type Priority } from './taxonomy.ts';
import { classifyByRules, containsAny, looksPromotional, type SenderRule } from './rules.ts';

export interface Email {
  from: string; // bare address
  subject: string;
  snippet: string; // ~500 chars, already masked before it goes anywhere external
  date: Date;
  listUnsubscribe?: boolean; // has a List-Unsubscribe header (bulk mail)
}

export interface Classification {
  category: string;
  priority: Priority;
  source: 'rule' | 'heuristic';
}

// First match wins, so order matters: specific before generic.
const HINTS: Array<[string, string[]]> = [
  ['security', ['otp', 'one-time password', 'one time password', 'verification code', 'security code',
    'login code', 'sign-in', 'new login', 'password reset', 'reset your password', 'two-factor', '2-step',
    'suspicious', 'ओटीपी']],
  ['jobs.interviews', ['interview', 'इंटरव्यू']],
  ['jobs.applications', ['your application', 'application received', 'thank you for applying', 'applied for']],
  ['jobs.alerts', ['job alert', 'jobs for you', 'new jobs', 'recommended jobs', 'jobs matching']],
  ['jobs.recruiters', ['recruiter', 'opportunity at', 'hiring for', 'your profile for', 'offer letter']],
  ['govt.tax', ['income tax', 'tax return', 'itr', 'tax refund', 'form 16', 'gst', 'आयकर']],
  ['govt.identity', ['aadhaar', 'kyc', 'pan card', 'आधार']],
];

const HINTS_AFTER_PROMO: Array<[string, string[]]> = [
  ['insurance.health', ['health insurance', 'mediclaim', 'health policy']],
  ['insurance.life', ['life insurance', 'term plan', 'term insurance']],
  ['insurance.vehicle', ['car insurance', 'motor insurance', 'bike insurance', 'home insurance']],
  ['finance.cards', ['credit card', 'debit card', 'your card', 'card statement', 'card ending']],
  ['finance.loans', ['emi', 'loan']],
  ['finance.investments', ['mutual fund', 'sip', 'portfolio', 'demat', 'contract note', 'dividend']],
  ['finance.payments', ['upi', 'payment received', 'you paid', 'sent you', 'money received', 'wallet']],
  ['finance.banks', ['account statement', 'a/c', 'debited', 'credited', 'neft', 'imps', 'बैंक']],
  ['shopping.deliveries', ['shipped', 'out for delivery', 'delivered', 'tracking', 'return', 'refund']],
  ['shopping.orders', ['your order', 'order confirmed', 'order placed', 'ऑर्डर']],
  ['food.grocery', ['grocery', 'groceries', 'instamart']],
  ['food.dining', ['table reservation', 'reservation at', 'your table']],
  ['food.delivery', ['food order', 'your meal', 'restaurant']],
  ['travel.flights', ['flight', 'boarding pass', 'web check-in']],
  ['travel.trains', ['train', 'bus ticket', 'pnr']],
  ['travel.stays', ['hotel', 'your stay', 'check-in']],
  ['travel.cabs', ['your ride', 'your trip', 'cab', 'driver']],
  ['bills.utilities', ['electricity bill', 'gas bill', 'water bill', 'bijli', 'बिजली']],
  ['bills.telecom', ['recharge', 'broadband', 'mobile bill', 'postpaid', 'data pack']],
  ['bills.rent', ['rent']],
  ['bills.subscriptions', ['subscription', 'renewal', 'membership', 'receipt']],
  ['health.labs', ['lab test', 'sample collection', 'test report']],
  ['health.pharmacy', ['medicine', 'prescription', 'pharmacy']],
  ['health.doctors', ['appointment', 'doctor', 'consultation', 'hospital']],
  ['health.fitness', ['workout', 'gym', 'fitness']],
  ['education.exams', ['admit card', 'exam', 'result', 'hall ticket']],
  ['education.school', ['semester', 'admission', 'school', 'college', 'tuition']],
  ['education.courses', ['course', 'lesson', 'webinar', 'certificate']],
  ['entertainment.events', ['tickets', 'concert', 'event']],
  ['entertainment.streaming', ['episode', 'new season', 'watch now', 'streaming']],
  ['social.networks', ['commented', 'liked your', 'tagged you', 'friend request', 'mentioned you', 'new follower']],
];

const FREE_MAIL = ['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in', 'outlook.com', 'hotmail.com',
  'live.com', 'icloud.com', 'me.com', 'proton.me', 'protonmail.com', 'rediffmail.com', 'aol.com'];

export function heuristicCategory(email: Email): string {
  const text = `${email.subject}\n${email.snippet}`;
  const first = (hints: Array<[string, string[]]>) => hints.find(([, words]) => containsAny(text, words))?.[0];
  const early = first(HINTS);
  if (early) return early;
  if (looksPromotional(email.subject)) return 'promotions';
  const late = first(HINTS_AFTER_PROMO);
  if (late) return late;
  const domain = email.from.slice(email.from.lastIndexOf('@') + 1).toLowerCase();
  if (FREE_MAIL.includes(domain) && !email.listUnsubscribe) return 'personal';
  if (email.listUnsubscribe) return 'social.newsletters';
  return 'review';
}

const OTP_WORDS = ['otp', 'one-time password', 'one time password', 'verification code', 'login code', 'security code', 'ओटीपी'];
const NEVER_URGENT = new Set(['promotions', 'social.newsletters', 'social.networks', 'social.communities', 'jobs.alerts']);
const DAY = 86_400_000;

export function priorityFor(email: Email, categoryId: string, now: Date): Priority {
  // Backfill: priority on month-old mail is meaningless, so don't spend effort (or AI calls) on it.
  if (now.getTime() - email.date.getTime() > 30 * DAY) return 'P3';
  const text = `${email.subject}\n${email.snippet}`;
  // OTPs are used within seconds; an hour later they're clutter.
  if (categoryId === 'security' && containsAny(text, OTP_WORDS)) return 'P3';
  if (!NEVER_URGENT.has(categoryId) && containsAny(text, P1_KEYWORDS)) return 'P1';
  if (categoryId === 'personal' && text.includes('?')) return 'P1';
  return category(categoryId).priority;
}

/** `rules` must be sorted with sortRules. */
export function classifyDeterministic(email: Email, rules: SenderRule[], now: Date): Classification {
  const hit = classifyByRules(email.from, email.subject, rules);
  const cat = hit ? hit.category : heuristicCategory(email);
  return { category: cat, priority: priorityFor(email, cat, now), source: hit ? 'rule' : 'heuristic' };
}
