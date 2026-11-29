# Pickup Ready

**A voice order desk for Tamil wholesale provisions shops.** A retailer phones the wholesaler and speaks Tamil, mixed with English brand names, the way orders are already placed. The desk checks live stock during the call, settles shortages on the spot, reads the order back, and reserves the stock only after the retailer clearly agrees. The retailer travels once, to a bag that is already packed.

> *Speak your order. Travel only when it's reserved.*

The AI is the voice. Deterministic code is the hands. The model talks, listens and decides what the retailer meant, but every price, stock count, reservation and total comes from the database through a fixed set of tools. A confident wrong answer from the model cannot create a wrong order.

## Quick start

Requirements: Docker with Compose v2, or Node.js 22.13+. Nothing else to install: the server has no npm dependencies.

```bash
git clone https://github.com/JKSANJAY27/Pickup-Ready.git
cd Pickup-Ready
docker compose up --build
```

Open **http://localhost:3000**. The app starts with no `.env` and no API key.

Without Docker: `cd app && npm start` serves the same app on port 3000.

### Turn on the live AI call

The voice features use Google Gemini. Without a key the app still starts and everything non-AI works; AI call screens show **"key not set"**.

1. Create a free key at https://aistudio.google.com/apikey.
2. `cp .env.example .env` and set `GEMINI_API_KEY`.
3. `docker compose up --build` (or `GEMINI_API_KEY=... npm start` from `app/`).

The key is read by the server only and is never sent to the browser. Use Chrome and allow the microphone when asked. Headphones avoid echo.

| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | for AI features | Google AI Studio key (text, live voice, stock-photo reading) |
| `GEMINI_TEXT_MODEL` | no | Text and image model. Default `gemini-3.5-flash-lite` |
| `GEMINI_LIVE_MODEL` | no | Live speech-to-speech model. Default `gemini-3.1-flash-live-preview` |
| `PORT` | no | Server port. Default `3000` |
| `DB_PATH` | no | SQLite file. Default `./data/pickup.db`; Docker uses a named volume at `/data` |

Model names change over time. `node app/scripts/spike.js` (with the key set) lists the models your key can call. The free tier allows roughly 15 requests per minute, so a `429` means wait a few seconds.

## What it does

**Retailer side (the phone call)**
- **Voice order desk.** Live Tamil speech-to-speech through Gemini Live, or a browser-speech cascade (Chrome speech recognition, Gemini function calling, spoken reply). Barge-in is supported on the live call.
- **Live stock check.** Items are matched to the catalogue during the call. If something is out, the desk offers one real in-stock alternative. Suggestions come only from actual catalogue rows; it never invents a product.
- **AI-judged confirmation.** There is no magic word. The AI reads the order and exact total back, waits for the retailer's reply, and decides whether it was a clear agreement ("aama", "sari", "ok", "correct, podunga"). Hesitation or a question means it asks again. Only then does it call `confirm_order`.
- **Order proposals and additions.** Orders are proposed, read back and confirmed; extra items can be added to an open order with a fresh confirmation.
- **Per-retailer memory.** The desk learns a retailer's own words for products, and their usual brands, only after the retailer confirms. "Same as last time" replays the previous order from SQLite.
- **`end_call`.** The AI hangs up by itself when the order is done or the retailer says bye.
- **Packing and billing.** Reserved orders go to a packer queue. Marking an order packed generates a bill and pickup code, shown as a WhatsApp-style message.
- **Back-in-stock messages** for items a retailer asked for that were out.

**Wholesaler side**
- **Voice registration.** The owner calls the registration number and speaks the shop name and phone. The AI reads them back and saves only after a separate confirmation.
- **Stock-log photo import.** The owner sends photos of handwritten stock pages (Tamil, English or Tanglish). Gemini proposes rows, the owner reviews and corrects them, and one transaction saves the counts. Until the first confirmed import, retailers cannot order against sample stock.
- **Wholesaler voice assistant.** Correct product names and a retailer's private words, restock, and ask for the daily report, with read-back and confirmation before every write.
- **Demand analysis.** Seven days of orders and unmet requests become purchase advice (low stock, repeated shortages, new-product trials) with the evidence shown. It is advisory and never changes stock.
- **Daily summary.** A Tamil end-of-day report at 21:00 IST in a WhatsApp-style inbox, saved once per day.

