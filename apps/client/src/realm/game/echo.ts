/*
 * The one room everybody is heard in. The first moments of it are played back as they are; the long tail comes from four
 * paths of different length that feed one another and lose their brightness on every round. A recording of the whole
 * tail sounds the same and takes six times as long to work out.
 */
/** How long each round is, in seconds: lengths that never fall together. */ const PATHS = [0.0531, 0.0673, 0.0797, 0.0971];
/** Seconds until a sound has died away, where the rounds lose their edge, how loud the beginning is, and the tail against it. */ const DIES = 1.62, DULL = 11000, LOUD = 3.3, TAIL = 0.9;
/** Points a second that sounds are made with, whatever the loudspeakers ask for. */ export const RATE = 48000;
/** How much of the recording of a room is needed for its beginning. */ export const FIRST = 0.066;

/** The beginning of a room, faded so that the tail takes over. */
export function onset(d: Float32Array, sr: number): Float32Array<ArrayBuffer> { const n = Math.min(d.length, Math.floor(FIRST * sr)), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = d[i] * Math.min(1, ((n - i) / n) * 2.5); return o; }

/** Puts a room between two nodes. Silent until it is given its beginning. */
export function echo(c: BaseAudioContext, from: AudioNode, to: AudioNode): (start: Float32Array<ArrayBuffer>) => void {
  const gain = (v = 1) => { const g = c.createGain(); g.gain.value = v; return g; }, inp = gain(), head = c.createConvolver(), first = gain(LOUD), into = gain(TAIL), swap = gain(-2 / PATHS.length), sides = c.createChannelMerger(2), ears = [gain(), gain()];
  inp.channelCount = 1; inp.channelCountMode = 'explicit'; from.connect(inp); inp.connect(head); head.connect(first); first.connect(into); first.connect(to); ears.forEach((e, i) => e.connect(sides, 0, i)); sides.connect(to);
  PATHS.forEach((s, i) => {
    const d = c.createDelay(0.2), q = c.createBiquadFilter(), k = gain(10 ** ((-3 * s) / DIES)); d.delayTime.value = Math.round(s * c.sampleRate) / c.sampleRate; q.type = 'lowpass'; q.frequency.value = DULL; q.Q.value = -3;
    into.connect(d); d.connect(q); q.connect(k); k.connect(d); k.connect(swap); swap.connect(d); k.connect(ears[i % 2]);
  });
  return (start) => { const b = c.createBuffer(1, start.length, c.sampleRate); b.copyToChannel(start, 0); head.buffer = b; };
}
