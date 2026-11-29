> **New here? Start with "Run it" below, then read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (how everything fits).**

# Pickup Ready

> **Scaler × Whispr Hackathon — Round 2**
> Team: Sanjay J K, Yuva D | Theme: Livelihoods and Small Business | State: Tamil Nadu

---

## "Speak your order. Travel only when it's reserved."

Pickup Ready is a **voice order desk** for Tamil wholesale provisions shops and the small retailers who restock from them. The retailer calls the usual number and speaks Tamil — mixed with English brand names, like always. The system checks live stock, settles shortages on the spot, reserves the confirmed bag, and hands the packer a printed list. **The retailer travels only when the order is guaranteed.**

---

## The Problem

A small retailer phones a wholesale provisions shop to place an order, then travels to collect it, only to find items missing: out of stock, noted wrongly, or sold to someone else. The trip is wasted, the retailer's own shop runs short, and the wholesaler loses the sale and spends the day on call-backs.

- India has an estimated **13–14 million kirana stores**, which still drive roughly **85–90%** of mass grocery sales *(Redseer, 2026)*
- A typical kirana buys from **3–10 wholesalers**; a wholesale mandi run typically takes **half a day** away from the shop *(McKinsey, 2022)*
- **40%** of retailers surveyed named supply-chain inefficiencies as their main procurement pain point *(Redseer, 2024)*
- **63%** of wholesale distributors say they lose sales because the right stock is not available *(Phocas, 2026)*

---

## Why Voice Comes First

Orders already happen over the phone in Tamil shop-talk (moodai, tin, vaati). Retailers are mid-shop with busy hands, and typing a long catalog order into an app does not fit the counter. The key moment is a live back-and-forth ("tea is out, take this brand?") that a form cannot handle. Voice is the interface the retailer already uses — **no new habit is needed**.

---

## The Seven Features

| # | Feature | Description |
|---|---------|-------------|
| 1 | **Live stock check on the call** | Checks inventory during the call and settles shortages with alternatives on the spot — retailer only travels when the bag is guaranteed |
| 2 | **Stock reservation + packing list** | Reserves stock, fixes a pickup time, and sends a packing list to the counter staff |
| 3 | **Open bag updates** | "order 42-la oru oil tin add pannunga" updates the packer's live list mid-packing |
| 4 | **Auto-billing + WhatsApp bill** | When packing is done, auto-bills and sends a WhatsApp-style bill with a pickup code |
| 5 | **Back-in-stock notifications** | If something was out, notifies the retailer when it's back |
| 6 | **Per-retailer memory (two learning loops)** | Brand memory + vocabulary memory — asks which tea once, then remembers; learns retailer-specific words only after confirmation |
| 7 | **Owner demand analytics** | By voice: "tea 2 box, sugar 25kg, 9 retailers kettanga" — surfaces invisible demand |

---

## Run it (for someone cloning cold)

**Prerequisites** (pick one):
- Docker with Compose v2 (Docker Desktop is fine). Nothing else to install.
- or Node.js 22 or newer (no npm install needed, the app has zero dependencies).

**Start with Docker:**
```bash
git clone https://github.com/JKSANJAY27/Pickup-Ready.git
cd Pickup-Ready
docker compose up --build
```
Open **http://localhost:3000**. No `.env` and no key are needed to start. Choose **Customer** or **Wholesaler** on the first screen. Each opens its own phone in the centre. Open Phone, then call the saved shop contact or dial the displayed demo number. Open WhatsApp to read packed-order bills and pickup OTPs. Packing desk and Owner are available in the top navigation.

**Start without Docker:**
```bash
cd app && npm start     # http://localhost:3000
```

**What "key not set" means:** the Call tab talks to Google Gemini, which needs a free API key. Without one the app still starts, Packer and Owner work, and the Call tab shows **"key not set"** instead of pretending. Nothing is faked.

