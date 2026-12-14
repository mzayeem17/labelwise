import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Ajv } from 'ajv';
import { redact } from '../core/redact.ts';
import { CATEGORIES } from '../core/taxonomy.ts';
import { classifyByRules, containsAny, senderMatches, sortRules, validatePack, type Pack } from '../core/rules.ts';
import { classifyDeterministic, priorityFor, type Email } from '../core/classify.ts';

const NOW = new Date('2026-12-14T10:00:00Z');
const mail = (from: string, subject: string, snippet = '', daysAgo = 0, listUnsubscribe = false): Email =>
  ({ from, subject, snippet, date: new Date(NOW.getTime() - daysAgo * 86_400_000), listUnsubscribe });

test('masking: every sensitive pattern is hidden', () => {
  const cases: Array<[string, string]> = [
    ['Your OTP is 482913. Do not share.', 'Your OTP is [CODE]. Do not share.'],
    ['Use verification code: 7731 to sign in', 'Use verification code: [CODE] to sign in'],
    ['आपका ओटीपी 556677 है', 'आपका ओटीपी [CODE] है'],
    ['Code 482913 expires soon', 'Code [CODE] expires soon'],
    ['Card 4111 1111 1111 1111 was charged', 'Card [NUMBER] was charged'],
    ['A/c 50100123456789 debited', 'A/c [NUMBER] debited'],
    ['Call +91 98765 43210 now', 'Call [NUMBER] now'],
    ['Call (555) 123-4567', 'Call ([NUMBER]'],
    ['SSN 123-45-6789 on file', 'SSN [NUMBER] on file'],
    ['Aadhaar 1234 5678 9012 linked', 'Aadhaar [NUMBER] linked'],
    ['PAN ABCDE1234F verified', 'PAN [ID] verified'],
    ['IBAN GB82 WEST 1234 5698 7654 32 updated', 'IBAN [IBAN] updated'],
    ['Paid to rahul99@okhdfcbank.', 'Paid to [UPI].'],
    ['Sent from 9876543210@ybl', 'Sent from [UPI]'],
    ['482913 is your login code', '[CODE] is your login code'],
  ];
  for (const [input, want] of cases) assert.equal(redact(input), want, input);
});

test('masking: harmless text survives', () => {
  const keep = [
    'Write to support@amazon.in or help@my-bank.com',
    'Rs 1,50,000 due on 2026-12-20',
    'Total 15000.50 for card ending 1234',
    'Meeting at 10:30 on 12/11/2026',
  ];
  for (const text of keep) assert.equal(redact(text), text);
});

test('word matching works like Gmail search', () => {
  assert.ok(containsAny('Your order has shipped', ['order']));
  assert.ok(!containsAny('Reordered items', ['order']));
  assert.ok(containsAny('Get 50% off today', ['% off']));
  assert.ok(containsAny('आपका ऑर्डर भेज दिया गया', ['ऑर्डर']));
  assert.ok(!containsAny('Your offer letter is attached', ['offers']));
});

test('sender matching: domains include subdomains, addresses are exact', () => {
  assert.ok(senderMatches('alerts@hdfcbank.net', 'hdfcbank.net'));
  assert.ok(senderMatches('x@mail.hdfcbank.net', 'hdfcbank.net'));
  assert.ok(!senderMatches('x@nothdfcbank.net', 'hdfcbank.net'));
  assert.ok(senderMatches('Jobs-Noreply@LinkedIn.com', 'jobs-noreply@linkedin.com'));
  assert.ok(!senderMatches('news@linkedin.com', 'jobs-noreply@linkedin.com'));
});

test('rules: same brand, transactional vs promotional mail stay apart', () => {
  const rules = sortRules([
    { name: 'Amazon', match: 'amazon.in', category: 'promotions' },
    { name: 'Amazon', match: 'amazon.in', category: 'shopping.orders', subject: ['order'] },
    { name: 'Amazon', match: 'amazon.in', category: 'shopping.deliveries', subject: ['shipped'] },
  ]);
  assert.equal(classifyByRules('auto-confirm@amazon.in', 'Your Amazon.in order #123', rules)?.category, 'shopping.orders');
  assert.equal(classifyByRules('ship@amazon.in', 'Your package has shipped', rules)?.category, 'shopping.deliveries');
  assert.equal(classifyByRules('store-news@amazon.in', 'Great Indian Festival sale is live', rules)?.category, 'promotions');
  assert.equal(classifyByRules('a@unknown.com', 'Your order', rules), null);
});

test('rules: a catch-all brand rule sends marketing subjects to Promotions', () => {
  const rules = sortRules([{ name: 'HDFC', match: 'hdfcbank.net', category: 'finance.banks' }]);
  assert.equal(classifyByRules('alerts@hdfcbank.net', 'Rs 500 debited from A/c', rules)?.category, 'finance.banks');
  assert.equal(classifyByRules('offers@hdfcbank.net', 'Your pre-approved loan is waiting', rules)?.category, 'promotions');
});

