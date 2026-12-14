# Labelwise

Sorts and prioritizes your Gmail **with labels only**. It never deletes, archives, moves,
marks read, sends or forwards anything.

> Status: early development. Phase 1 (shared core) is done; the Gmail setup isn't usable yet.

## What's here

| Path | What it does |
|---|---|
| `core/taxonomy.ts` | 44 categories (Finance, Insurance, Jobs, Shopping, Food & Grocery, Travel, Bills, Health, Education, Govt, Entertainment, …) and the P1/P2/P3 rules |
| `core/rules.ts` | Known-sender rules, keeping a brand's orders apart from its sales mail |
| `core/classify.ts` | The no-AI fallback: keyword hints for unknown senders, plus priority |
| `core/redact.ts` | Masks OTPs, card/account/phone numbers, UPI IDs, PAN, IBAN before anything leaves your account |
| `core/guard.ts` | The safety allow-list: only Labelwise's own labels may ever be added or removed |
| `packs/*.json` | Sender packs: `global`, `in`, `us`, `uk` |
| `tests/` | Unit tests and an accuracy report over hand-labeled test emails |

## Develop

Needs Node 24.

```bash
npm install
npm run check   # type check, tests, accuracy report
```

## License

MIT
