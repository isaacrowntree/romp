/**
 * Grooves for a Latin dance-fitness class, played on the `Instruments` kit:
 * `dembow` (reggaeton, ~96 BPM), `merengue` (~128), `cumbia` (~100),
 * `latinHouse` (~124) and `build`, a riser into a drop. Each writes plain
 * voice calls on a 16th-note grid between `from` and `to` (film seconds,
 * through `at`), so `listen()` hears every hit and `crossfadeBed` can join
 * them into one bed:
 *
 *   const band = new Instruments(s);
 *   const groove = dembow(band, bus, { from: 4, to: 20, at });
 *   s.harmony = groove.harmony;   // tonal effects in the groove's chords
 *
 * Layers (drums, perc, bass, pad, brass) switch on and off, so a scene can
 * keep the groove and drop the hook. Patterns are written from the
 * instruments' parts (dembow: kick on every beat, snare on the 3-3-2;
 * merengue: güira 16ths, tambora, root–fifth bass; cumbia: guacharaca and
 * a root–fifth bass on 1 and 3), the feel checked against genre-box's presets.
 */
import type { At } from "./mix.js";
import { rng } from "./synth.js";
import type { Instruments } from "./instruments.js";

export type Layer = "drums" | "perc" | "bass" | "pad" | "brass";

/** Where a pattern plays: drums and percussion to `drums`, bass, pads and brass to `music` (the mix's buses fit). */
export interface PatternBus {
  drums: AudioNode;
  music: AudioNode;
}

export interface PatternOptions {
  /** film seconds the pattern plays: hits on the grid in [from, to) */
  from: number;
  to: number;
  /** tempo (each pattern has its own default) */
  bpm?: number;
  /** where bar 1, beat 1 falls (default `from`): keep two sections on one grid */
  origin?: number;
  /** one chord per bar, cycled: "Dm Bb F C" or ["Dm", "Bb", "F", "C"] (major, m, 7, m7, maj7/^7, sus4, dim) */
  chords?: string | readonly string[];
  /** which layers play (each pattern has its defaults) */
  layers?: Partial<Record<Layer, boolean>>;
  /** scales every level (default 1) */
  level?: number;
  seed?: number;
  /** film time → context time, null to skip (the schedule's `at`; default: the identity) */
  at?: At;
}

export interface Chord {
  /** pitch class of the root, 0–11 */
  root: number;
  /** the chord voiced around middle C (MIDI) */
  notes: number[];
  /** its pitch classes */
  pcs: Set<number>;
}

/** What a pattern played, for the rest of the schedule to lock to. */
export interface Pattern {
  bpm: number;
  /** seconds per beat, per 16th and per bar */
  beat: number;
  step: number;
  bar: number;
  /** the film time of every bar line in [from, to) */
  bars: number[];
  chordAt(t: number): Chord;
  /** the pitch classes sounding at t: assign to `s.harmony` */
  harmony(t: number): Set<number>;
}

