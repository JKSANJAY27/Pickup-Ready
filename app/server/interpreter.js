import { textModel } from './llm.js';
// The interpreter PROPOSES order lines from a transcript. It never touches stock or money.
// Live mode: Gemini (if GEMINI_API_KEY is set). Otherwise a rule-based parser, labelled "Scripted sample, not live AI".
const NUM_WORDS = { 'ஒரு': 1, 'ஒன்று': 1, 'ஒண்ணு': 1, 'ரெண்டு': 2, 'இரண்டு': 2, 'மூணு': 3, 'மூன்று': 3, 'நாலு': 4, 'நான்கு': 4, 'அஞ்சு': 5, 'ஐந்து': 5, 'ஆறு': 6, 'ஏழு': 7, 'எட்டு': 8, 'ஒன்பது': 9, 'பத்து': 10, onnu: 1, oru: 1, rendu: 2, moonu: 3, naalu: 4, anju: 5, aaru: 6, ezhu: 7, ettu: 8, onbadhu: 9, pathu: 10,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const YES = ['aama', 'aam', 'yes', 'ok', 'sari', 'seri', 'confirm', 'ஆமா', 'ஆம்', 'சரி'];
const NO = ['illa', 'venam', 'no', 'vendam', 'இல்ல', 'வேண்டாம்'];

export const norm = (s) => s.toLowerCase().replace(/[௦-௯]/g, (digit) => String(digit.charCodeAt(0) - 0x0be6)).replace(/[^\p{L}\p{M}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
export const isYes = (t) => norm(t).split(' ').some((w) => YES.includes(w));
export const isNo = (t) => norm(t).split(' ').some((w) => NO.includes(w));

export const liveAiAvailable = () => Boolean(process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.startsWith('your_'));

export function scriptedParse(text) {
  const segments = text.toLowerCase().split(/\s*(?:[,;]|\band\b|\bmattrum\b|\baprom\b|\baprm\b|\bplus\b)\s*/).map(norm).filter(Boolean);
  const lines = [];
  for (const seg of segments) {
    const words = seg.split(' ');
    let qty = null;
    const rest = [];
    for (const w of words) {
      if (qty === null && /^-?\d+$/.test(w)) qty = Number(w);
      else if (qty === null && NUM_WORDS[w]) qty = NUM_WORDS[w];
      else rest.push(w);
    }
    const fillers = new Set(['venum', 'vendum', 'venumnga', 'pannunga', 'kudunga', 'please', 'add', 'kilo', 'kg', 'இன்னும்', 'கிலோ', 'கிலோவும்', 'வேணும்', 'வேண்டும்', 'சேர்த்துக்கோங்க', 'சேர்த்துக்கொள்ளுங்கள்', 'சேர்க்கவும்', 'போடுங்க']);
    const term = rest.filter((word) => !fillers.has(word)).join(' ').trim();
    if (term.length > 1) lines.push({ term, qty: qty ?? 1 });
  }
  return lines;
}

async function geminiParse(text, vocabulary) {
  const prompt = `You read a Tamil/English code-mixed wholesale order. Return ONLY JSON: {"lines":[{"term":"<product words as spoken>","qty":<integer>}]}. Return {"lines":[]} if it is not an order. Known catalogue words: ${vocabulary.join(', ')}.\nOrder: ${text}`;
  const model = textModel();
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', signal: AbortSignal.timeout(30000), headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } }),
  });
  if (!res.ok) throw new Error(`gemini ${res.status}`);
  const data = await res.json();
  const parsed = JSON.parse(data.candidates[0].content.parts[0].text);
  return parsed.lines.map((l) => ({ term: norm(String(l.term)), qty: Number(l.qty) }));
}

export async function interpret(text, vocabulary = []) {
  if (liveAiAvailable()) {
    try { return { lines: await geminiParse(text, vocabulary), mode: 'live_ai' }; } catch { /* fall through to scripted */ }
  }
  return { lines: scriptedParse(text), mode: 'scripted' };
}
