// A payment confirmation as a till receipt on a 58 mm ESC/POS printer (PT-210 and the like).
// The whole receipt is drawn on a canvas 384 dots wide (58 mm paper at 203 dpi) and sent as
// one raster image (GS v 0), so Hebrew, Russian and the logo print the same on any printer,
// with no code pages and no system driver. Sending, in this order:
//   1. WebUSB (Chrome / Edge): the printer on a USB cable; asked for once, then remembered.
//   2. Web Serial: the printer paired over Bluetooth (on a Mac /dev/cu.PT-210_…).
//   3. Otherwise the bytes download as a .bin file; print it with  lp -d <printer> -o raw <file>
// scripts/receipt-test.mjs prints a test receipt from the terminal through CUPS raw.
import type { Lang } from './i18n';

export interface TillReceipt {
  L: Lang;
  biz: { name?: string; address?: string; phone?: string; number?: string };
  title: string; // "Payment confirmation № 12"
  when: string; // date and time
  voided: string; // '' or the word "Voided"
  facts: [string, string][]; // received from, method, paper document…
  lines: [string, string][]; // what, amount
  total: [string, string];
  words: { businessNo: string; signature: string; thanks: string };
}

const DOTS = 384; // printable width of 58 mm paper

/** The receipt drawn black on white, 384 dots wide. */
export async function tillCanvas(d: TillReceipt): Promise<HTMLCanvasElement> {
  const rtl = d.L === 'he';
  const P = 6, W = DOTS;
  const font = (px: number, weight = 500) => `${weight} ${px}px Heebo, Montserrat, Arial, sans-serif`;
  await document.fonts.ready;
  const logo = new Image();
  logo.src = '/images/brand/icon.svg';
  await logo.decode().catch(() => {});

  const tall = Object.assign(document.createElement('canvas'), { width: W, height: 4000 });
  const g = tall.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, 4000);
  g.fillStyle = '#000';
  g.direction = rtl ? 'rtl' : 'ltr';
  g.textBaseline = 'alphabetic';
  const start = rtl ? W - P : P, end = rtl ? P : W - P;
  const put = (text: string, x: number, y: number, f: string, align: CanvasTextAlign = 'start') => {
    g.font = f; g.textAlign = align; g.fillText(text, x, y);
  };
  const wrap = (text: string, maxW: number, f: string) => {
    g.font = f;
    const out: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      if (line && g.measureText(`${line} ${word}`).width > maxW) { out.push(line); line = word; }
      else line = line ? `${line} ${word}` : word;
    }
    return [...out, line];
  };
  const dashed = (y: number) => { for (let x = P; x < W - P; x += 8) g.fillRect(x, y, 4, 2); };

  let y = 4;
  // Logo (made black) and the studio's name, centred.
  if (logo.naturalWidth) {
    const s = 72;
    g.drawImage(logo, (W - s) / 2, y, s, s);
    const img = g.getImageData(0, y, W, s);
    for (let i = 0; i < img.data.length; i += 4) {
      const dark = img.data[i + 3] > 40 && img.data[i] + img.data[i + 1] + img.data[i + 2] < 600;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = dark ? 0 : 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, y);
    y += s + 8;
  }
  put(d.biz.name || 'ETUDE', W / 2, y + 26, font(28, 800), 'center'); y += 36;
  for (const text of [d.biz.address, d.biz.phone, d.biz.number && `${d.words.businessNo} ${d.biz.number}`]) {
    if (!text) continue;
    put(text, W / 2, y + 18, font(18), 'center'); y += 24;
  }
  y += 6; dashed(y); y += 12;

  for (const part of wrap(d.title, W - 2 * P, font(24, 800))) { put(part, W / 2, y + 22, font(24, 800), 'center'); y += 30; }
  put(`\u2066${d.when}\u2069`, W / 2, y + 18, font(18), 'center'); y += 28; // date and time stay left to right in Hebrew too
  if (d.voided) { put(`*** ${d.voided} ***`, W / 2, y + 22, font(24, 800), 'center'); y += 32; }
  y += 4;
  for (const [k, v] of d.facts) {
    put(k, start, y + 18, font(17));
    y += 22;
    for (const part of wrap(v, W - 2 * P, font(20, 700))) { put(part, start, y + 20, font(20, 700)); y += 25; }
    y += 4;
  }
  dashed(y); y += 12;

  // Items: what (wrapped), amount at the end of the last line.
  for (const [what, amount] of d.lines) {
    g.font = font(20, 700);
    const amountW = g.measureText(amount).width + 12;
    const parts = wrap(what, W - 2 * P - amountW, font(20));
    parts.forEach((part, i) => {
      put(part, start, y + 20, font(20));
      if (i === parts.length - 1) put(amount, end, y + 20, font(20, 700), 'end');
      y += 25;
    });
    y += 6;
  }
  dashed(y); y += 14;
  put(d.total[0], start, y + 28, font(30, 800));
  put(d.total[1], end, y + 28, font(30, 800), 'end');
  y += 44; dashed(y); y += 34;

  // Signature line and thanks.
  put(d.words.signature, start, y + 18, font(18)); y += 44;
  g.fillRect(P, y, W - 2 * P, 2); y += 26;
  put(d.words.thanks, W / 2, y + 20, font(20, 700), 'center'); y += 34;

  const out = Object.assign(document.createElement('canvas'), { width: W, height: Math.ceil(y / 8) * 8 + 8 });
  const o = out.getContext('2d')!;
  o.fillStyle = '#fff'; o.fillRect(0, 0, W, out.height);
  o.drawImage(tall, 0, 0);
  return out;
}