test('rules: exact address beats domain', () => {
  const rules = sortRules([
    { name: 'LinkedIn', match: 'linkedin.com', category: 'social.networks' },
    { name: 'LinkedIn', match: 'jobs-noreply@linkedin.com', category: 'jobs.alerts' },
  ]);
  assert.equal(classifyByRules('jobs-noreply@linkedin.com', '30 new jobs for you', rules)?.category, 'jobs.alerts');
  assert.equal(classifyByRules('messages@linkedin.com', 'Priya commented', rules)?.category, 'social.networks');
});

test('priority: OTP is P3, old mail is P3, urgent words are P1', () => {
  assert.equal(priorityFor(mail('a@b.com', 'Your OTP is [CODE]'), 'security', NOW), 'P3');
  assert.equal(priorityFor(mail('a@b.com', 'Suspicious sign-in attempt'), 'security', NOW), 'P1');
  assert.equal(priorityFor(mail('a@b.com', 'Payment failed for your card'), 'finance.cards', NOW), 'P1');
  assert.equal(priorityFor(mail('a@b.com', 'Payment failed for your card', '', 45), 'finance.cards', NOW), 'P3');
  assert.equal(priorityFor(mail('a@b.com', 'Last date: 70% off sale'), 'promotions', NOW), 'P3');
  assert.equal(priorityFor(mail('friend@gmail.com', 'Dinner Saturday?'), 'personal', NOW), 'P1');
  assert.equal(priorityFor(mail('a@b.com', 'Your statement is ready'), 'finance.banks', NOW), 'P2');
});

test('heuristic: unknown senders still get a sensible category', () => {
  const c = (e: Email) => classifyDeterministic(e, [], NOW).category;
  assert.equal(c(mail('noreply@newbank.example', 'Your OTP is [CODE]')), 'security');
  assert.equal(c(mail('hr@startup.io', 'Interview schedule for Friday')), 'jobs.interviews');
  assert.equal(c(mail('friend@gmail.com', 'Photos from the trip')), 'personal');
  assert.equal(c(mail('hello@blog.example', 'Weekly digest', '', 0, true)), 'social.newsletters');
  assert.equal(c(mail('x@unknown.example', 'Hmm')), 'review');
});

test('taxonomy: ids and label paths are unique', () => {
  assert.equal(new Set(CATEGORIES.map((c) => c.id)).size, CATEGORIES.length);
  assert.equal(new Set(CATEGORIES.map((c) => c.path)).size, CATEGORIES.length);
});

test('packs: every pack passes the schema and points at real categories', () => {
  const schema = JSON.parse(readFileSync('packs/schema.json', 'utf8'));
  const validate = new Ajv({ allErrors: true }).compile(schema);
  const files = readdirSync('packs').filter((f) => f.endsWith('.json') && f !== 'schema.json');
  assert.ok(files.length >= 4);
  for (const f of files) {
    const pack = JSON.parse(readFileSync(`packs/${f}`, 'utf8')) as Pack;
    assert.ok(validate(pack), `${f}: ${JSON.stringify(validate.errors)}`);
    assert.deepEqual(validatePack(pack), [], f);
    // Two catch-alls for one sender would make the second one dead code.
    const catchAlls = pack.rules.filter((r) => !r.subject).map((r) => r.match);
    assert.equal(new Set(catchAlls).size, catchAlls.length, `${f}: duplicate catch-all rule`);
  }
});

test('safety: deleting, archiving, marking read or spamming mail is impossible', async () => {
  const { checkLabelChange, checkFilter, checkUndo, ForbiddenAction } = await import('../core/guard.ts');
  const own = new Set(['Label_1', 'Label_2']);
  // Each of these is how the Gmail API deletes, archives, marks read, spams or stars mail.
  for (const [add, remove] of [[['TRASH'], []], [[], ['INBOX']], [[], ['UNREAD']], [['SPAM'], []], [['STARRED'], []], [['Label_9'], []]]) {
    assert.throws(() => checkLabelChange(add, remove, own), ForbiddenAction, `${add} / ${remove}`);
  }
  checkLabelChange(['Label_1'], ['Label_2'], own); // our own labels: fine

  const crit = { from: 'a@b.com' };
  assert.throws(() => checkFilter({ criteria: crit, action: { addLabelIds: ['Label_1'], removeLabelIds: ['INBOX'] } }, own), ForbiddenAction);
  assert.throws(() => checkFilter({ criteria: crit, action: { addLabelIds: ['Label_1'], forward: 'x@evil.com' } }, own), ForbiddenAction);
  assert.throws(() => checkFilter({ criteria: crit, action: { addLabelIds: ['TRASH'] } }, own), ForbiddenAction);
  checkFilter({ criteria: crit, action: { addLabelIds: ['Label_1'] } }, own);

  assert.throws(() => checkUndo('filter', 'users-own-filter', new Set(['filter:ours'])), ForbiddenAction);
  checkUndo('filter', 'ours', new Set(['filter:ours']));
});
