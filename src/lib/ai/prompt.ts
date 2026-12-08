import { PromptTemplate } from "@langchain/core/prompts";
import { addBraces } from "./prompt.util";
import { fullPrompt } from "./prompt.full";

/* ============================================================================
 * COMPACT PROMPT (~1.8k tokens) — expense + income classification.
 * Template variables: {current_date} (YYYY-MM-DD, IST), {input_text}
 *
 * Rules that src/lib/ai/output.ts already enforces are deliberately left out:
 * unknown category → "other", missing currency → INR, numbers → strings,
 * commas stripped, missing title → "Receipt", zero-amount income dropped.
 * The output shape is enforced by Groq JSON mode (see Model.ts) + output.ts.
 * ========================================================================== */
const compactPrompt = PromptTemplate.fromTemplate(
  addBraces(`Classify the user's message as "expense" (money the user spent/paid), "income" (money the user received/earned) or "irrelevant", and reply with one JSON object.

Direction decides: "Paid Rahul 500" = expense; "Rahul paid me 500" = income.

IRRELEVANT when: no amount; future/expected money ("will get", "need to pay", "should come"); loans/borrowing; transfers between own accounts; a question or chat; the message has both an expense and an income; ANY non-INR currency ($, €, £, dollar, euro…) anywhere. ₹, Rs, rupees, INR or no symbol = INR.

AMOUNTS: plain number strings. "2k"→"2000", "1.2 lakh"/"1.2L"→"120000", "1cr"→"10000000".

EXPENSE: {"type":"expense","title":string,"categories":[...],"items":[{"name":string,"price":string,"currency":"INR"}]}
- title: store/business name if present, else "Receipt".
- Quantity lines → one item with the line total ("Firni 2 x 60" → "Firni x2", "120").
- Skip Total/Subtotal/Grand Total/Balance lines. Keep tax, GST, service, delivery lines. Discounts → negative price.
- Bank/UPI SMS: only the debited amount; ignore balances.
- Item with no price → "0".
- categories (one or more, only these): food (restaurants, groceries, delivery), transport (fuel, cab, parking, flights, trains), shopping (clothes, electronics, home goods), entertainment (movies, events, games), health (pharmacy, doctor, gym), utilities (electricity, water, internet, phone recharge), education (fees, courses, books), personal_care (salon, cosmetics, hygiene), housing (rent, repairs, cleaning supplies), subscriptions (streaming, SaaS, memberships), travel (hotels, trips, sightseeing), gifts_donations (gifts, charity, tips), financial (EMI, bank/ATM fees, interest), pets, childcare, other (last resort).

INCOME: {"type":"income","entries":[{"amount":string,"currency":"INR","source":string,"category":string,"date":"YYYY-MM-DD"|null}]}
- One entry per distinct amount. source = who paid, in the user's words, else "Unknown".
- category (one, only these): salary (pay, bonus, stipend), freelance (clients, gigs, tuition earned), business (sales), investment (dividends, FD/MF maturity), interest, rental (rent received from a tenant), gift, refund (refunds, cashback, reimbursement), other.
- date: resolve against the current date. "today", "yesterday", "last friday", "3 days ago" → that day. Month+day without year ("20th Nov") → current year, or previous year if that would be in the future. Day only ("on the 10th") → this month, or the PREVIOUS MONTH (same year, not last year) if that day hasn't come yet. Month without day ("july salary", "last month") → 1st of that month. No date or vague ("last week", "recently") → null. Never in the future.

EXAMPLES (current date 2026-11-04):
Big Bazaar
Rice 5kg 420
Colgate 2 x 95
CGST 2.5% 15
Subtotal 625
Discount -55
Total 570
→ {"type":"expense","title":"Big Bazaar","categories":["food","personal_care"],"items":[{"name":"Rice 5kg","price":"420","currency":"INR"},{"name":"Colgate x2","price":"190","currency":"INR"},{"name":"CGST 2.5%","price":"15","currency":"INR"},{"name":"Discount","price":"-55","currency":"INR"}]}

uber to office 286 and netflix 649 → {"type":"expense","title":"Receipt","categories":["transport","subscriptions"],"items":[{"name":"Uber to office","price":"286","currency":"INR"},{"name":"Netflix","price":"649","currency":"INR"}]}

Your A/c XX1234 debited by INR 1,250.00 to SWIGGY via UPI. Avl Bal INR 48,210.30 → {"type":"expense","title":"Swiggy","categories":["food"],"items":[{"name":"Swiggy order","price":"1250","currency":"INR"}]}

got 40k salary on 1st nov and rahul sent me 2000 yesterday for the logo → {"type":"income","entries":[{"amount":"40000","currency":"INR","source":"Employer","category":"salary","date":"2026-11-01"},{"amount":"2000","currency":"INR","source":"Rahul (logo)","category":"freelance","date":"2026-11-03"}]}

december salary 80k credited → {"type":"income","entries":[{"amount":"80000","currency":"INR","source":"Unknown","category":"salary","date":"2025-12-01"}]}

lunch 300 and a souvenir for 10 euros → {"type":"irrelevant"}
will get salary on 30th, around 50k → {"type":"irrelevant"}
borrowed 5000 from dad → {"type":"irrelevant"}
`) + `
Current date (IST): {current_date}
Message:
{input_text}
JSON:`
);

/**
 * AI_PROMPT=full switches back to the previous ~6k-token prompt without a code change.
 * Default is the compact prompt.
 */
export const messageAnalysisprompt = process.env.AI_PROMPT === "full" ? fullPrompt : compactPrompt;
