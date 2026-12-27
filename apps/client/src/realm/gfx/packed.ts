/** What the bakers under `tools/` write: a header, then streams of differences with their low and high bytes apart, so that they deflate well. */
export class Packed<M> {
  readonly meta: M; private at: number;
  constructor(private readonly raw: Uint8Array) { const n = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true); this.meta = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n))) as M; this.at = 4 + n; }
  static async load<M>(url: string): Promise<Packed<M>> {
    const r = await fetch(url);
    if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`);
    return new Packed<M>(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));
  }
  get16<A extends Int16Array | Uint16Array>(count: number, stride: number, out: A, step = stride): A {
    const { raw, at } = this, all = count * stride, lo = raw.subarray(at, at + all), hi = raw.subarray(at + all, at + 2 * all); this.at += 2 * all;
    for (let c = 0; c < stride; c++) { let p = 0; for (let i = 0; i < count; i++) { const z = lo[c * count + i] | (hi[c * count + i] << 8); p = (p + ((z >>> 1) ^ -(z & 1))) & 0xffff; out[i * step + c] = p; } }
    return out;
  }
  get8(count: number, stride: number) {
    const o = new Uint8Array(count * stride), s = this.raw.subarray(this.at, this.at + count * stride); this.at += count * stride;
    for (let c = 0; c < stride; c++) { let p = 0; for (let i = 0; i < count; i++) o[i * stride + c] = p = (p + s[c * count + i]) & 255; }
    return o;
  }
}
