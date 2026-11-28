// Test receipt for the 58 mm ESC/POS printer (PT-210), straight from the terminal - no driver:
//   npm run receipt:test                          (CUPS raw: lp -d GEZHI_micro_printer -o raw)
//   npm run receipt:test -- --printer NAME        (another CUPS queue; see: lpstat -p)
//   npm run receipt:test -- --serial /dev/cu.PT-210_B7BF   (the printer paired over Bluetooth)
//   npm run receipt:test -- --file test.bin       (only write the bytes)
// It prints a 32-column text receipt (font A) and then two checks:
//   * code pages: the same Russian and Hebrew words under several ESC t numbers - the line
//     that reads correctly is the printer's code page (the CRM does not need it: it prints
//     the receipt as a picture, so every language works);
//   * a raster block (GS v 0): if it prints, the CRM's receipts will print.
import { writeFileSync, openSync, writeSync, closeSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const W = 32; // characters per line, font A on 58 mm paper
const out = [];
const bytes = (...b) => out.push(...b);
const ascii = (s) => out.push(...Buffer.from(s, 'latin1'));
const line = (s = '') => { ascii(s); bytes(0x0a); };
const ESC = 0x1b, GS = 0x1d;
const pad = (l, r) => l.slice(0, W - r.length - 1).padEnd(W - r.length) + r;

// CP866 (Cyrillic) and CP862 (Hebrew) for the code-page check.
const cp866 = (s) => [...s].map((ch) => {
  const c = ch.codePointAt(0);
  if (c >= 0x410 && c <= 0x42f) return 0x80 + (c - 0x410); // А-Я
  if (c >= 0x430 && c <= 0x43f) return 0xa0 + (c - 0x430); // а-п
  if (c >= 0x440 && c <= 0x44f) return 0xe0 + (c - 0x440); // р-я
  if (c === 0x401) return 0xf0; if (c === 0x451) return 0xf1;
  return c < 0x80 ? c : 0x3f;
});
const cp862 = (s) => [...s].reverse().map((ch) => { // printers print left to right: Hebrew goes reversed
  const c = ch.codePointAt(0);
  if (c >= 0x5d0 && c <= 0x5ea) return 0x80 + (c - 0x5d0);
  return c < 0x80 ? c : 0x3f;
});

bytes(ESC, 0x40); // initialise
bytes(ESC, 0x61, 1); // centre
bytes(GS, 0x21, 0x11); line('ETUDE'); bytes(GS, 0x21, 0x00); // double width and height
line('Dance School');
line('TEST RECEIPT');
bytes(ESC, 0x61, 0);
line('-'.repeat(W));
const now = new Date();
line(pad('Date', now.toISOString().slice(0, 10)));
line(pad('Time', now.toTimeString().slice(0, 5)));
line(pad('Receipt No.', 'TEST-0'));
line('-'.repeat(W));
line(pad('Item', 'Qty   Price'));
line(pad('Trial lesson', '1    1.00'));
line(pad('Monthly (test)', '1    1.00'));
line('-'.repeat(W));
bytes(ESC, 0x45, 1); line(pad('TOTAL', '2.00 ILS')); bytes(ESC, 0x45, 0);
line(pad('Payment', 'Bit'));
line();
line('Signature: ____________________');
line();

// Code pages: whichever line reads "Привет" / "שלום" correctly is the printer's number.
line('Code pages (ESC t n):');
for (const n of [17, 6, 59, 46]) { bytes(ESC, 0x74, n); ascii(`${String(n).padStart(2)} RU: `); out.push(...cp866('Привет, Ёжик')); bytes(0x0a); }
for (const n of [15, 36, 62, 8]) { bytes(ESC, 0x74, n); ascii(`${String(n).padStart(2)} HE: `); out.push(...cp862('שלום')); bytes(0x0a); }
bytes(ESC, 0x74, 0);
line();

// Raster check: a frame with stripes, 384 x 64 dots.
line('Raster (GS v 0):');
const RW = 384, RH = 64, bw = RW / 8;
bytes(GS, 0x76, 0x30, 0x00, bw & 0xff, bw >> 8, RH & 0xff, RH >> 8);
for (let y = 0; y < RH; y++) for (let xb = 0; xb < bw; xb++) {
  const frame = y < 3 || y >= RH - 3 || xb === 0 || xb === bw - 1;
  const stripe = ((xb + Math.floor(y / 8)) % 4) === 0;
  out.push(frame ? 0xff : stripe ? 0xaa : 0x00);
}
line();
bytes(ESC, 0x61, 1); line('If you can read this, it works.'); bytes(ESC, 0x61, 0);
bytes(ESC, 0x64, 4); // feed
bytes(GS, 0x56, 0x42, 0x00); // cut (ignored without a cutter)

const data = Buffer.from(out);
const file = arg('--file');
const serial = arg('--serial');
if (file) {
  writeFileSync(file, data);
  console.log(`Wrote ${data.length} bytes to ${file}`);
} else if (serial) {
  const fd = openSync(serial, 'w');
  writeSync(fd, data);
  closeSync(fd);
  console.log(`Sent ${data.length} bytes to ${serial}`);
} else {
  const printer = arg('--printer') ?? 'GEZHI_micro_printer';
  const tmp = join(tmpdir(), `etude-receipt-test-${process.pid}.bin`);
  writeFileSync(tmp, data);
  execFileSync('lp', ['-d', printer, '-o', 'raw', tmp], { stdio: 'inherit' });
  console.log(`Sent ${data.length} bytes to the printer "${printer}" (CUPS raw).`);
}
