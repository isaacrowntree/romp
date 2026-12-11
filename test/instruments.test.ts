import { describe, expect, it } from "vitest";
import { fakeAudio } from "./fake-audio.js";
import { Instruments, Synth, listen, type Schedule } from "../src/audio/index.js";

/** A fresh kit on a recording context; `played()` is the log since the kit was made. */
function kit() {
  const { Ctx, log } = fakeAudio();
  const ctx = new Ctx();
  const s = new Synth(ctx as unknown as BaseAudioContext);
  const band = new Instruments(s);
  const from = log.length;
  const out = s.gain(1);
  return { band, out, played: () => log.slice(from) };
}
const startsOf = (log: string[]) => log.filter((l) => /\.start\(/.test(l)).map((l) => +l.match(/\.start\(([\d.]+)/)![1]);
const stopsOf = (log: string[]) => log.filter((l) => /\.stop\(/.test(l)).map((l) => +l.match(/\.stop\(([\d.]+)/)![1]);
/** the first frequency each oscillator is set to */
const pitches = (log: string[]) => log.filter((l) => /^osc#\d+\.frequency\.(setValueAtTime\(|=)/.test(l)).map((l) => +l.match(/[(=]([\d.]+)/)![1]);

const VOICES: [string, (b: Instruments, out: AudioNode, t: number) => void][] = [
  ["snare", (b, o, t) => b.snare(t, o)],
  ["clap", (b, o, t) => b.clap(t, o)],
  ["hat", (b, o, t) => b.hat(t, o)],
  ["hat open", (b, o, t) => b.hat(t, o, { open: true })],
  ["conga open", (b, o, t) => b.conga(t, o)],
  ["conga slap", (b, o, t) => b.conga(t, o, { stroke: "slap" })],
  ["conga mute", (b, o, t) => b.conga(t, o, { stroke: "mute" })],
  ["guira", (b, o, t) => b.guira(t, o)],
  ["timbale", (b, o, t) => b.timbale(t, o)],
  ["timbale paila", (b, o, t) => b.timbale(t, o, { stroke: "paila" })],
  ["timbaleFill", (b, o, t) => b.timbaleFill(t, 0.5, o)],
  ["tambora", (b, o, t) => b.tambora(t, o)],
  ["tambora rim", (b, o, t) => b.tambora(t, o, { stroke: "rim" })],
  ["brass", (b, o, t) => b.brass(t, [60, 64, 67], o)],
  ["whistle", (b, o, t) => b.whistle(t, o)],
  ["synthBass", (b, o, t) => b.synthBass(t, 38, o, { glide: -5 })],
  ["pad", (b, o, t) => b.pad(t, [62, 65, 69], o)],
];

describe("romp/audio Instruments: the Latin dance-fitness kit", () => {
  it.each(VOICES)("%s is deterministic, starts at t and stops everything it starts", (_, play) => {
    const a = kit(), b = kit();
    play(a.band, a.out, 1);
    play(b.band, b.out, 1);
    expect(a.played()).toEqual(b.played());
    const starts = startsOf(a.played()), stops = stopsOf(a.played());
    expect(starts.length).toBeGreaterThan(0);
    expect(Math.min(...starts)).toBeGreaterThanOrEqual(1);
    // every oscillator is stopped (noise sources stop by their duration), and nothing rings past a few seconds
    const oscs = a.played().filter((l) => /^new osc#/.test(l)).length;
    expect(stops.length).toBe(oscs);
    expect(Math.max(...stops, 1)).toBeLessThan(6);
  });

  it("a seed varies a voice; the same seed repeats it", () => {
    const one = (seed: number) => {
      const k = kit();
      k.band.snare(1, k.out, { seed });
      return k.played();
    };
    expect(one(1)).toEqual(one(1));
    expect(one(1)).not.toEqual(one(2));
  });

  it("congas: quinto above conga above tumba; the three strokes are different sounds", () => {
    const f0 = (drum: "quinto" | "conga" | "tumba") => {
      const k = kit();
      k.band.conga(1, k.out, { drum, seed: 1 });
      return Math.min(...pitches(k.played()));
    };
    expect(f0("quinto")).toBeGreaterThan(f0("conga"));
    expect(f0("conga")).toBeGreaterThan(f0("tumba"));
    const stroke = (s: "open" | "slap" | "mute") => {
      const k = kit();
      k.band.conga(1, k.out, { stroke: s });
      return k.played().join("\n");
    };
    expect(new Set([stroke("open"), stroke("slap"), stroke("mute")]).size).toBe(3);
  });

  it("the clap's bursts are separate grains of noise (a shared source would leak through every envelope)", () => {
    const k = kit();
    k.band.clap(1, k.out);
    const srcs = k.played().filter((l) => /^src#\d+\.start\(/.test(l)).map((l) => +l.match(/\.start\(([\d.]+)/)![1]);
    expect(srcs.length).toBe(5); // four bursts and the tail
    expect(srcs.every((t, i) => i === 0 || t > srcs[i - 1])).toBe(true);
    expect(srcs[4] - srcs[0]).toBeLessThan(0.05);
  });

  it("an open hat rings longer than a closed one", () => {
    const end = (open: boolean) => {
      const k = kit();
      k.band.hat(1, k.out, { open });
      return Math.max(...stopsOf(k.played()));
    };
    expect(end(true) - 1).toBeGreaterThan((end(false) - 1) * 4);
  });

  it("brass and pad voice every note of a chord: three saws a note for brass, three oscillators for the pad", () => {
    const oscs = (play: (b: Instruments, o: AudioNode) => void) => {
      const k = kit();
      play(k.band, k.out);
      return k.played().filter((l) => /^new osc#/.test(l)).length;
    };
    expect(oscs((b, o) => b.brass(1, 60, o))).toBe(3);
    expect(oscs((b, o) => b.brass(1, [60, 64, 67], o))).toBe(9);
    expect(oscs((b, o) => b.pad(1, [62, 65, 69], o))).toBe(9);
  });

  it("the brass section starts together, so the stab hits at its front", () => {
    const k = kit();
    k.band.brass(1, [60, 64, 67], k.out);
    expect(new Set(startsOf(k.played()))).toEqual(new Set([1]));
  });

  it("the synth bass glides into its note", () => {
    const k = kit();
    k.band.synthBass(1, 45, k.out, { glide: -12 });
    const lines = k.played().join("\n");
    expect(lines).toMatch(/frequency\.setValueAtTime\(55,1\)/); // A1, an octave under A2
    expect(lines).toMatch(/frequency\.exponentialRampToValueAtTime\(110,1\.07\)/);
  });

  it("a timbales fill spreads its notes evenly and builds", () => {
    const score = listen(((s, bus) => {
      const band = new Instruments(s);
      // played inside the fill, so recorded once, as the fill
      band.timbaleFill(2, 0.5, bus.drums, { notes: 4 });
    }) as Schedule);
    expect(score.select({ voice: "timbaleFill" })).toMatchObject([{ t: 2, end: 2.5, shape: "swell", bus: "drums" }]);
    expect(score.select({ voice: "timbale" })).toEqual([]);
    const k = kit();
    k.band.timbaleFill(2, 0.5, k.out, { notes: 4 });
    expect([...new Set(startsOf(k.played()))]).toEqual([2, 2.125, 2.25, 2.375]);
  });

  it("listen() records the new voices with their bus, level, note and length", () => {
    const score = listen(((s, bus) => {
      const band = new Instruments(s);
      band.snare(0.5, bus.drums);
      band.hat(0.5, bus.drums, { open: true });
      band.brass(1, [60, 64, 67], bus.music, { dur: 0.2 });
      band.pad(2, [62, 65, 69], bus.music, { dur: 1, release: 0.5 });
      band.synthBass(1, 38, bus.music);
      band.whistle(3, bus.sfx);
    }) as Schedule);
    expect(score.select({ voice: "snare" })).toMatchObject([{ t: 0.5, bus: "drums", vel: 0.3, shape: "hit" }]);
    expect(score.select({ voice: "hat" })[0].end).toBeCloseTo(0.86, 6);
    expect(score.select({ voice: "brass" })).toMatchObject([{ midi: 60, bus: "music", end: 1.2 }]);
    expect(score.select({ voice: "pad" })[0]).toMatchObject({ midi: 62, end: 3.5 });
    expect(score.select({ voice: "synthBass" })[0]).toMatchObject({ midi: 38, vel: 0.3 });
    expect(score.select({ voice: "whistle" })[0]).toMatchObject({ bus: "sfx", vel: 0.08 });
  });
});
