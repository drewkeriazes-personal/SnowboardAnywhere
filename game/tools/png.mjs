// A PNG decoder for the pack tiles in Node (FEAT-398): 8-bit greyscale, RGB or RGBA, not interlaced, the only kinds
// the pipeline writes. Returns { width, height, data } with RGBA bytes, grey copied into R, G and B and alpha 255
// where the image has none, as a browser decodes it.
import zlib from 'node:zlib';

const CHANNELS = { 0: 1, 2: 3, 6: 4 };

export function decodePng(buf) {
  const width = buf.readUInt32BE(16), height = buf.readUInt32BE(20), depth = buf[24], type = buf[25], laced = buf[28];
  const ch = CHANNELS[type];
  if (depth !== 8 || !ch || laced) throw new Error(`unsupported PNG (bit depth ${depth}, colour type ${type}, interlace ${laced})`);
  const idat = [];
  for (let p = 8; p < buf.length;) {
    const len = buf.readUInt32BE(p), kind = buf.toString('latin1', p + 4, p + 8);
    if (kind === 'IDAT') idat.push(buf.subarray(p + 8, p + 8 + len));
    if (kind === 'IEND') break;
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = width * ch;
  const px = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, row = y * stride, up = row - stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? px[row + i - ch] : 0, b = y ? px[up + i] : 0, c = i >= ch && y ? px[up + i - ch] : 0;
      let v = raw[src + i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[row + i] = v;
    }
  }
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0, j = 0; i < width * height; i++, j += ch) {
    data[i * 4] = px[j];
    data[i * 4 + 1] = px[j + (ch >= 3 ? 1 : 0)];
    data[i * 4 + 2] = px[j + (ch >= 3 ? 2 : 0)];
    data[i * 4 + 3] = ch === 4 ? px[j + 3] : 255;
  }
  return { width, height, data };
}
