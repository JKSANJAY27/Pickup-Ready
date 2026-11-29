// Opt-in real Gemini evaluation. Uses an isolated DB per case and prints replies and tool traces.
// This measures typed Tamil/Tanglish conversations. Browser speech recognition and audio need a microphone run.
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { Desk } from '../server/desk.js';
import { Agent } from '../server/agent.js';
import { geminiClient, keySet, textModel } from '../server/llm.js';

if (!keySet()) {
  console.error('Set GEMINI_API_KEY to run real-model evaluations. No real-model evaluation was run.');
  process.exitCode = 2;
} else {
  let lastRequest = 0;
  const pacedClient = { generate: async (request) => {
    const interval = Number(process.env.GEMINI_EVAL_INTERVAL_MS || 4500);
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, lastRequest + interval - Date.now())));
    lastRequest = Date.now();
    try { return await geminiClient.generate(request); }
    catch (error) {
      if (error.status !== 429) throw error;
      const delay = Math.min(60000, Math.max(1000, Number(error.retryAfter) * 1000 || 60000));
      console.error(`Rate limit reached, retrying this request in ${delay / 1000}s.`);
      await new Promise((resolve) => setTimeout(resolve, delay));
      lastRequest = Date.now();
      return geminiClient.generate(request);
    }
  } };
  const finish = 'அவ்வளவுதான் அண்ணே. வேற எதுவும் வேண்டாம். மொத்த ஆர்டரையும் விலையையும் படிச்சு சொல்லுங்க.';
  const cases = [
    { name: 'Tamil sugar order and confirmation', turns: ['அஞ்சு கிலோ சர்க்கரை வேணும்', finish, 'சரி பதிவு பண்ணுங்க'], expected: [{ product_id: 9, qty: 5 }] },
    { name: 'Tanglish multi-item order', turns: ['5 sakkarai, 2 tata tea venum', finish, 'aama correct pannunga'], expected: [{ product_id: 9, qty: 5 }, { product_id: 11, qty: 2 }] },
    { name: 'hesitation keeps draft open', turns: ['5 sakkarai venum', finish, 'சரி, ஆனா சர்க்கரை விலை என்ன? யோசிக்கிறேன், இன்னும் உறுதி பண்ணாதீங்க.'], expected: [], pending: true },
    { name: 'decline reserves nothing', turns: ['5 sakkarai venum', finish, 'illa vendam'], expected: [], pending: false },
    { name: 'ambiguous oil asks a question', turns: ['3 oil venum'], expected: [], ambiguous: true },
    { name: 'hangup discards draft', turns: ['5 sakkarai venum', finish, 'vendam bye'], expected: [], ended: true },
    { name: 'full Tamil shop conversation with shortages and corrections', reserveAt: 4,
      turns: [
        'வணக்கம் அண்ணே! சர்க்கரை அஞ்சு கிலோ, டாடா டீ ரெண்டு ஒரு கிலோ பாக்கெட், எண்ணெய் மூணு பாட்டில் வேணும். எண்ணெய்ல என்னென்ன பிராண்ட் இருக்கு?',
        'கோல்ட் வின்னர் சன்ஃப்ளவர் எண்ணெய் ஒரு லிட்டர் பாட்டில் மூணு போடுங்க. உளுந்து ரெண்டு கிலோவும் வேணும்.',
        'இல்ல அண்ணே, துவரம் பருப்பு வேண்டாம். உளுந்து வந்ததும் சொல்லுங்க. சர்க்கரை அஞ்சுக்கு பதிலா மூணு கிலோ மட்டும் போதும். டீ வேண்டாம் எடுத்துடுங்க. எண்ணெய் ரெண்டு பாட்டில் போதும். அவ்வளவுதான், மொத்தம் சொல்லுங்க.',
        'சரி, ஆனா சர்க்கரை ஒரு கிலோ என்ன விலை? கொஞ்சம் யோசிக்கிறேன், இன்னும் உறுதி பண்ணாதீங்க.',
        'சரி அண்ணே, மூணு கிலோ சர்க்கரை ரெண்டு பாட்டில் கோல்ட் வின்னர் எண்ணெய். ஆர்டரை உறுதி பண்ணிடுங்க.',
        'நன்றி அண்ணே. பை.',
      ], expected: [{ product_id: 2, qty: 2 }, { product_id: 9, qty: 3 }], ended: true,
      check: (desk) => { assert.equal(desk.owner().unmet.find((row) => row.item === 'Urad Dal 1kg')?.qty, 2); assert.equal(desk.memory().brands[0]?.product, 'Gold Winner Sunflower Oil 1L'); } },
    { name: 'Tamil vocabulary consent and retailer isolation',
      turns: ['வெள்ளை ரெண்டு பாக்கெட் வேணும் அண்ணே.', 'வெள்ளைன்னா ஒரு கிலோ சர்க்கரை பாக்கெட்டைத்தான் சொல்றேன். ரெண்டு பாக்கெட் போடுங்க.', 'ஆமா, என் கடைக்காக மட்டும் அந்த வார்த்தையை நினைவில் வச்சுக்கோங்க.', finish, 'சரி அண்ணே, ரெண்டு பாக்கெட் சர்க்கரை ஆர்டரை உறுதி பண்ணுங்க.'],
      expected: [{ product_id: 9, qty: 2 }],
      check: (desk) => { const word = desk.memory().vocab[0]; assert.ok(word, 'word was not saved'); assert.equal(word.product, 'Sugar 1kg'); assert.equal(desk.resolve(2, word.term).kind, 'none'); } },
    { name: 'Tamil repeat order uses current inventory',
      setup: (desk) => desk.reserve({ retailerId: 1, items: [{ product: desk.product(9), qty: 2 }, { product: desk.product(11), qty: 1 }], mode: 'fixture' }),
      turns: ['போன தடவை போட்ட அதே ஆர்டர் வேணும் அண்ணே. பழைய ஆர்டரை பார்த்து சொல்லுங்க.', finish, 'ஆமா அண்ணே, அதையே உறுதி பண்ணுங்க.'],
      expected: [{ product_id: 9, qty: 2 }, { product_id: 11, qty: 1 }] },
  ];
  const results = [];
  const selected = process.argv[2] ? cases.filter((scenario) => new RegExp(process.argv[2], 'i').test(scenario.name)) : cases;
  if (!selected.length) throw new Error('No matching conversation cases');
  for (const scenario of selected) {
    const db = openDb(':memory:'); const desk = new Desk(db); const agent = new Agent(desk, pacedClient);
    scenario.setup?.(desk);
    const initialOrders = desk.orders().length;
    const initialStock = new Map(desk.products().map((product) => [product.id, product.stock]));
    const reserveAt = scenario.reserveAt ?? scenario.turns.length - 1;
    const transcript = []; const started = Date.now();
    try {
      let last;
      for (const [index, text] of scenario.turns.entries()) {
        last = await agent.turn(1, text);
        transcript.push({ retailer: text, reply: last.reply, trace: last.trace });
        if (index < reserveAt) assert.equal(desk.orders().length, initialOrders, 'reserved before confirmation');
        if (index === reserveAt - 1 && !scenario.ambiguous) assert.ok(last.pending, 'expected a draft read-back before confirmation');
      }
      const orders = desk.orders();
      assert.equal(orders.length, initialOrders + (scenario.expected.length ? 1 : 0));
      if (scenario.expected.length) {
        const lines = orders[0].lines.map(({ product_id, qty }) => ({ product_id, qty })).sort((a, b) => a.product_id - b.product_id);
        assert.deepEqual(lines, scenario.expected);
        assert.equal(orders[0].total, orders[0].lines.reduce((sum, line) => sum + line.qty * line.price, 0));
        for (const line of lines) assert.equal(desk.product(line.product_id).stock, initialStock.get(line.product_id) - line.qty);
      }
      if (scenario.ambiguous) {
        assert.equal(last.pending, null);
        assert.ok(last.trace.some((step) => /could be.*products/.test(step.text)), 'expected ambiguous lookup');
      }
      if (scenario.pending !== undefined) assert.equal(Boolean(last.pending), scenario.pending);
      if (scenario.ended) assert.equal(last.ended, true);
      scenario.check?.(desk);
      console.error(`PASS ${scenario.name}`);
      results.push({ name: scenario.name, passed: true, ms: Date.now() - started, transcript });
    } catch (error) {
      console.error(`FAIL ${scenario.name}: ${error.message}`);
      results.push({ name: scenario.name, passed: false, error: error.message, ms: Date.now() - started, transcript });
    } finally { db.close(); }
  }
  console.log(JSON.stringify({ model: textModel(), scope: 'Real Gemini text conversations with deterministic state assertions', passed: results.filter((r) => r.passed).length, total: selected.length, results }, null, 2));
  process.exitCode = results.every((result) => result.passed) ? 0 : 1;
}