/** ESC/POS bytes: initialise, the canvas as raster bands (GS v 0), feed, cut. */
export function escposFromCanvas(c: HTMLCanvasElement): Uint8Array {
  const W = c.width, H = c.height, bw = W / 8;
  const px = c.getContext('2d')!.getImageData(0, 0, W, H).data;
  const out: number[] = [0x1b, 0x40]; // ESC @ - initialise
  out.push(0x1b, 0x61, 0x00); // ESC a 0 - left
  const BAND = 96; // rows per command: small enough for cheap printers' buffers
  for (let top = 0; top < H; top += BAND) {
    const rows = Math.min(BAND, H - top);
    out.push(0x1d, 0x76, 0x30, 0x00, bw & 0xff, bw >> 8, rows & 0xff, rows >> 8); // GS v 0 m xL xH yL yH
    for (let yy = top; yy < top + rows; yy++)
      for (let xb = 0; xb < bw; xb++) {
        let byte = 0;
        for (let bit = 0; bit < 8; bit++) {
          const i = (yy * W + xb * 8 + bit) * 4;
          const lum = 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
          if (lum < 150) byte |= 0x80 >> bit;
        }
        out.push(byte);
      }
  }
  out.push(0x1b, 0x64, 0x04); // ESC d 4 - feed four lines
  out.push(0x1d, 0x56, 0x42, 0x00); // GS V 66 0 - cut (ignored by printers without a cutter)
  return new Uint8Array(out);
}

// ── Sending ────────────────────────────────────────────────────────────────────
const KEY = 'etude-till';
const remember = (how: string) => { try { localStorage.setItem(KEY, how); } catch { /* not kept */ } };
const chunks = (b: Uint8Array, n: number) => Array.from({ length: Math.ceil(b.length / n) }, (_, i) => b.subarray(i * n, (i + 1) * n));

async function viaUsb(bytes: Uint8Array, ask: boolean) {
  const usb = (navigator as any).usb;
  if (!usb) return false;
  let dev = (await usb.getDevices())[0]; // only printers were ever offered (classCode 7)
  if (!dev && ask) dev = await usb.requestDevice({ filters: [{ classCode: 7 }] }).catch(() => null); // 7 = printer class
  if (!dev) return false;
  await dev.open();
  if (!dev.configuration) await dev.selectConfiguration(1);
  const iface = dev.configuration.interfaces.find((i: any) => i.alternate.interfaceClass === 7) ?? dev.configuration.interfaces[0];
  await dev.claimInterface(iface.interfaceNumber);
  const ep = iface.alternate.endpoints.find((e: any) => e.direction === 'out');
  try {
    for (const part of chunks(bytes, 4096)) await dev.transferOut(ep.endpointNumber, part);
  } finally {
    await dev.releaseInterface(iface.interfaceNumber).catch(() => {});
    await dev.close().catch(() => {});
  }
  remember('usb');
  return true;
}

async function viaSerial(bytes: Uint8Array, ask: boolean) {
  const serial = (navigator as any).serial;
  if (!serial) return false;
  let port = (await serial.getPorts())[0];
  if (!port && ask) port = await serial.requestPort().catch(() => null);
  if (!port) return false;
  await port.open({ baudRate: 9600 });
  const w = port.writable.getWriter();
  try {
    for (const part of chunks(bytes, 512)) { await w.write(part); await new Promise((r) => setTimeout(r, 30)); } // Bluetooth: small pieces
  } finally {
    w.releaseLock();
    await port.close().catch(() => {});
  }
  remember('serial');
  return true;
}

function download(bytes: Uint8Array, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/octet-stream' }));
  a.download = name;
  a.click();
}

/**
 * Print the bytes. how: 'usb' | 'serial' | 'file'; without it, the way that worked last
 * time, else USB. Returns what was done, for the screen to say.
 */
export async function sendToTill(bytes: Uint8Array, name: string, how?: 'usb' | 'serial' | 'file'): Promise<'usb' | 'serial' | 'file'> {
  let last = '';
  try { last = localStorage.getItem(KEY) ?? ''; } catch { /* nothing kept */ }
  const way = how ?? (last === 'serial' ? 'serial' : last === 'file' ? 'file' : 'usb');
  try {
    if (way === 'usb' && (await viaUsb(bytes, true))) return 'usb';
    if (way === 'serial' && (await viaSerial(bytes, true))) return 'serial';
  } catch (e) {
    console.warn('till printer:', e); // the computer would not give the printer to the browser: the file still works
  }
  download(bytes, name);
  remember('file');
  return 'file';
}
