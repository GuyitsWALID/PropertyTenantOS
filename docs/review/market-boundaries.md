# Where the market already has answers

Supplementary desk research, 29 December 2026. The working customer is a landlord or small manager recording USD rent, including payments received outside the app. The starting point is PropertyOS at `8e1fe99`. Each link documents a public workflow. Availability can depend on market, account and subscription. These examples widen the comparison beyond residential suites. They overlap with the main study and should be counted once per vendor.

## Follow the money when something goes wrong

Consider a $1,200 May charge. A manager enters $500 received on June 2, then discovers the entry was for another lease. Can the manager find the affected balance, undo the mistake, recover the right amount, and explain both months without exporting to a spreadsheet?

| Product | Documented path or constraint | Implication for PropertyOS |
| --- | --- | --- |
| [Landlord Studio](https://help.landlordstudio.com/en/articles/4813815-managing-rent-arrears) | Staff must flag a short payment as incomplete for the remaining balance to carry forward in the documented flow. | Keep $700 visible automatically. Show the June receipt separately from the May obligation. |
| [RentRedi](https://help.rentredi.com/en/articles/3313901-how-to-delete-a-charge) | Unpaid charges can be deleted. Paid charges are protected. [Payment removal](https://help.rentredi.com/en/articles/3314283-how-to-delete-a-payment) starts on the unit and charge. | Show which payment is blocking a correction and preserve the original amount and reason. |
| [Baselane](https://support.baselane.com/hc/en-us/articles/58542161114651-How-to-Set-Up-and-Manage-Rent-Tracking-in-Baselane) | Manual tracking, optional reminders and deposit matching coexist. [Invoice edits](https://support.baselane.com/hc/en-us/articles/25483567935387-How-do-I-edit-mark-as-paid-or-delete-a-rent-invoice-on-Baselane) disable enrolled tenants’ Auto Pay. | Explain consequences before confirmation. Keep recording a receipt distinct from initiating a transfer. |
| [Hemlane](https://support.hemlane.com/hc/en-us/articles/115008474688-How-Do-I-Cancel-a-Single-Payment-Request) | A request with an in-transit payment cannot be edited or canceled. Incomplete requests have a separate path for cash received elsewhere. | Show valid next steps for the actual state. A manual ledger should never imply it can refund a resident. |
| [DoorLoop](https://support.doorloop.com/en/articles/6330092-record-a-reversed-payment-from-a-tenant) | The instructions distinguish a returned payment from a data-entry error. A separate [audit report](https://support.doorloop.com/en/articles/14489347-audit-log-report-track-every-change-in-your-account) exposes change history. | An audit log alone is a weak differentiator. Test how quickly an operator can explain a correction from the affected row. |

At baseline, PropertyOS computes the remaining amount automatically. But its charge key is one row per lease and month. Voiding that row permanently suppresses regeneration. Even with a valid lease, an operator cannot recover the charge through the interface. The dashboard also attributes payments to rent month only. See [charge creation and rollups](../../portfolio.mjs), [the original schema](../../db/002-rent-ledger.sql) and [the workspace](../../app/workspace.jsx).

## Check nearby categories before claiming a gap

| Segment | Examples and evidence | What carries over |
| --- | --- | --- |
| Multifamily | [Entrata](https://www.entrata.com/products/payments-ai) documents balance queries, payment plans and communication logs. [RealPage LOFT](https://www.realpage.com/solutions/resident-portal/) joins applications, rent and services. [EliseAI](https://eliseai.com/delinquency) can answer balance questions within another conversation. | A single inbox, reminders and AI replies already exist. For a sole operator, first make the underlying numbers and next action easy to check. |
| UK letting and agency operations | [Goodlord](https://www.goodlord.com/product/rent-collection) references inbound payments to tenants and automates reminders. [PayProp](https://www.payprop.com/features/arrears-management) connects live arrears, follow-up and monthly reporting. | An actionable overdue list needs payment context and a clear period. |
| Australian property management | [PropertyMe](https://www.propertyme.com/manage-pm) connects date and status triggers with tasks, conversations and arrears alerts. | A queue by itself is parity. Test whether a small operator can use it without configuring workflows. |
| Commercial and mixed portfolios | [Re-Leased](https://www.re-leased.com/product/arrears-credit-control) describes invoice generation, aging by tenant, portfolio filters, exports and reconciliation. | Carry over aging and exportability. A monthly residential charge model does not cover commercial recoveries or indexation. |
| Regional rental and society operations | [HappyTenant](https://happytenant.io/faq/) documents reversible archiving and renewal reminders. [Mygate](https://mygate.com/society-accounting-software/) supports Indian housing society accounting by flat. | Preserve linked records. Treat society dues and jurisdiction-specific workflows as separate products until demand is established. |
| Short stays | [Guesty](https://www.guesty.com/solutions/vacation-rental/) synchronizes booking channels, nightly rates and guest messages. [Hostaway](https://www.hostaway.com/features/channel-manager) centralizes reservations and tasks. | Adopt clear handoffs. Reservation inventory and nightly pricing require a different calendar and billing model. |
| Community associations | [TownSq](https://www.townsq.io/pricing) covers architectural review, violations and voting options. [Condo Control](https://www.condocontrol.com/resident/amenity-booking/) applies limits to amenity reservations. | Borrow explicit approval states where useful. These buyers manage members and shared assets. |

## How to test the opportunity

The hypothesis is that a small operator values a short, explainable correction workflow across the rent ledger and daily follow-up. Public evidence rules out exclusivity claims for the individual features. It does not measure willingness to switch.

1. Give five independent managers the same fictional May and June records, including one partial payment, one mistaken void, a lease ending early and one unresolved repair. Compare their existing process with PropertyOS in alternating order.
2. Measure time to identify the two months’ totals, number of screen changes, mistakes, and whether another person can reconstruct the correction. Verify the three financial states against a fixed answer key. After $500 the balance is $700. Voiding the payment restores $1,200. A subsequent payment on the correct lease must leave the first lease unchanged.
3. A proposed launch threshold is four of five participants completing the case without help, zero incorrect balances, and at least 25% lower median handling time. These are future targets. If current tools match the result, investigate migration friction and portfolio setup before investing in automation.
