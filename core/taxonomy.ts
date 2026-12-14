// The default categories. Each email gets exactly one category leaf and one priority.
// `id` is stable (packs and rules point at it); `path` is the Gmail label and can be renamed.

export type Priority = 'P1' | 'P2' | 'P3';

export interface Category {
  id: string;
  path: string;
  priority: Priority; // default when nothing more specific applies
}

const leaves: Array<[string, string, Priority]> = [
  ['finance.banks', 'Finance/Banks', 'P2'],
  ['finance.cards', 'Finance/Credit Cards', 'P2'],
  ['finance.payments', 'Finance/Payments & Wallets', 'P3'],
  ['finance.investments', 'Finance/Investments', 'P2'],
  ['finance.loans', 'Finance/Loans & EMIs', 'P2'],

  ['insurance.health', 'Insurance/Health', 'P2'],
  ['insurance.life', 'Insurance/Life', 'P2'],
  ['insurance.vehicle', 'Insurance/Vehicle & Home', 'P2'],

  ['jobs.applications', 'Jobs/Applications', 'P2'],
  ['jobs.recruiters', 'Jobs/Recruiters', 'P1'],
  ['jobs.interviews', 'Jobs/Interviews', 'P1'],
  ['jobs.alerts', 'Jobs/Job Alerts', 'P3'],

  ['shopping.orders', 'Shopping/Orders', 'P2'],
  ['shopping.deliveries', 'Shopping/Deliveries & Returns', 'P2'],

  ['food.delivery', 'Food & Grocery/Food Delivery', 'P3'],
  ['food.grocery', 'Food & Grocery/Grocery', 'P3'],
  ['food.dining', 'Food & Grocery/Dining Out', 'P3'],

  ['travel.flights', 'Travel/Flights', 'P2'],
  ['travel.trains', 'Travel/Trains & Buses', 'P2'],
  ['travel.stays', 'Travel/Hotels & Stays', 'P2'],
  ['travel.cabs', 'Travel/Cabs & Rides', 'P3'],

  ['bills.utilities', 'Bills/Electricity, Gas & Water', 'P2'],
  ['bills.telecom', 'Bills/Mobile & Internet', 'P2'],
  ['bills.subscriptions', 'Bills/Subscriptions', 'P3'],
  ['bills.rent', 'Bills/Rent & Housing', 'P2'],

  ['health.doctors', 'Health/Doctors & Hospitals', 'P2'],
  ['health.pharmacy', 'Health/Pharmacy', 'P3'],
  ['health.labs', 'Health/Lab Tests', 'P2'],
  ['health.fitness', 'Health/Fitness', 'P3'],

  ['education.school', 'Education/School & College', 'P2'],
  ['education.courses', 'Education/Courses', 'P3'],
  ['education.exams', 'Education/Exams & Results', 'P2'],

  ['govt.tax', 'Govt/Tax', 'P1'],
  ['govt.services', 'Govt/Services', 'P2'],
  ['govt.identity', 'Govt/Identity & KYC', 'P2'],

  ['entertainment.streaming', 'Entertainment/Streaming', 'P3'],
  ['entertainment.events', 'Entertainment/Events & Tickets', 'P2'],

  ['social.newsletters', 'Newsletters & Social/Newsletters', 'P3'],
  ['social.networks', 'Newsletters & Social/Social Networks', 'P3'],
  ['social.communities', 'Newsletters & Social/Communities', 'P3'],

  ['security', 'Security & Accounts', 'P2'],
  ['personal', 'Personal', 'P2'],
  ['promotions', 'Promotions', 'P3'],
  ['review', 'Review', 'P2'],
];

export const CATEGORIES: Category[] = leaves.map(([id, path, priority]) => ({ id, path, priority }));

const byId = new Map(CATEGORIES.map((c) => [c.id, c]));

export function category(id: string): Category {
  const c = byId.get(id);
  if (!c) throw new Error(`Unknown category id: ${id}`);
  return c;
}

export const isCategoryId = (id: string): boolean => byId.has(id);

export const priorityLabel = (p: Priority): string => `Priority/${p}`;

// Words that make a mail P1 the moment it arrives (also compiled into native filters later).
// Users edit this list in the Sheet.
export const P1_KEYWORDS = [
  'payment failed', 'payment declined', 'transaction declined', 'overdue', 'past due',
  'due today', 'due tomorrow', 'final notice', 'final reminder', 'last date',
  'suspicious', 'unusual sign-in', 'unusual activity', 'new sign-in', 'used to sign in', 'new device', 'account locked',
  'account suspended', 'account blocked', 'interview', 'offer letter', 'action required',
  'tax notice', 'demand notice',
];