**Turn on the live AI call:**
1. Get a free key at https://aistudio.google.com/apikey (Google AI Studio).
2. `cp .env.example .env` and set `GEMINI_API_KEY=` to your key. Never commit `.env` (it is git-ignored).
3. `docker compose up --build` again (or restart node with the variable set: `GEMINI_API_KEY=... node --no-warnings server/index.js`).
4. On the retailer phone, open Phone and call the saved shop contact. Live Tamil voice is the default. Allow the microphone when your browser asks.
   - Open Demo controls below the phone to choose a retailer or Browser Tamil voice (Chrome).
   - Typed conversation demo keeps the same call flow with a typed input and an explicit label.
   - Confirm the read-back in your own words. Stock is reserved after the confirmation tool succeeds.
   - In Packing desk, click Packing done · Send bill. A WhatsApp-style notification appears on the retailer phone.
   - Open WhatsApp and the shop conversation to see the bill, total and pickup OTP. Reopening the inbox or refreshing keeps the bill available.
   - The phone number and WhatsApp inbox are browser simulations. The conversation and stock actions use the actual AI and database.

| Variable | Needed? | Meaning |
|---|---|---|
| `GEMINI_API_KEY` | for the Call tab | Google AI Studio key. Stays on the server, never sent to the browser. |
| `GEMINI_TEXT_MODEL` | optional | Default `gemini-3.5-flash-lite` (verified with a real key). |
| `GEMINI_LIVE_MODEL` | optional | Default `gemini-3.1-flash-live-preview` (verified with a real key). |

Local Node runs also accept `PORT` (default `3000`) and `DB_PATH` (default `./data/pickup.db` from `app`). Docker supplies its own port and persistent database path. The optional `GEMINI_EVAL_INTERVAL_MS` controls real-model evaluation pacing and defaults to `4500`.

Note: the free tier is rate limited (about 15 text requests per minute at the time of testing). A 429 error in the Call tab means wait a few seconds. Model ids come and go; `node app/scripts/spike.js` (with `GEMINI_API_KEY` set) lists what your key can call.

**Tests and evaluation (Node 22):**
```bash
cd app
npm test                                    # all unit and integration tests, mock model
npm run eval                                # deterministic metrics and workflow regressions
    npm run eval:live                           # opt-in real Gemini text evaluation, needs key
```
The evaluation commands and their scope are described in `app/eval/README.md`.

Reset the demo data using Reset demo data inside Demo controls below the phone.

## Repo map
```
docker-compose.yml, .env.example
app/server/   Node server: index.js (HTTP), agent.js + llm.js + tools.js (AI layer), live.js (Gemini Live relay),
              desk.js (all stock/money logic), db.js + seed.js (SQLite), interpreter.js, *.test.js
app/public/   Plain HTML/JS UI (Call, Packer, Owner tabs)
app/eval/     Deterministic evaluation harness
app/scripts/  spike.js (lists models your key can call)
docs/         ARCHITECTURE.md (start here), plus architecture/, evaluation/, demo/, research/, pitch-deck/, build-guide/, voice-data-insights/
```
Some docs under `docs/` (for example `docs/architecture/` and `docs/build-guide/`) are the original plan written before the build. Where they differ from `docs/ARCHITECTURE.md` or this README, the code and these two files win.

---

## The One Rule Everything Is Checked Against

> **The AI proposes; deterministic code decides. The model never touches stock, reservations, or money.**

---

## Validation Target

> At least **80 of 100 live-AI test orders** completed with zero human correction to product, brand, quantity, or pack size.

We also track:
- Missing-item pickup trips (should fall as the system learns each shop)
- Staff phone minutes per order (should fall as repeat orders get faster)

---

## Honest Labelling (Non-Negotiable)

- Browser-simulated call → labelled as *the prototype of the phone experience*
- Any scripted fallback → **"Scripted sample, not live AI"** label stays visible
- Typed transcript path → one honest line on screen; never faked as a live voice pass

---

## Submission Deadline

**Monday, November 30, 23:59 IST** — submit button turns off, no late entries.
Our plan: submit Sunday night.

---

## Sources

