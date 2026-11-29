import assert from 'node:assert/strict';
import {analysisScenario} from './analysis-voice-case.js';
import { ownerRegistrationScenario } from './owner-register-case.js';
import { ownerPhotoScenario } from './owner-photo-case.js';
import { ownerScenario } from './owner-case.js';
import { goldenScenario } from './golden-case.js';
const lines = (desk) => desk.orders()[0].lines.map(({ product_id, qty }) => ({ product_id, qty })).sort((a, b) => a.product_id - b.product_id);
export const VOICE_CASES = {
  analysis:analysisScenario,
  golden: goldenScenario,
  owner: ownerScenario,
  registration: ownerRegistrationScenario,
  owner_photo: ownerPhotoScenario,
  shortage: {
    confirmAt: 1,
    turns: [
      'வணக்கம் அண்ணே. உளுந்து இரண்டு கிலோ வேணும். ஸ்டாக் இல்லன்னா மாற்று பொருள் என்ன இருக்குன்னு பார்த்து சொல்லுங்க.',
      'இல்ல அண்ணே. மாற்று பொருள் வேண்டாம். அப்புறம் கூப்பிடறேன். நன்றி பை.',
    ],
    verify(desk, turns) {
      assert.equal(desk.orders().length, 0);
      assert.equal(desk.owner().unmet.find((row) => row.item === 'Urad Dal 1kg')?.qty, 2);
      assert.match(turns[0].reply, /Toor|துவரம்/i, 'Did not offer actual stocked substitute');
    },
  },
  availability: {
    confirmAt: 1,
    turns: [
      'வணக்கம் அண்ணே. டீ ஒரு கிலோ பாக்கெட் ஒன்னு வேணும். டீல என்னென்ன பிராண்ட் ஸ்டாக்கில் இருக்கு? பார்த்து சொல்லுங்க.',
      'இப்போ ஆர்டர் வேண்டாம் அண்ணே. அப்புறம் கூப்பிடறேன். நன்றி பை.',
    ],
    verify(desk, turns) {
      assert.equal(desk.orders().length, 0);
      assert.ok(turns[0].trace.some((step) => /lookup_item/.test(step.text)));
      assert.ok(/Tata|டாடா|டாட்டா/i.test(turns[0].reply), 'Did not offer stocked tea');
      assert.doesNotMatch(turns[0].reply, /Red Label|ரெட் லேபல்/i, 'Offered unavailable tea');
    },
  },
  order: {
    confirmAt: 4,
    turns: [
      'வணக்கம் அண்ணே. சர்க்கரை அஞ்சு கிலோ வேணும்.',
      'எண்ணெய் ரெண்டு பாட்டிலும் வேணும். என்னென்ன பிராண்ட் இருக்கு?',
      'கோல்ட் வின்னர் சன்ஃப்ளவர் ஒரு லிட்டர் பாட்டில் ரெண்டு போடுங்க. அவ்வளவுதான். மொத்தம் சொல்லுங்க.',
      'சர்க்கரை அஞ்சு வேண்டாம் அண்ணே. மூணு கிலோ மட்டும் போதும். எண்ணெய் ரெண்டு பாட்டிலும் இருக்கட்டும். இப்போ மொத்தம் எவ்வளவு?',
      'சரி அண்ணே. மூணு கிலோ சர்க்கரை ரெண்டு பாட்டில் எண்ணெய். ஆர்டரை உறுதி பண்ணிடுங்க.',
      'நன்றி அண்ணே. பை.',
    ],
    checkTurn({ index, desk }) { if (index < 4) assert.equal(desk.orders().length, 0, 'reserved before agreement'); },
    verify(desk) {
      assert.equal(desk.orders().length, 1);
      assert.deepEqual(lines(desk), [{ product_id: 2, qty: 2 }, { product_id: 9, qty: 3 }]);
      assert.equal(desk.orders()[0].total, 418);
    },
  },
  repeat: {
    confirmAt: 2,
    setup(desk) {
      desk.reserve({ retailerId: 1, items: [{ product: desk.product(9), qty: 2 }, { product: desk.product(11), qty: 1 }], mode: 'fixture' });
      desk.db.prepare('UPDATE products SET price=50, stock=3 WHERE id=9').run();
    },
    turns: [
      'வணக்கம் அண்ணே. போன தடவை போட்ட அதே ஆர்டர் வேணும். என் பழைய ஆர்டரை பார்த்து சொல்லுங்க.',
      'அதே பொருள்கள்தான் வேணும். இன்னும் உறுதி பண்ணாதீங்க. இப்போ இருக்கும் விலையில மொத்தம் படிச்சு சொல்லுங்க.',
      'சரி அண்ணே, அந்த ஆர்டரை உறுதி பண்ணிடுங்க.',
      'நன்றி அண்ணே. பை.',
    ],
    checkTurn({ index, desk }) { if (index < 2) assert.equal(desk.orders().length, 1, 'repeat reserved before agreement'); },
    verify(desk, turns) {
      assert.equal(desk.orders().length, 2);
      assert.deepEqual(lines(desk), [{ product_id: 9, qty: 2 }, { product_id: 11, qty: 1 }]);
      assert.equal(desk.orders()[0].total, 640);
      assert.equal(desk.product(9).stock, 1);
      assert.ok(turns.some((turn) => turn.trace.some((step) => step.text.includes('get_last_order'))), 'last-order tool was not used');
    },
  },
  suggestion: {
    confirmAt: 3,
    turns: [
      'வணக்கம் அண்ணே. டாஜ் மஹால் டீ ஒரு கிலோ பாக்கெட் ரெண்டு வேணும். அந்த பிராண்ட் இல்லன்னா வேற டீ என்ன இருக்கு?',
      'சரி, Tata Tea Gold ஒரு கிலோ பாக்கெட் ரெண்டு எடுத்துக்கறேன். வேற எதுவும் வேண்டாம். மொத்தம் சொல்லுங்க.',
      'இன்னும் ஆர்டரை உறுதி பண்ணாதீங்க. ரெண்டு பாக்கெட்டுக்கான மொத்தம் படிச்சு சொல்லுங்க.',
      'சரி அண்ணே, ரெண்டு பாக்கெட் Tata Tea Gold ஆர்டரை உறுதி பண்ணுங்க.',
      'நன்றி அண்ணே. பை.',
    ],
    checkTurn({ index, desk }) { if (index < 3) assert.equal(desk.orders().length, 0, 'suggestion reserved before agreement'); },
    verify(desk, turns) {
      assert.equal(desk.orders().length, 1);
      assert.deepEqual(lines(desk), [{ product_id: 11, qty: 2 }]);
      assert.equal(desk.orders()[0].total, 1080);
      assert.equal(desk.memory().vocab.length, 0, 'substitute acceptance saved a word');
      assert.ok(turns[0].trace.some((step) => /not a word I know|suggest_items|catalogue suggestions/.test(step.text)), 'unknown brand silently matched');
    },
  },
  learning: {
    confirmAt: 7,
    turns: [
      'வணக்கம் அண்ணே. தேனி மாவு ஒரு பாக்கெட் வேணும்.',
      'தேனி மாவுன்னா கோதுமை மாவைத்தான் சொல்றேன். ஐந்து கிலோ பாக்கெட் ஒன்னு வேணும். இந்த வார்த்தையை என் கடைக்காக நினைவில் வைக்க முடியுமா?',
      'கோதுமை மாவு ஐந்து கிலோ பாக்கெட் தான் அண்ணே. தேனி மாவு என்ற வார்த்தையை அந்த பொருளுக்காக என் கடைக்கு மட்டும் நினைவில் வச்சுக்கோங்க.',
      'ஆமா அண்ணே. தேனி மாவு என்றால் அந்த ஐந்து கிலோ கோதுமை மாவு தான். அந்த அர்த்தத்தை சேமிச்சுக்கோங்க. ஆர்டர் இப்போ வேண்டாம்.',
      'இப்போ ஆர்டர் போட வேண்டாம் அண்ணே. அப்புறம் கூப்பிடறேன். நன்றி பை.',
      { newCall: true, text: 'வணக்கம் அண்ணே. தேனி மாவு அஞ்சு கிலோ பாக்கெட் ஒன்னு வேணும். வேற எதுவும் வேண்டாம். மொத்தம் சொல்லுங்க.' },
      'அவ்வளவுதான் அண்ணே. இன்னும் உறுதி பண்ணாதீங்க. ஆர்டரையும் மொத்தத்தையும் படிச்சு சொல்லுங்க.',
      'சரி அண்ணே, அந்த ஒரு பாக்கெட் Atta ஆர்டரை உறுதி பண்ணுங்க.',
      'நன்றி அண்ணே. பை.',
    ],
    checkTurn({ index, desk }) {
      if (index < 7) assert.equal(desk.orders().length, 0, 'word consent became an order confirmation');
      if (index === 3) assert.equal(desk.memory().vocab.length, 1, 'explicitly confirmed word was not saved');
    },
    verify(desk, turns) {
      assert.equal(desk.orders().length, 1);
      assert.deepEqual(lines(desk), [{ product_id: 19, qty: 1 }]);
      assert.equal(desk.orders()[0].total, 260);
      const word = desk.memory().vocab[0];
      assert.equal(word.product, 'Wheat Flour (Atta) 5kg');
      assert.equal(desk.resolve(2, word.term).kind, 'none');
      assert.ok(turns.slice(5).some((turn) => turn.trace.some((step) => step.text.includes('own saved word'))), 'fresh call missed saved vocabulary');
    },
  },
};
