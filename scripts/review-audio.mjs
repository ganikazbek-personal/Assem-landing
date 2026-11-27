// Voice reviews on the homepage: turns a client's voice message into what the card needs.
//
//   node scripts/review-audio.mjs <voice message> <name>
//
// Writes reviews/<name>.m4a (AAC, mono, 48 kbps: plays on every phone, ~6 KB a second) and
// prints the card's data-dur (seconds) and data-wave (bar heights 0–1, loudness along the
// message), so the card shows the right length and wave before anything is downloaded.
// macOS only: afconvert reads m4a, mp3, wav, aiff, caf. A WhatsApp .opus/.ogg needs
// converting first (or save it from the phone as m4a).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BARS = 36;
const [src, name] = process.argv.slice(2);
if (!src || !name) {
  console.error('usage: node scripts/review-audio.mjs <voice message> <name>');
  process.exit(1);
}

const out = `reviews/${name}.m4a`;
const wav = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'review-')), 'a.wav');
fs.mkdirSync('reviews', { recursive: true });
execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '48000', '-c', '1', src, out]);
execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@8000', '-c', '1', src, wav]);

// 16-bit mono PCM at 8 kHz: find the data chunk, then the loudness (RMS) of each bar's slice
const buf = fs.readFileSync(wav);
let data;
for (let p = 12; p + 8 <= buf.length;) {
  const id = buf.toString('ascii', p, p + 4), size = buf.readUInt32LE(p + 4);
  if (id === 'data') { data = buf.subarray(p + 8, p + 8 + size); break; }
  p += 8 + size + (size & 1);
}
fs.rmSync(path.dirname(wav), { recursive: true, force: true });

const samples = data.length >> 1, per = Math.floor(samples / BARS);
const rms = Array.from({ length: BARS }, (_, b) => {
  let sum = 0;
  for (let i = b * per; i < (b + 1) * per; i++) { const v = data.readInt16LE(i * 2) / 32768; sum += v * v; }
  return Math.sqrt(sum / per);
});
const max = Math.max(...rms) || 1;
const wave = rms.map((r) => Math.max(0.12, r / max).toFixed(2)).join(' ');

console.log(`${out}  ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
console.log(`data-src="/${out}" data-dur="${(samples / 8000).toFixed(1)}" data-wave="${wave}"`);
