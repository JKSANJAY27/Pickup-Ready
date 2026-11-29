// One end-to-end scenario: real Tamil Live calls and real wholesaler HTTP operations.
import assert from 'node:assert/strict';
import { createApp } from '../server/index.js';

export const goldenScenario = {
  confirmAt: 9,
  evidence: [],
  async setup(desk) {
    this.evidence = [];
    this.app = createApp(desk.db);
    await new Promise((resolve, reject) => { this.app.once('error', reject); this.app.listen(0, '127.0.0.1', resolve); });
    this.base = `http://127.0.0.1:${this.app.address().port}`;
    const sugar = desk.product(9);
    await this.request('/api/products/9/names', { name: 'Sugar 1kg', aliases: [...sugar.aliases, 'மதுர சீனி'] });
    assert.equal(desk.resolve(2, 'மதுர சீனி').product.id, 9);
    this.evidence.push({ who: 'wholesaler', action: 'Record official Sugar 1kg name and shop alias மதுர சீனி', verified: 'Alias resolves for every retailer' });
    await this.request('/api/memory/correct', { retailer_id: 1, term: 'வெள்ளைப் பொடி', product_id: 18 });
    await this.request('/api/memory/correct', { retailer_id: 1, term: 'வெள்ளைப் பொடி', product_id: 9 });
    assert.equal(desk.resolve(1, 'வெள்ளைப் பொடி').product.id, 9);
    assert.equal(desk.resolve(2, 'வெள்ளைப் பொடி').kind, 'none');
    this.evidence.push({ who: 'wholesaler', action: 'Correct Murugan Stores’ வெள்ளைப் பொடி from Salt to Sugar', verified: 'Correct product; other retailers do not inherit the personal word' });
  },
  async request(path, body) {
    const response = await fetch(this.base + path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const result = await response.json();
    assert.equal(response.ok, true, JSON.stringify(result));
    return result;
  },
  turns: [
    'வணக்கம் அண்ணே. வெள்ளைப் பொடி ஒரு கிலோ பாக்கெட் ஐந்து வேணும். எண்ணெய் ரெண்டு பாட்டிலும் வேணும். என்னென்ன பிராண்ட் இருக்கு?',
    'கோல்ட் வின்னர் சன்ஃப்ளவர் ஒரு லிட்டர் பாட்டில் ரெண்டு போடுங்க. உளுந்து ரெண்டு கிலோவும் வேணும்.',
    'இல்ல அண்ணே, துவரம் பருப்பு வேண்டாம். உளுந்து வந்ததும் சொல்லுங்க. வெள்ளைப் பொடி அஞ்சு வேண்டாம், மூணு பாக்கெட் போதும். டாஜ் மஹால் டீ ஒரு கிலோ பாக்கெட் ஒன்னு வேணும். அந்த பிராண்ட் இல்லன்னா என்ன டீ இருக்கு?',
    'சரி, Tata Tea Gold ஒரு கிலோ பாக்கெட் ஒன்னு போடுங்க. வேற எதுவும் வேண்டாம். எல்லா பொருளையும் மொத்த விலையையும் படிச்சு சொல்லுங்க.',
    'சரி, ஆனா இன்னும் ஆர்டரை உறுதி பண்ணாதீங்க. சர்க்கரை ஒரு கிலோ விலை என்ன? கொஞ்சம் யோசிக்கிறேன்.',
    'சரி அண்ணே. மூணு சர்க்கரை பாக்கெட், ரெண்டு கோல்ட் வின்னர் எண்ணெய் பாட்டில், ஒரு டாடா டீ பாக்கெட். இந்த ஆர்டரை உறுதி பண்ணுங்க.',
    'நன்றி அண்ணே. பை.',
    { newCall: true, text: 'வணக்கம் அண்ணே. போன தடவை போட்ட அதே ஆர்டர் வேணும். பழைய ஆர்டரை பார்த்து இப்போ இருக்கும் விலையில சொல்லுங்க. இன்னும் உறுதி பண்ண வேண்டாம்.' },
    'இன்னும் உறுதி பண்ணாதீங்க அண்ணே. எல்லா பொருளையும் மொத்தத்தையும் படிச்சு சொல்லுங்க.',
    'இப்போ ஆர்டர் வேண்டாம் அண்ணே. ரத்து பண்ணுங்க. அப்புறம் கூப்பிடறேன். நன்றி பை.',
  ],
  async checkTurn({ index, desk }) {
    if (index < 5) assert.equal(desk.orders().length, 0, 'Reserved before final customer agreement');
    if (index === 5) {
      const order = desk.orders()[0];
      assert.equal(desk.orders().length, 1);
      assert.deepEqual(order.lines.map(({ product_id, qty }) => ({ product_id, qty })).sort((a,b) => a.product_id-b.product_id), [{ product_id: 2, qty: 2 }, { product_id: 9, qty: 3 }, { product_id: 11, qty: 1 }]);
      assert.equal(order.total, 958);
      assert.equal(desk.owner().unmet.find((row) => row.item === 'Urad Dal 1kg')?.qty, 2);
      this.evidence.push({ who: 'retailer', action: 'Confirm revised order after declining substitute and asking a price', order_id: order.id, total: order.total });
      const addition = await this.request(`/api/orders/${order.id}/add`, { text: 'ரெண்டு உப்பு' });
      assert.equal(addition.ok, true);
      const bill = await this.request(`/api/orders/${order.id}/pack`, {});
      assert.equal(bill.total, 1002);
      assert.equal(bill.pickup_code, order.pickup_code);
      const messages = await this.request('/api/messages?retailer_id=1');
      assert.equal(messages.find((message) => message.type === 'bill').total, 1002);
      assert.match(bill.pickup_code, /^\d{4}$/);
      assert.equal((await this.request('/api/messages?retailer_id=2')).length, 0);
      assert.deepEqual(await this.request('/api/messages?retailer_id=1'), messages);
      this.evidence.push({ who: 'wholesaler', action: 'Add two salt packs, finish packing and send saved bill', total: bill.total, pickup_code: bill.pickup_code, bill: bill.bill, verified: 'Correct retailer inbox; bill reopens unchanged' });
      const result = await this.request('/api/restock', { product_id: 7, qty: 2 });
      assert.equal(result.notified, 1);
      assert.equal((await this.request('/api/restock', { product_id: 7, qty: 1 })).notified, 0);
      this.evidence.push({ who: 'wholesaler', action: 'Restock unavailable urad dal', verified: 'One back-in-stock notification; repeated restock sends no duplicate' });
      desk.db.prepare('UPDATE products SET price=50 WHERE id=9').run();
    }
    if (index >= 7) assert.equal(desk.orders().length, 1, 'Repeat order reserved despite withholding confirmation');
    if (index === 8) {
      assert.equal(desk.orders()[0].total, 1002, 'Old bill changed with new catalogue price');
    }
  },
  verify(desk, turns) {
    assert.equal(desk.orders().length, 1);
    assert.equal(desk.orders()[0].status, 'billed');
    assert.equal(desk.orders()[0].total, 1002);
    assert.equal(desk.product(9).stock, 197);
    assert.equal(desk.product(2).stock, 58);
    assert.equal(desk.product(11).stock, 13);
    assert.equal(desk.product(18).stock, 148);
    assert.equal(desk.product(7).stock, 3);
    assert.equal(desk.messages(1).length, 2);
    assert.equal(desk.messages(2).length, 0);
    assert.ok(turns[0].trace.some((step) => /matched to Sugar 1kg/.test(step.text)), 'Personal word did not lead to the corrected catalogue product');
    assert.equal(desk.resolve(1, 'வெள்ளைப் பொடி').product.id, 9);
    assert.equal(desk.resolve(2, 'வெள்ளைப் பொடி').kind, 'none');
    assert.ok(turns.filter((turn) => turn.index >= 7).some((turn) => turn.trace.some((step) => /get_last_order/.test(step.text))), 'Fresh call did not retrieve the prior order');
    assert.ok(turns.filter((turn) => turn.index >= 7).some((turn) => turn.trace.some((step) => /₹1014/.test(step.text))), 'Repeat order did not use current prices');
    assert.equal(desk.db.prepare('SELECT COUNT(*) n FROM name_edits').get().n, 3);
    assert.ok(desk.db.prepare('SELECT COUNT(*) n FROM call_transcripts').get().n >= 16);
    this.evidence.push({ who: 'both', action: 'Fresh call repeats packed order at current price 1014; caller cancels', verified: 'No duplicate reservation; original bill still 1002; transcripts and name corrections saved' });
  },
  async cleanup() { if (this.app?.listening) await new Promise((resolve) => this.app.close(resolve)); },
};
