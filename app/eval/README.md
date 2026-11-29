# Running evaluations

Use Node.js 22.13 or newer from the `app` directory.

```sh
npm test
npm run eval
```

`npm test` runs all server tests, including the Agent with a mock model and the Gemini Live relay with a fake socket. `npm run eval` runs the original labelled parser and resolution metrics, followed by workflow regression scenarios. Both commands exit with a failure status when a check fails. HTTP scenarios need permission to bind a local port.

The workflow scenarios exercise competing stock reservations, duplicate product lines, invalid quantities, database rollback, confirmation transcript matching, vocabulary isolation, packing additions and totals, packing races, repeated shortage notifications, reset during an AI request, SQLite persistence, no-key startup, the HTTP order flow, microphone-denial cleanup and audio resampling. Each scenario uses a fresh database. These checks run independently of an API key.

The original metrics cover eight extraction examples, twenty resolution examples and ten scripted desk invariants. They are an in-sample regression suite. The workflow suite separately exercises the tools used by both voice paths.

## Real Gemini conversations

```sh
GEMINI_API_KEY=... npm run eval:live
```

To load an existing repository-root `.env` with Node, use `node --env-file=../.env eval/live.js` from `app`. Model selection uses `GEMINI_TEXT_MODEL` as in the application.

This opt-in command sends nine conversations to Gemini using a fresh in-memory database for each case. It checks Tamil sugar ordering, a Tanglish multi-item order, hesitation, refusal, ambiguous oil, hangup, a complete shop conversation, vocabulary consent and repeat ordering. Assertions compare persisted product IDs, quantities, stock and totals with handwritten expectations. Output includes the selected model, pass count, replies, tool traces and elapsed time as JSON. A missing key exits with status 2. Failed assertions and API errors exit with status 1. API requests consume quota and may incur provider charges.

The real-model cases use typed text. Chrome Tamil speech recognition, microphone quality, echo cancellation, natural voice quality and real shop use require separate browser testing. The prototype's 80-of-100 target needs a larger independent live dataset.

## Docker startup gate

From the repository root, with no `.env` file present, run `docker compose up --build --wait`. Verify `/`, `/api/health` and `/api/config`. The config must report `live_ai: false`, and both call-start endpoints must return `503` with `key_not_set`. The HTTP workflow scenario checks this behavior using the real server and an in-memory database. Docker startup must also be verified on the actual container image.

## Full Tamil conversations and audio

The real-model suite includes a complete multi-turn shop conversation, personal vocabulary consent with retailer isolation, and repeat ordering. For the complete conversation, it checks that no reservation exists during brand selection, a declined substitute, quantity reductions, removal of tea, or a price question containing “சரி”. It then checks the exact final order, shortage record and remembered oil brand.

```sh
npm run eval:live
npm run eval:live -- 'full Tamil|vocabulary|repeat order'
```

The runner paces provider requests at 4.5 seconds by default and retries a rate-limited request once after the provider delay. Set `GEMINI_EVAL_INTERVAL_MS` to adjust the evaluation pacing. A provider failure remains a failed case and appears in the saved output. The text suite loads the optional repository-root `.env` automatically.

On macOS with the Tamil Vani voice installed, run the actual audio integration test.

```sh
npm run eval:voice
```

This sends six spoken Tamil turns through the production `LiveSession` relay and its actual Gemini Live WebSocket. It tests greeting, adding oil, asking for brands, selecting sunflower oil, changing sugar quantity, explicit confirmation and goodbye. It asserts that nothing is reserved before agreement and that the final order contains three sugar packs and two oil bottles for ₹418. It saves `conversation.wav` and `results.json` in the ignored `app/data/eval-voice` directory. Pass an output directory after `--` to choose another destination.

The caller audio is synthesized by macOS Vani. The replies and input transcriptions come from Gemini Live. This verifies the audio/model/tool integration. Physical microphone quality, background noise, browser echo cancellation and real retailer accents require additional live-browser testing.

## Phone and inbox regressions

`npm test` includes `server/phone.test.js`. These cases verify per-retailer call history, idempotent hangup, packing-triggered bills, stored prices and pickup codes, restart persistence, older database migration, retailer-scoped restock messages and the HTTP endpoints. The workflow suite also checks hanging up while microphone permission is pending. Browser QA covers dial-pad validation, a typed Tamil call through the real model, call history, packing, bill notification, opening WhatsApp and reopening the saved bill.

Choose additional native audio scenarios by passing the output folder and scenario name:

```sh
npm run eval:voice -- ./data/voice-repeat repeat
npm run eval:voice -- ./data/voice-suggestion suggestion
npm run eval:voice -- ./data/voice-learning learning
```

`repeat` checks a previous order against changed prices and stock. `suggestion` requests an unavailable tea brand, chooses a stocked alternative and checks that substitution consent does not teach a word. `learning` teaches a personal flour nickname with separate memory consent, ends the call without ordering, opens a fresh Live connection and orders using that nickname. Each checks persisted product IDs, quantities, totals and premature reservations. Failures keep their transcript and audio for inspection. These are scripted caller inputs with real model replies, rather than an independent accuracy benchmark.

## Recommended comprehensive demonstration

```sh
npm run eval:golden
```

