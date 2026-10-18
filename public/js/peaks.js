/* Cueup: a real waveform for an uploaded mix, worked out in the browser (no server tools needed).
   WAV is read straight from its samples; other formats are decoded, sampling long MP3s in slices. */

const BARS = 200;

function toBytes(levels) {
  const sorted = [...levels].sort((a, b) => a - b);
  const top = sorted[Math.floor(sorted.length * 0.98)] || 1;
  return levels.map(v => Math.max(0, Math.min(255, Math.round(Math.pow(Math.min(1, v / top), 0.85) * 255))));
}

function resample(values, n) {
  if (values.length === n) return values;
  return Array.from({ length: n }, (_, i) => {
    const x = (i / (n - 1)) * (values.length - 1), lo = Math.floor(x), hi = Math.min(values.length - 1, lo + 1);
    return values[lo] + (values[hi] - values[lo]) * (x - lo);
  });
}

function rms(data, from, to, step) {
  let sum = 0, count = 0;
  for (let i = from; i < to; i += step) { sum += data[i] * data[i]; count++; }
  return count ? Math.sqrt(sum / count) : 0;
}

function fromBuffer(buf, n) {
  const data = buf.getChannelData(0);
  const size = Math.floor(data.length / n);
  const step = Math.max(1, Math.floor(size / 4000));
  return Array.from({ length: n }, (_, i) => rms(data, i * size, (i + 1) * size, step));
}

async function wavPeaks(file, n) {
  const head = new DataView(await file.slice(0, 1 << 16).arrayBuffer());
  const tag = o => String.fromCharCode(head.getUint8(o), head.getUint8(o + 1), head.getUint8(o + 2), head.getUint8(o + 3));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  let o = 12, fmt = null, dataStart = 0, dataSize = 0;
  while (o + 8 <= head.byteLength) {
    const id = tag(o), size = head.getUint32(o + 4, true);
    if (id === 'fmt ') fmt = { format: head.getUint16(o + 8, true), channels: head.getUint16(o + 10, true), bits: head.getUint16(o + 22, true) };
    if (id === 'data') { dataStart = o + 8; dataSize = Math.min(size, file.size - dataStart); break; }
    o += 8 + size + (size & 1);
  }
  if (!fmt || !dataStart || ![1, 3, 0xfffe].includes(fmt.format)) return null;
  const bytes = fmt.bits / 8, frame = bytes * fmt.channels;
  const read = (v, i) => (fmt.format === 3 && fmt.bits === 32 ? v.getFloat32(i, true)
    : fmt.bits === 16 ? v.getInt16(i, true) / 32768
    : fmt.bits === 24 ? ((v.getInt8(i + 2) << 16) | (v.getUint8(i + 1) << 8) | v.getUint8(i)) / 8388608
    : fmt.bits === 32 ? v.getInt32(i, true) / 2147483648
    : (v.getUint8(i) - 128) / 128);
  const per = Math.floor(dataSize / n / frame) * frame;
  const sample = Math.min(per, 64 * 1024 - (64 * 1024) % frame);
  const out = [];
  for (let i = 0; i < n; i++) {
    const start = dataStart + i * per + Math.floor((per - sample) / 2 / frame) * frame;
    const v = new DataView(await file.slice(start, start + sample).arrayBuffer());
    let sum = 0, count = 0;
    for (let p = 0; p + bytes <= v.byteLength; p += frame * 4) { const x = read(v, p); sum += x * x; count++; }
    out.push(count ? Math.sqrt(sum / count) : 0);
  }
  return out;
}

async function sampledPeaks(ctx, file, slices) {
  const piece = 256 * 1024, out = [];
  for (let i = 0; i < slices; i++) {
    const start = Math.floor(((file.size - piece) * i) / (slices - 1));
    try {
      const buf = await ctx.decodeAudioData(await file.slice(start, start + piece).arrayBuffer());
      out.push(rms(buf.getChannelData(0), 0, buf.length, 4));
    } catch { out.push(out.length ? out[out.length - 1] : 0); }
  }
  return out;
}

/** Returns BARS levels from 0 to 255, or null if this file can't be read in the browser. */
export async function computePeaks(file) {
  try {
    const name = file.name.toLowerCase();
    if (name.endsWith('.wav') || /wav/.test(file.type)) {
      const p = await wavPeaks(file, BARS);
      if (p) return toBytes(p);
    }
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Ctx) return null;
    const ctx = new Ctx(1, 44100, 44100);
    if (file.size <= 150 * 1024 * 1024) return toBytes(fromBuffer(await ctx.decodeAudioData(await file.arrayBuffer()), BARS));
    if (name.endsWith('.mp3') || file.type === 'audio/mpeg') return toBytes(resample(await sampledPeaks(ctx, file, 120), BARS));
    return null;
  } catch {
    return null;
  }
}
