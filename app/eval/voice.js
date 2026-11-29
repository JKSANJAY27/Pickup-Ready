// Real Gemini Live integration with a synthetic Tamil caller. Requires macOS Vani.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { Desk } from '../server/desk.js';
import { OwnerVoiceAgent } from '../server/owner-voice.js';
import { ownerMessages } from '../server/daily-summary.js';
import { Agent } from '../server/agent.js';
import { LiveSession, liveModel } from '../server/live.js';
import { keySet } from '../server/llm.js';
import { VOICE_CASES } from './voice-cases.js';
if (!keySet()) throw new Error('GEMINI_API_KEY is required');
if (process.platform !== 'darwin') throw new Error('Requires macOS say and the Tamil Vani voice');
const output = resolve(process.argv[2] || './data/eval-voice');
mkdirSync(output, { recursive: true });
const scratch = mkdtempSync(join(tmpdir(), 'pickup-tamil-'));
const db = openDb(':memory:'), desk = new Desk(db);
const scenarioName = process.argv[3] || 'order';
const scenario = VOICE_CASES[scenarioName];
if (!scenario) throw new Error(`Unknown voice scenario: ${scenarioName}`);
const agent = scenario.owner ? new OwnerVoiceAgent(desk) : new Agent(desk, {});
const recording = [], turns = []; let events = [], live, error;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function wavPcm(buffer) {
  for (let offset = 12; offset + 8 <= buffer.length;) {
    const length = buffer.readUInt32LE(offset + 4);
    if (buffer.toString('ascii', offset, offset + 4) === 'data') return buffer.subarray(offset + 8, offset + 8 + length);
    offset += 8 + length + (length % 2);
  }
  throw new Error('Missing WAV data chunk');
}
async function waitFor(type, timeout = 45000) {
  const deadline = Date.now() + timeout;
  while (!events.some((event) => event.type === type)) {
    const failure = events.find((event) => event.type === 'error' || event.type === 'closed');
    if (failure) throw new Error(failure.message || failure.reason || 'Live connection closed');
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${type}`);
    await pause(50);
  }
}
function writeWav(path, pcm) {
  const header = Buffer.alloc(44);
  header.write('RIFF'); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(24000, 24); header.writeUInt32LE(48000, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(pcm.length, 40);
  writeFileSync(path, Buffer.concat([header, pcm]));
}
try {
  await scenario.setup?.(desk);
  live = new LiveSession({ agent, retailerId: 1, key: process.env.GEMINI_API_KEY, emit: (event) => {
    events.push(event);
    if (event.type === 'audio') recording.push(Buffer.from(event.data, 'base64'));
  } });
  await waitFor('ready', 20000);
  for (const [index, step] of scenario.turns.entries()) {
    const phrase = typeof step === 'string' ? step : step.text;
    // A completed first call may hang up as soon as the caller declines ordering.
    if (live.s.ended && !step.newCall && scenario.turns.slice(index).some((next) => next.newCall)) continue;
    if (step.newCall) {
      live.close();
      await waitFor('closed', 5000);
      events = [];
      live = new LiveSession({ agent, retailerId: 1, key: process.env.GEMINI_API_KEY, emit: (event) => {
        events.push(event);
        if (event.type === 'audio') recording.push(Buffer.from(event.data, 'base64'));
      } });
      await waitFor('ready', 20000);
    }
    const aiff = join(scratch, `${index}.aiff`), wav = join(scratch, `${index}.wav`);
    execFileSync('say', ['-v', 'Vani', '-r', '175', '-o', aiff, phrase]);
    execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1', aiff, wav]);
    const pcm = wavPcm(readFileSync(wav));
    assert.ok(pcm.length > 10000, 'caller speech generation failed');
    const caller24k = Buffer.alloc(Math.floor(pcm.length / 2 * 1.5) * 2);
    for (let sample = 0; sample < caller24k.length / 2; sample++) caller24k.writeInt16LE(pcm.readInt16LE(Math.floor(sample / 1.5) * 2), sample * 2);
    recording.push(Buffer.alloc(12000), caller24k, Buffer.alloc(12000)); events = [];
    for (let offset = 0; offset < pcm.length; offset += 3200) { live.audio(pcm.subarray(offset, offset + 3200)); await pause(100); }
    live.send({ realtimeInput: { audioStreamEnd: true } });
    await waitFor('turn_complete');
    const turn = { index, caller: phrase, heard: events.filter((event) => event.type === 'retailer_text').at(-1)?.text, reply: events.filter((event) => event.type === 'desk_text').at(-1)?.text, trace: events.filter((event) => event.type === 'trace').flatMap((event) => event.trace), orders: desk.orders().length };
    turns.push(turn); console.log(JSON.stringify(turn));
    await scenario.checkTurn?.({ index, desk, turn, live });
    if (live.s.ended && index >= scenario.confirmAt && !scenario.turns.slice(index + 1).some((next) => next.newCall)) break;
  }
  await scenario.verify(desk, turns);
  assert.equal(live.s.ended, true);
} catch (failure) { error = failure.message; process.exitCode = 1; }
finally {
  live?.close(); writeWav(join(output, 'conversation.wav'), Buffer.concat(recording));
  writeFileSync(join(output, 'results.json'), JSON.stringify({ scenario: scenarioName, model: liveModel(), caller: 'Synthetic Tamil speech generated by macOS Vani', passed: !error, error, turns, orders: desk.orders(), memory: desk.memory(), wholesaler: scenario.evidence, daily_reports: scenario.owner ? ownerMessages(desk) : undefined, registration: scenario.owner ? desk.db.prepare('SELECT shop_name,phone FROM owner_profile WHERE id=1').get() : undefined }, null, 2));
  await scenario.cleanup?.();
  db.close(); rmSync(scratch, { recursive: true, force: true });
}
if (error) console.error(error);