The phone, number dialling and WhatsApp inbox are browser simulations of the real channels. The conversations, stock changes and reports use the real AI and database.

## Try it

1. Open http://localhost:3000 and choose **Customer** or **Wholesaler**.
2. **Wholesaler:** Phone, call the registration number (demo `0000004243`), register the shop, then WhatsApp, **Send stock-log photo** (a sample is in `app/eval/fixtures/`), review, save.
3. **Customer:** Phone, call the shop (demo `0000004242`) and order in Tamil. Confirm the read-back in your own words.
4. In **Packing desk**, mark the order packed. The bill and pickup code appear on the retailer's WhatsApp.
5. **Reset demo data** under Demo controls returns to the initial state.

## Architecture

```
 caller speech
     |  Gemini Live (speech-to-speech)  or  Chrome ta-IN STT -> Gemini text -> speechSynthesis
     v
 Agent / LiveSession  (AI conversation layer: Tamil prompt, tool loop, transcripts)
     |  may act only by calling tools
     v
 tools.js  ->  Desk (desk.js)  ->  SQLite (node:sqlite)      deterministic layer
     gates: pending order, confirming words, a new retailer turn since the read-back,
            stock re-checked inside a write transaction
```

- **Reserve is fail-closed.** Stock changes only through `confirm_order`, which needs a pending order, the retailer's confirming words, and a retailer message after the read-back. Stock is rechecked in the same SQLite transaction; if it changed, the draft is dropped and re-proposed.
- **Whether the retailer really agreed is the model's judgment.** Code guarantees the structure around it, and the live evaluations exercise the judgment.
- **Matching** maps Tamil, Tanglish and English shop-talk to catalogue items, asks when ambiguous, and never guesses an unknown word.
- **Insights are plain SQL and arithmetic**, with no AI in the numbers.

Full detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Tech stack

Node.js 22 (HTTP server, built-in `node:sqlite`, built-in `WebSocket`) with no runtime dependencies. Plain HTML, CSS and JavaScript front end (Web Audio and AudioWorklet for the live call). SQLite for all state. Google Gemini for conversation, live voice and photo reading. Docker Compose for packaging.

## Repository layout

```
docker-compose.yml        one-command run
.env.example              optional settings, placeholders only
app/server/               index.js (HTTP), agent.js, llm.js, live.js, tools.js (AI layer),
                          desk.js (stock and money logic), owner-voice.js, stock-log.js,
                          analysis.js, daily-summary.js, db.js, seed.js, catalogue.js, *.test.js
app/public/               browser UI (phones, WhatsApp inbox, packing desk, wholesaler dashboard)
app/eval/                 evaluation harness and opt-in live evaluations
app/scripts/spike.js      lists models a key can call
docs/                     architecture, evaluation, demo, research notes
```

## Tests and evaluation

Run from `app/` (Node 22.13+). None of these need a key unless marked.

```bash
npm test                  # unit and integration tests (mock model, fake Live socket)
npm run eval              # labelled parser/resolution metrics + workflow regression scenarios
npm run eval:analysis     # demand analysis tests and a seven-day fixture
npm run eval:live         # real Gemini text conversations (key, uses quota)
npm run eval:photo        # real stock-photo read, review, save, order (key)
```

The deterministic metrics are hand-labelled, code-computed and in-sample; they cover the decision layer, not free speech. Real-model suites (`eval:live`, `eval:photo`, and the macOS-only `eval:voice`) check actual Gemini behaviour. Scope and limits are in [app/eval/README.md](app/eval/README.md).

With the app running, `app/smoke.sh` checks health, the main screen and the AI endpoint.

## License and data

Sample catalogue and retailers are synthetic. Photos you upload are sent to Gemini for reading and stored in the local SQLite database only.