| Source | Use |
|--------|-----|
| Redseer "The AOV Trap" (Jan 2026) | Kirana trip times, distributor counts, traditional trade share |
| Redseer Hybrid-Retail Digest | 13–14M kirana stores, 85–90% traditional trade |
| McKinsey State of Grocery Retail in India (2022) | Half-day wholesale run cost |
| The CapTable on ElasticRun (Oct 2023) | Shop-closure days for stock runs |
| IAMAI-Kantar (via hackathon launch release) | 1-in-5 internet users already use voice in India |
| Sarvam Saaras v4 docs (docs.sarvam.ai, Nov 27) | 22-language Indic ASR, keyterm prompting, telephony audio |
| Phocas (2026) | 63% of distributors lose sales to stockouts |
| Udyant, VaaniAI published pricing | Business model benchmarks |

### Wholesaler voice desk and daily WhatsApp updates

Start at the **Customer / Wholesaler** prototype chooser. Choose **Wholesaler**, open **Phone**, then call **Pickup Ready Registration · +91 00000 04243** from Recents or dial `0000004243` in Keypad. The customer prototype uses the separate shop number `+91 00000 04242`. Speak your shop name and contact phone to register, or speak the official product name or a shop alias, correct a named retailer’s word, add stock, or ask for the daily report. Gemini Live talks back in Tamil. It reads every proposed change back and waits for a later spoken confirmation before saving. Private retailer corrections never become global aliases. The wholesaler has separate tools and transcripts and cannot place customer orders through this voice desk.

On the wholesaler phone, open **WhatsApp → Pickup Ready · Daily report**. This separate inbox automatically saves one Tamil end-of-day report at **9 PM Asia/Kolkata** each day. It includes new orders/value, packed bills/value, open packing, name corrections and unmet demand. The app must run for on-time delivery. A persisted schedule cursor catches up missed days after restart without duplicating reports. Messages remain available after refresh/restart. **Read report aloud** opens the voice assistant to read the latest saved report; **Preview today** shows live figures without overwriting the saved evening snapshot. Delivery is simulated entirely in this prototype.

The naming, correction and restock forms remain under **Review records & advanced manual controls**. Existing order lines preserve their original product-name and price snapshots when catalogue names change.

Run `npm run eval:golden` for the retailer/fulfilment scenario and `npm run eval:owner` for the nine-turn actual Tamil wholesaler voice scenario from `app/`. See `app/eval/README.md` for scope and prerequisites.

### Register shop → WhatsApp stock-log photo → available inventory

Choose **Wholesaler**, open Phone and call the registration number. Speak the shop name and contact phone; confirm the read-back. The assistant then guides you to **WhatsApp → Pickup Ready · Shop assistant → Send stock-log photo**. Upload JPG, PNG or WebP photos of handwritten inventory pages (Tamil, English or Tanglish). The configured Gemini model reads each photo into a persisted review. Photos are processed by the AI provider; they are not published or sent through real WhatsApp.

Open **Review & save stock**. Check written item names, catalogue matches, sale-pack sizes, price per pack and available pack counts. New products can be created. Missing or unclear values remain blank and flagged; correct or skip them. A new item's source name can be remembered as an alias using the visible checkbox. Stock is changed only when you save the reviewed rows. Counts set **available sale packs**, excluding already-reserved order packs; they do not add the same stock again on repeat upload.

For a new shop, **Start shop stock from this log** is selected: unlisted sample-catalogue items start at zero, while their names stay available for matching later pages. This cannot initialize over open reserved orders. Later photos can update only their listed rows. If stock changed during review, refresh current stock and check again before saving. A repeated photo or repeated Save does not apply stock twice. Existing bills retain their reserved names and prices.

New shop registration alone does not enable orders against demo stock. After the first confirmed import, **Shop stock**, the wholesaler's voice assistant and customer order calls all read the saved database. Daily reports include imported-photo and stock-entry counts. Uploaded photos, reviews and save receipts persist after restart.

No extra API key is needed beyond `GEMINI_API_KEY`. `GEMINI_TEXT_MODEL` also selects the image reader. The browser resizes photos to a 2048-pixel long edge; each server upload is limited to 6 MB and each photo to 60 extracted rows. Select up to five page photos at a time, then review each. The stock-log image path is a WhatsApp simulation as requested.