const QUALITY: Record<string, number[]> = {
  "": [0, 4, 7],
  m: [0, 3, 7],
  "7": [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  "^7": [0, 4, 7, 11],
  M7: [0, 4, 7, 11],
  sus4: [0, 5, 7],
  dim: [0, 3, 6],
};
const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** A chord by name ("Dm", "G7", "F^7", "Bb"), voiced with its root between A3 and G#4. */
export function chord(name: string): Chord {
  const m = /^([A-G])([#b]?)(.*)$/.exec(name.trim());
  const q = m ? QUALITY[m[3]] : undefined;
  if (!m || !q) throw new Error(`romp: unknown chord "${name}"`);
  const root = (LETTER[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12) % 12;
  const base = 57 + ((root - 9 + 12) % 12);
  const notes = q.map((i) => base + i);
  return { root, notes, pcs: new Set(notes.map((n) => n % 12)) };
}

interface Step {
  /** film seconds */
  t: number;
  /** bar index from the origin, and 16th in the bar (0–15) */
  bar: number;
  s: number;
  chord: Chord;
  /** 0 → 1 through [from, to) */
  x: number;
}

interface Kit {
  on: (l: Layer) => boolean;
  /** play at film time t, if `at` lets it through */
  play: (t: number, fn: (c: number) => void) => void;
  /** a level, scaled and humanised (±5%) */
  v: (x: number) => number;
  /** a bass note for the chord: its root (+ interval) between C2 and B2 */
  bass: (c: Chord, interval?: number) => number;
  seed: number;
}

const DEFAULT_LAYERS: Record<Layer, boolean> = { drums: true, perc: true, bass: true, pad: false, brass: false };

function run(o: PatternOptions, def: { bpm: number; chords: string; layers?: Partial<Record<Layer, boolean>> }, each: (st: Step, k: Kit, p: Pattern) => void): Pattern {
  const bpm = o.bpm ?? def.bpm;
  const beat = 60 / bpm, step = beat / 4, bar = beat * 4;
  const origin = o.origin ?? o.from;
  const names = typeof (o.chords ?? def.chords) === "string" ? (o.chords ?? def.chords).toString().split(/\s+/).filter(Boolean) : [...(o.chords as readonly string[])];
  const chords = names.map(chord);
  const chordAt = (t: number) => chords[(((Math.floor((t - origin) / bar + 1e-9)) % chords.length) + chords.length) % chords.length];
  const layers = { ...DEFAULT_LAYERS, ...def.layers, ...o.layers };
  const at: At = o.at ?? ((t) => t);
  const level = o.level ?? 1, seed = o.seed ?? 1, r = rng(seed * 7919 + 1);
  const kit: Kit = {
    on: (l) => !!layers[l],
    play: (t, fn) => {
      const c = at(t);
      if (c != null) fn(c);
    },
    v: (x) => x * level * (0.95 + r() * 0.1),
    bass: (c, interval = 0) => 36 + ((c.root + interval) % 12),
    seed,
  };
  const bars: number[] = [];
  const pattern: Pattern = { bpm, beat, step, bar, bars, chordAt, harmony: (t) => chordAt(t).pcs };
  const first = Math.ceil((o.from - origin) / step - 1e-9);
  for (let i = first; origin + i * step < o.to - 1e-9; i++) {
    const t = origin + i * step;
    const s = ((i % 16) + 16) % 16;
    if (s === 0) bars.push(t);
    each({ t, bar: Math.floor(i / 16), s, chord: chordAt(t), x: (t - o.from) / (o.to - o.from) }, kit, pattern);
  }
  return pattern;
}

/** The pad layer: the bar's chord, held for the bar. */
function padBar(band: Instruments, bus: PatternBus, st: Step, k: Kit, p: Pattern, vel = 0.05, bright = 0.4) {
  if (st.s === 0 && k.on("pad")) k.play(st.t, (c) => band.pad(c, st.chord.notes, bus.music, { vel: k.v(vel), dur: p.bar * 0.92, attack: 0.25, release: 0.5, bright, seed: k.seed + st.bar }));
}

/**
 * Dembow, reggaeton's riddim (~96 BPM): kick on every beat, snare and clap on
 * the 3-3-2 (16ths 3, 6, 11 and 14), hats on the 8ths with an open hat
 * closing every other bar, congas and a shaker, a sub bass on 1, the "and"
 * of 2, 3's "e" and 4's "and". Pad and brass layers off by default.
 */
export function dembow(band: Instruments, bus: PatternBus, o: PatternOptions): Pattern {
  const SNARE = new Set([3, 6, 11, 14]);
  const BASS: Record<number, number> = { 0: 5, 6: 4, 10: 4, 14: 2 };
  return run(o, { bpm: 96, chords: "Dm Bb F C" }, (st, k, p) => {
    const { t, s, bar } = st, sd = k.seed * 997 + bar * 16 + s;
    if (k.on("drums")) {
      if (s % 4 === 0) k.play(t, (c) => band.kick(c, bus.drums, { vel: k.v(0.55) }));
      if (SNARE.has(s)) {
        k.play(t, (c) => band.snare(c, bus.drums, { vel: k.v(s === 6 || s === 14 ? 0.42 : 0.36), seed: sd }));
        k.play(t, (c) => band.clap(c, bus.drums, { vel: k.v(0.24), seed: sd }));
      }
      if (s % 2 === 0) {
        const open = s === 14 && bar % 2 === 1;
        k.play(t, (c) => band.hat(c, bus.drums, { vel: k.v(open ? 0.13 : s % 4 === 2 ? 0.13 : 0.09), open, dur: open ? 0.22 : 0, seed: sd }));
      }
    }
    if (k.on("perc")) {
      k.play(t, (c) => band.shaker(c, bus.drums, { vel: k.v(s % 2 ? 0.035 : 0.055), seed: sd }));
      if (s === 2 || s === 10) k.play(t, (c) => band.conga(c, bus.drums, { vel: k.v(0.24), stroke: "mute", seed: sd, pan: 0.3 }));
      if (s === 7) k.play(t, (c) => band.conga(c, bus.drums, { vel: k.v(0.3), seed: sd, pan: 0.3 }));
      if (s === 15) k.play(t, (c) => band.conga(c, bus.drums, { vel: k.v(0.3), drum: "tumba", seed: sd, pan: 0.2 }));
    }
    if (k.on("bass") && s in BASS) k.play(t, (c) => band.synthBass(c, k.bass(st.chord), bus.music, { vel: k.v(0.26), dur: BASS[s] * p.step }));
    padBar(band, bus, st, k, p);
    if (k.on("brass")) {
      if (bar % 4 === 0 && s === 0) k.play(t, (c) => band.brass(c, st.chord.notes, bus.music, { vel: k.v(0.16), dur: 0.16, seed: sd }));
      if (bar % 4 === 3 && (s === 11 || s === 14)) k.play(t, (c) => band.brass(c, st.chord.notes, bus.music, { vel: k.v(0.13), dur: 0.1, seed: sd }));
    }
  });
}

/**
 * Merengue (~128 BPM): güira on every 16th (a long scrape on the beat,
 * short ones between), the tambora's rim–stick–open pattern, a four-on-the-
 * floor kick and a two-step bass (root on 1 and 3, fifth on 2 and 4).
 */
export function merengue(band: Instruments, bus: PatternBus, o: PatternOptions): Pattern {
  // per half bar (one 2/4 bar): the tambora's tak (rim), ta (stick), and the open "boom" on 2
  const TAMBORA: Record<number, ["rim" | "stick" | "open", number]> = { 0: ["rim", 0.3], 2: ["stick", 0.3], 3: ["stick", 0.26], 4: ["open", 0.4], 6: ["rim", 0.26], 7: ["stick", 0.28] };
  return run(o, { bpm: 128, chords: "C F G7 C" }, (st, k, p) => {
    const { t, s, bar } = st, sd = k.seed * 991 + bar * 16 + s;
    if (k.on("drums")) {
      if (s % 4 === 0) k.play(t, (c) => band.kick(c, bus.drums, { vel: k.v(0.5) }));
      if (s === 4 || s === 12) k.play(t, (c) => band.clap(c, bus.drums, { vel: k.v(0.21), seed: sd }));
      const [dur, vel] = s % 4 === 0 ? [0.11, 0.12] : s % 4 === 2 ? [0.06, 0.095] : [0.035, 0.07];
      k.play(t, (c) => band.guira(c, bus.drums, { vel: k.v(vel), dur, seed: sd, pan: -0.25 }));
    }
    if (k.on("perc")) {
      const tb = TAMBORA[s % 8];
      if (tb) k.play(t, (c) => band.tambora(c, bus.drums, { stroke: tb[0], vel: k.v(tb[1]), seed: sd, pan: 0.15 }));
      if (s === 14 || s === 15) k.play(t, (c) => band.conga(c, bus.drums, { drum: "quinto", vel: k.v(0.22), seed: sd, pan: 0.35 }));
    }
    if (k.on("bass") && s % 4 === 0) k.play(t, (c) => band.synthBass(c, k.bass(st.chord, s % 8 ? 7 : 0), bus.music, { vel: k.v(0.26), dur: p.beat * 0.6, sub: 0.4 }));
    padBar(band, bus, st, k, p, 0.04, 0.5);
    if (k.on("brass") && bar % 2 === 1 && (s === 10 || s === 12)) k.play(t, (c) => band.brass(c, st.chord.notes.map((n) => n + 12), bus.music, { vel: k.v(0.14), dur: 0.09, seed: sd }));
  });
}

/**
 * Cumbia (~100 BPM): the guacharaca's long–short–short on every beat (played
 * on the güira), kick on 1 and 3, a rim on 2 and 4, congas (mute, slap,
 * open, low open), a root–fifth bass on 1 and 3 with a pickup, a sunny pad.
 */
export function cumbia(band: Instruments, bus: PatternBus, o: PatternOptions): Pattern {
  const CONGA: Record<number, ["open" | "slap" | "mute", "conga" | "tumba"]> = { 0: ["mute", "conga"], 4: ["slap", "conga"], 6: ["open", "conga"], 7: ["open", "tumba"] };
  const BASS: Record<number, [number, number]> = { 0: [0, 6], 8: [7, 2], 10: [7, 4] };
  return run(o, { bpm: 100, chords: "C G7 G7 C", layers: { pad: true } }, (st, k, p) => {
    const { t, s, bar } = st, sd = k.seed * 983 + bar * 16 + s;
    if (k.on("drums")) {
      if (s === 0 || s === 8) k.play(t, (c) => band.kick(c, bus.drums, { vel: k.v(0.5) }));
      if (s === 4 || s === 12) k.play(t, (c) => band.rim(c, bus.drums, { vel: k.v(0.14), seed: sd }));
      if (s % 4 !== 1) k.play(t, (c) => band.guira(c, bus.drums, { vel: k.v(s % 4 ? 0.08 : 0.11), dur: s % 4 ? 0.04 : 0.12, seed: sd, pan: -0.25 }));
    }
    const cg = CONGA[s % 8];
    if (k.on("perc") && cg) k.play(t, (c) => band.conga(c, bus.drums, { stroke: cg[0], drum: cg[1], vel: k.v(cg[0] === "slap" ? 0.36 : 0.3), seed: sd, pan: 0.3 }));
    if (k.on("bass") && s in BASS) k.play(t, (c) => band.synthBass(c, k.bass(st.chord, BASS[s][0]), bus.music, { vel: k.v(0.26), dur: BASS[s][1] * p.step, sub: 0.4, bright: 0.25 }));
    padBar(band, bus, st, k, p, 0.05, 0.55);
    if (k.on("brass") && bar % 4 === 3 && (s === 8 || s === 11 || s === 14)) k.play(t, (c) => band.brass(c, st.chord.notes, bus.music, { vel: k.v(0.13), dur: 0.1, seed: sd }));
  });
}

/**
 * Latin house (~124 BPM): four-on-the-floor, claps on 2 and 4, 16th hats with
 * open hats on the offbeats, congas, a shaker, a timbales fill closing every
 * 8th bar, an offbeat synth bass. Brass stabs (a hook) when its layer is on.
 */
export function latinHouse(band: Instruments, bus: PatternBus, o: PatternOptions): Pattern {
  const CONGA: Record<number, ["open" | "slap" | "mute", "quinto" | "conga" | "tumba"]> = { 3: ["open", "conga"], 6: ["slap", "conga"], 10: ["open", "quinto"], 11: ["mute", "quinto"], 14: ["open", "tumba"] };
  return run(o, { bpm: 124, chords: "Am7 Dm7 F^7 E7" }, (st, k, p) => {
    const { t, s, bar } = st, sd = k.seed * 977 + bar * 16 + s;
    if (k.on("drums")) {
      if (s % 4 === 0) k.play(t, (c) => band.kick(c, bus.drums, { vel: k.v(0.55) }));
      if (s === 4 || s === 12) k.play(t, (c) => band.clap(c, bus.drums, { vel: k.v(0.45), seed: sd }));
      if (s % 4 === 2) k.play(t, (c) => band.hat(c, bus.drums, { vel: k.v(0.17), open: true, dur: 0.16, seed: sd }));
      else k.play(t, (c) => band.hat(c, bus.drums, { vel: k.v(s % 2 ? 0.07 : 0.1), seed: sd }));
    }
    if (k.on("perc")) {
      const cg = CONGA[s];
      if (cg) k.play(t, (c) => band.conga(c, bus.drums, { stroke: cg[0], drum: cg[1], vel: k.v(0.36), seed: sd, pan: 0.3 }));
      k.play(t, (c) => band.shaker(c, bus.drums, { vel: k.v(s % 2 ? 0.03 : 0.05), seed: sd }));
      if (bar % 8 === 7 && s === 12) k.play(t, (c) => band.timbaleFill(c, p.beat, bus.drums, { vel: k.v(0.26), notes: 6, seed: sd }));
    }
    if (k.on("bass") && s % 4 === 2) k.play(t, (c) => band.synthBass(c, k.bass(st.chord) + (s === 14 && bar % 2 ? 12 : 0), bus.music, { vel: k.v(0.26), dur: p.step * 1.6, sub: 0.35, bright: 0.5 }));
    padBar(band, bus, st, k, p, 0.04, 0.5);
    if (k.on("brass") && ((bar % 4 === 0 && (s === 0 || s === 3 || s === 6)) || (bar % 4 === 2 && (s === 10 || s === 12)))) {
      k.play(t, (c) => band.brass(c, st.chord.notes.map((n) => n + 12), bus.music, { vel: k.v(0.14), dur: s === 6 || s === 12 ? 0.22 : 0.1, fall: s === 12 ? 3 : 0, seed: sd }));
    }
  });
}

export interface BuildOptions extends PatternOptions {
  /** hit the drop at `to`: kick, clap, a crash of open hat, a brass stab, a sub drop (default true; a groove starting at `to` doubles the kick and clap, on purpose) */
  drop?: boolean;
  /** the class leader's whistle on the beat before the drop (default true) */
  whistle?: boolean;
}

/**
 * A Latin-house build from `from` to the drop at `to` (~124 BPM; 4 or 8 bars
 * is usual): a snare roll doubling from quarters to 8ths to 16ths to 32nds,
 * hats and congas thickening, a riser over the second half, the kick and bass
 * dropping out for the last bar, a whistle, and the drop itself.
 */
export function build(band: Instruments, bus: PatternBus, o: BuildOptions): Pattern {
  const len = o.to - o.from;
  const p = run(o, { bpm: 124, chords: "Am7 Dm7 F^7 E7", layers: { pad: true } }, (st, k, p) => {
    const { t, s, bar, x } = st, sd = k.seed * 971 + bar * 16 + s;
    const lastBar = o.to - t <= p.bar + 1e-6;
    if (k.on("drums")) {
      const every = x < 0.5 ? 4 : x < 0.75 ? 2 : 1;
      if (s % every === 0) k.play(t, (c) => band.snare(c, bus.drums, { vel: k.v(0.14 + 0.3 * x), snap: 0.5 + 0.3 * x, seed: sd }));
      if (x >= 0.875) k.play(t + p.step / 2, (c) => band.snare(c, bus.drums, { vel: k.v(0.17 + 0.28 * x), seed: sd + 5 }));
      if (!lastBar && s % 4 === 0) k.play(t, (c) => band.kick(c, bus.drums, { vel: k.v(0.55) }));
      if (x < 0.75 && (s === 4 || s === 12)) k.play(t, (c) => band.clap(c, bus.drums, { vel: k.v(0.33), seed: sd }));
      k.play(t, (c) => band.hat(c, bus.drums, { vel: k.v(0.045 + 0.07 * x), open: x > 0.5 && s % 4 === 2, dur: x > 0.5 && s % 4 === 2 ? 0.14 : 0, seed: sd }));
    }
    if (k.on("perc") && x >= 0.5 && s % 2 === 0) k.play(t, (c) => band.conga(c, bus.drums, { drum: s % 4 ? "quinto" : "conga", vel: k.v(0.18 + 0.21 * x), seed: sd, pan: 0.3 }));
    if (k.on("bass") && !lastBar && s % 2 === 0) k.play(t, (c) => band.synthBass(c, k.bass(st.chord), bus.music, { vel: k.v(0.204), dur: p.step * 1.5, sub: 0.35, bright: 0.3 + 0.4 * x }));
    padBar(band, bus, st, k, p, 0.035 + 0.03 * x, 0.3 + 0.5 * x);
  });
  const at: At = o.at ?? ((t) => t);
  const play = (t: number, fn: (c: number) => void) => {
    const c = at(t);
    if (c != null) fn(c);
  };
  const level = o.level ?? 1;
  play(o.from + len / 2, (c) => band.s.riser(c, len / 2, bus.music, { vel: 0.14 * level }));
  if (o.whistle ?? true) {
    play(o.to - p.beat, (c) => band.whistle(c, bus.drums, { vel: 0.07 * level, dur: 0.12, seed: 1 }));
    play(o.to - p.beat / 2, (c) => band.whistle(c, bus.drums, { vel: 0.07 * level, dur: 0.18, seed: 2 }));
  }
  if (o.drop ?? true) {
    const ch = p.chordAt(o.to);
    play(o.to, (c) => {
      band.kick(c, bus.drums, { vel: 0.65 * level });
      band.clap(c, bus.drums, { vel: 0.28 * level, seed: 9 });
      band.hat(c, bus.drums, { vel: 0.12 * level, open: true, dur: 0.9, seed: 9 });
      if (o.layers?.brass !== false) band.brass(c, ch.notes.map((n) => n + 12), bus.music, { vel: 0.18 * level, dur: 0.3, seed: 9 });
      if (o.layers?.bass !== false) band.synthBass(c, 36 + ch.root, bus.music, { vel: 0.32 * level, dur: p.beat * 1.5, glide: -12 });
    });
  }
  return p;
}