This is the most useful single end-to-end case. Wholesaler actions use real HTTP endpoints against an isolated database. The retailer speaks synthetic Tamil into the production Gemini Live relay and receives actual model speech. It covers:

1. Wholesaler records an official product name and a global Tamil alias.
2. Wholesaler corrects a retailer's private word from the wrong product to Sugar, with audit history and retailer isolation.
3. Retailer uses that word, asks for oil brands, requests unavailable urad dal and declines a substitute.
4. Retailer chooses a stocked tea alternative, reduces sugar quantity, asks a price while withholding confirmation, then confirms.
5. The exact reserved order is three Sugar 1kg, two Gold Winner Sunflower Oil 1L, one Tata Tea Gold 1kg: ₹958.
6. Wholesaler adds two Salt 1kg packs, marks packing done and checks a ₹1,002 bill with the original pickup code in the right retailer inbox. Reopening preserves it.
7. Wholesaler restocks urad dal. Exactly one notification appears; another restock does not duplicate it.
8. A fresh Live call requests the previous packed order. Sugar has risen from ₹46 to ₹50, so the proposed total must be ₹1,014. The caller withholds confirmation and cancels. The previous bill stays ₹1,002 and no new stock is reserved.

Saved output includes both spoken transcripts/tool traces and a `wholesaler` action log. This scenario does not replace the separate explicit AI vocabulary-consent scenario (`learning`) or microphone testing. Wholesaler actions in this automated evaluation are HTTP/form operations; Tamil dictation on the new UI uses Chrome speech recognition and needs a separate microphone run.

## Wholesaler native Tamil audio

Run `npm run eval:owner` from `app/`, or `npm run eval:voice -- ./data/owner-voice owner` to specify an output folder. This nine-turn conversation uses actual Gemini Live replies and a synthetic Tamil Vani wholesaler. It tests a globally available product alias, explicitly withholding permission, later spoken confirmation, a private retailer word correction, a confirmed stock addition, a persisted day-end WhatsApp report and reading that report aloud with actual database totals. The owner must not create a customer order or write into retailer transcripts. The fixture has two orders worth ₹372, one ₹92 packed bill and one awaiting packing.

The deterministic server suite additionally checks the 9 PM IST boundary, day boundaries, report immutability, restart catch-up, duplicate suppression, private inbox isolation, no-key owner startup and owner/retailer Live-session separation. Physical microphones and browser audio permissions require a human device test.

## Phone registration prototype

The landing page has Customer and Wholesaler buttons. Each opens its own centered phone with Recents, keypad, native Tamil call, end-call state and WhatsApp. Wholesaler registration uses demo number `+91 00000 04243` (`0000004243`); customer orders use `+91 00000 04242`. Wholesaler call history and profile are stored separately.

Run `npm run eval:voice -- ./data/registration registration` for a real Gemini Live Tamil registration call. The synthetic owner supplies a shop name and sample phone, withholds registration, receives a read-back, explicitly confirms and says goodbye. Assertions check the exact saved phone, no customer order and no save before permission. The phone is a prototype registration field, not an OTP-verified mobile number.

## Handwritten stock-log image onboarding

`npm run eval:photo` sends the included, clearly labeled **synthetic handwriting-style fixture** to the actual Gemini image reader. It checks Sugar 1kg (12 packs at ₹46), Urad Dal 1kg (3 at ₹150), a new Ragi Flour 500g item (8 at ₹35), and a Toor Dal row whose count is `?`. The unclear count must remain null. After review, it initializes stock from three clear rows, then runs a real Tamil Gemini customer conversation ordering three Sugar packs and two Ragi Flour packs for ₹208. It checks exact reserved stock, the saved photo receipt and no premature reservation. Use `node --env-file=../.env eval/photo.js ./data/photo-results.json` to save its JSON output.

`npm run eval:owner-photo` uses actual Gemini Live Tamil audio. It checks the assistant guides a registered owner to WhatsApp before inventory is loaded, uploads/extracts/confirms the image through the same production functions, then asks the owner assistant to read the actual available inventory. As with other audio tests, the caller is synthetic macOS Vani speech.

Deterministic tests in `server/stock-log.test.js` cover registration gating, MIME/byte checks, unchanged stock during extraction, pack-size matching, unclear rows, stock conflicts, atomic rollback, duplicate uploads/saves, customer readiness, old bill preservation, restart persistence, reset during extraction and the real HTTP routes. Browser QA uploads the image through the actual file picker, blocks an unclear row, skips it and saves the three clear items. This is a small integration evaluation, not an accuracy benchmark for arbitrary human handwriting.

### Demand analysis

`npm run eval:analysis` tests repeated low positive stock, shortages on separate days, same-day request deduplication, catalogue versus new-product requests, a sparse-data watchlist, purchase arithmetic, historical cut-offs, immutable WhatsApp reports, the owner AI tool, reset and HTTP access. It then prints an isolated synthetic evaluation: 56 sugar sale packs, 24 urad sale packs, a 12-requested-unit ginger-biscuit trial, and a green-tea watchlist.

For real Tamil speech and tool use: `node --env-file=../.env eval/voice.js ./data/analysis-voice analysis`. Synthetic caller audio is an evaluation input; assistant speech is generated live. Assertions include new-product pack-size verification and no unintended inventory changes.
