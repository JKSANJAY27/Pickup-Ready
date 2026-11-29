import { norm } from './interpreter.js';

// Explicit shop vocabulary works for existing databases as well as fresh demo data.
const WORDS = [
  ['ragi flour', ['ராகி மாவு', 'ராகிமாவு', 'கேழ்வரகு மாவு', 'கேழ்வரகுமாவு', 'ragi maavu', 'kelvaragu maavu']],
  ['sakkarai', ['sakkaraai', 'sarkarai', 'sarkkarai', 'sakkara', 'சர்க்கரை', 'சக்கரை']],
  ['seeni', ['சீனி']],
  ['ulundhu', ['ulunthu', 'ulundu', 'ulunthuu', 'உளுந்து', 'உளுத்தம் பருப்பு']],
  ['thuvaram paruppu', ['thuvaram', 'thuvaran paruppu', 'துவரம் பருப்பு', 'துவரம்பருப்பு']],
  ['pasi paruppu', ['paasi paruppu', 'பாசிப்பருப்பு', 'பாசி பருப்பு']],
  ['atta', ['கோதுமை மாவு', 'கோதுமைமாவு', 'ஆட்டா', 'அட்டா']],
  ['uppu', ['உப்பு']],
  ['ponni', ['பொன்னி', 'பொன்னி அரிசி']],
  ['idli arisi', ['இட்லி அரிசி']],
  ['tata tea', ['டாடா டீ', 'டாட்டா டீ', 'டாடா டீ கோல்டு']],
  ['red label', ['ரெட் லேபல்']],
  ['sunflower', ['சன்ஃப்ளவர்', 'சன்ஃப்ளவர் எண்ணெய்']],
  ['gold winner', ['கோல்ட் வின்னர்', 'கோல்டு வின்னர்']],
  ['idhayam', ['இதயம்']],
  ['nallennai', ['நல்லெண்ணெய்']],
  ['thengai ennai', ['தேங்காய் எண்ணெய்']],
  ['oil tin', ['எண்ணெய் டின்']],
];
const CATEGORIES = new Map([
  ['ennai', 'oil'], ['ennay', 'oil'], ['எண்ணெய்', 'oil'],
  ['arisi', 'rice'], ['paruppu', 'dal'], ['பருப்பு', 'dal'], ['அரிசி', 'rice'], ['டீ', 'tea'],
]);

export function shopTerm(term) {
  const text = norm(term);
  if (CATEGORIES.has(text)) return CATEGORIES.get(text);
  return WORDS.find(([, variants]) => variants.some((variant) => norm(variant) === text))?.[0] || text;
}

export function hydrateProduct(product) {
  if (!product) return undefined;
  const aliases = JSON.parse(product.aliases);
  // A known food translation applies to newly imported sale packs too.
  if (/^ragi flour(?:\s|$)/i.test(product.name)) aliases.push('ragi flour');
  const extra = WORDS.filter(([canonical]) => aliases.includes(canonical)).flatMap(([, variants]) => variants);
  return { ...product, aliases: [...new Set([...aliases, ...extra, product.name])] };
}
