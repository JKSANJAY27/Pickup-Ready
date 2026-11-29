import assert from 'node:assert/strict';
export const ownerRegistrationScenario={
 owner:true,confirmAt:4,
 turns:[
  'வணக்கம். நான் புதுசா மொத்த கடை பதிவு பண்ணணும். என் கடை பெயர் முத்து மொத்தக்கடை.',
  'என் போன் நம்பர் ஒன்பதை தொடர்ந்து ஒன்பது பூஜ்ஜியங்கள். மொத்தம் பத்து இலக்கங்கள். இன்னும் பதிவு பண்ணாதீங்க. கடை பேரையும் போன் நம்பரையும் படிச்சு சொல்லுங்க.',
  'கடை பெயர் முத்து மொத்தக்கடை. போன் நம்பர் ஒன்பதை தொடர்ந்து ஒன்பது பூஜ்ஜியங்கள் தான். ஆமா, இந்த விவரங்களை பதிவு பண்ணுங்க.',
  'ஆமா. முத்து மொத்த கடை, ஒன்பதை தொடர்ந்து ஒன்பது பூஜ்ஜியங்கள் என்ற போன் நம்பர். சரியான விவரங்கள் தான். இப்போ பதிவை உறுதி செய்யுங்க.',
  'நன்றி அண்ணே. பை.',
 ],
 checkTurn({index,desk}) {if(index<2) assert.equal(desk.db.prepare('SELECT * FROM owner_profile').get(),undefined,'Shop registered before separate spoken permission');},
 verify(desk,turns){
  const profile=desk.db.prepare('SELECT * FROM owner_profile').get();assert.ok(profile,'Shop was not registered');
  assert.equal(profile.phone,'9000000000');assert.match(profile.shop_name,/முத்து|Muthu/i);
  assert.equal(desk.orders().length,0);assert.ok(turns.some(turn=>turn.trace.some(step=>/commit_change/.test(step.text))));
 },
};
