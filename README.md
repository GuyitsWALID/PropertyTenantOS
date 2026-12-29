# PropertyOS

PropertyOS gives independent landlords and small property managers (1–50 units) one calm, processor-agnostic workspace to manage rental properties, track USD rent on both obligation and cash-received bases, resolve billing corrections cleanly, export CPA-ready records, and follow up on maintenance. Each account starts with its own isolated portfolio.

## Manage your portfolio

Keep properties, units, tenants, and leases together with instant search and filtering. Track occupancy by property, safely delete unreferenced records without risking financial history, and enforce optimistic concurrency checks so concurrent edits never overwrite each other.

## Dual-basis USD rent ledger & typed charges

Choose any rent month via cross-browser Period controls (persisted in URL state) and generate idempotent base rent charges for active leases. Add multi-line typed charges (`Prorated rent`, `Late fee`, `Utility`, `Security deposit`, `Other`) and `Credit` adjustments alongside monthly rent.

Record manual/offline USD payments (Bank transfer, Check, Cash, Card, or Other) including partial payments with automatic balance carry-forward and future-date guardrails. Separate **Rent Obligation Month** from **Cash Received Date** across the 6-month Overview collections chart and Rent Payment History, with cross-period receipts explicitly tagged.

## Recoverable corrections & chronological Lease Ledger

Void mistaken payments or rent charges through guided dialogs with consequence previews, mandatory audit reasons, and 1-click links to void blocking payments first. Voiding a charge preserves the immutable void audit row without permanently blocking regeneration or lease re-extension.

Open any lease's chronological **Lease Ledger** drawer (or mobile drag-to-dismiss sheet) to review every charge, fee, credit, payment, running balance, and optional voided audit trail, or print a clean Tenant Lease Statement.

## Export portability

Export formula-safe RFC 4180 CSVs for the Monthly Rent Roll (obligation basis), Cash Receipts Register (receipt-date basis), and Per-Lease Tenant Statement (with optional void audit footnotes), plus a full Portfolio JSON backup — with zero payment-rail lock-in.

## Unified Needs Attention queue & maintenance lifecycle

Overview surfaces overdue rent charges, ungenerated current-month charges, leases expiring within 60 days, and open/high-priority work orders in a single zero-config **Needs Attention** queue.

Track maintenance work orders with descriptions, categories (`Plumbing`, `Electrical`, `HVAC`, `Appliance`, `Structural`, `Pest`, `Turn / Make-ready`, `General`), optional repair costs in integer USD cents, vendor contacts, resolution dates, resolution notes, and multi-facet filtering.

## Development & verification

```bash
npm test              # Pure domain & export unit tests
npm run db:migrate    # Apply PostgreSQL migrations (local Better Auth or PROPERTYOS_AUTH_PROVIDER=neon)
npm run test:postgres # PostgreSQL 18 integration, concurrency, index & Neon-migration suite
npm run build         # Production Next.js 16 build
node scripts/ui-check.mjs # Full Playwright desktop (1440x900) + mobile (375x812) E2E & a11y suite
```
