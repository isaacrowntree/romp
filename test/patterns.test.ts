import { describe, expect, it } from "vitest";
import { Instruments, listen, dembow, merengue, cumbia, latinHouse, build, chord, crossfadeBed, type Pattern, type PatternOptions, type Schedule, type ScoreEvent } from "../src/audio/index.js";

type Fn = typeof dembow;
/** Play one pattern silently and return what it played and what it returned. */
function hear(fn: Fn, o: PatternOptions) {
  let p: Pattern | undefined;
  const score = listen(((s, bus) => {
    p = fn(new Instruments(s), bus, o);
  }) as Schedule);
  return { score, p: p! };
}
/** 16th-step indices (in the bar) a voice plays on, in bar 0 */
const steps = (evs: ScoreEvent[], step: number, barLen = step * 16) => [...new Set(evs.filter((e) => e.t < barLen - 1e-9).map((e) => Math.round(e.t / step)))].sort((a, b) => a - b);

describe("romp/audio patterns", () => {
  it("chord() voices a chord by name around middle C", () => {
    expect(chord("Dm")).toMatchObject({ root: 2, notes: [62, 65, 69] });
    expect(chord("Bb").notes).toEqual([58, 62, 65]);
    expect(chord("G7").notes).toEqual([67, 71, 74, 77]);
    expect(chord("F^7").notes).toEqual(chord("Fmaj7").notes);
    expect([...chord("Am7").pcs].sort((a, b) => a - b)).toEqual([0, 4, 7, 9]);
    expect(() => chord("H")).toThrow(/unknown chord/);
  });

  it("dembow (96 BPM): kick on every beat, snare and clap on the 3-3-2, hats on the 8ths", () => {
    const { score, p } = hear(dembow, { from: 0, to: 10 });
    expect(p.bpm).toBe(96);
    expect(p.step).toBeCloseTo(60 / 96 / 4, 9);
    expect(steps(score.select({ voice: "kick" }), p.step)).toEqual([0, 4, 8, 12]);
    expect(steps(score.select({ voice: "snare" }), p.step)).toEqual([3, 6, 11, 14]);
    expect(steps(score.select({ voice: "clap" }), p.step)).toEqual([3, 6, 11, 14]);
    expect(steps(score.select({ voice: "hat" }), p.step)).toEqual([0, 2, 4, 6, 8, 10, 12, 14]);
    // drums and percussion on the drums bus, the bass on music
    expect(new Set(score.select({ voice: ["kick", "snare", "hat", "conga", "shaker"] }).map((e) => e.bus))).toEqual(new Set(["drums"]));
    expect(score.select({ voice: "synthBass" }).every((e) => e.bus === "music")).toBe(true);
    expect(score.onsetsBetween(0, p.bar, { voice: "synthBass" }).every((e) => e.midi === 38)).toBe(true); // D2 under Dm
    // pad and brass are off unless asked for
    expect(score.select({ voice: ["pad", "brass"] })).toEqual([]);
    // the bass follows the bar's chord (Dm Bb F C)
    expect(p.bars.slice(0, 4).map((t) => score.onsetsBetween(t, t + 0.01, { voice: "synthBass" })[0].midi)).toEqual([38, 46, 41, 36]);
  });

  it("merengue (128 BPM): güira on every 16th, long on the beat; tambora; a two-step root–fifth bass", () => {
    const { score, p } = hear(merengue, { from: 0, to: 8 });
    expect(p.bpm).toBe(128);
    const guira = score.select({ voice: "guira" });
    expect(steps(guira, p.step)).toEqual([...Array(16).keys()]);
    expect(guira[0].end - guira[0].t).toBeGreaterThan(guira[1].end - guira[1].t);
    expect(score.select({ voice: "tambora" }).length).toBeGreaterThan(0);
    expect(steps(score.select({ voice: "synthBass" }), p.step)).toEqual([0, 4, 8, 12]);
    expect(score.select({ voice: "synthBass" }).slice(0, 4).map((e) => e.midi)).toEqual([36, 43, 36, 43]); // C, G, C, G under C
  });

  it("cumbia (100 BPM): kick on 1 and 3, the guacharaca's long–short–short, root–fifth bass", () => {
    const { score, p } = hear(cumbia, { from: 0, to: 8 });
    expect(p.bpm).toBe(100);
    expect(steps(score.select({ voice: "kick" }), p.step)).toEqual([0, 8]);
    expect(steps(score.select({ voice: "guira" }), p.step)).toEqual([0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15]);
    expect(score.select({ voice: "synthBass" }).slice(0, 3).map((e) => e.midi)).toEqual([36, 43, 43]);
    expect(score.select({ voice: "pad" }).length).toBeGreaterThan(0); // the sunny pad is on by default
  });

  it("latin house (124 BPM): four on the floor, claps on 2 and 4, an offbeat bass, a timbales fill every 8th bar", () => {
    const { score, p } = hear(latinHouse, { from: 0, to: 8 * ((60 / 124) * 4) + 0.01 });
    expect(steps(score.select({ voice: "kick" }), p.step)).toEqual([0, 4, 8, 12]);
    expect(steps(score.select({ voice: "clap" }), p.step)).toEqual([4, 12]);
    expect(steps(score.select({ voice: "synthBass" }), p.step)).toEqual([2, 6, 10, 14]);
    const fills = score.select({ voice: "timbaleFill" });
    expect(fills.length).toBe(1);
    expect(fills[0].t).toBeCloseTo(p.bars[7] + 3 * p.beat, 6);
  });

  it("build: the snare roll doubles toward the drop, the kick drops out for the last bar, a whistle, then the drop", () => {
    const bar = (60 / 124) * 4, to = 8 * bar;
    const { score } = hear(build, { from: 0, to, layers: { brass: true } });
    const snares = (a: number, b: number) => score.onsetsBetween(a * bar, b * bar, { voice: "snare" }).length;
    expect(snares(0, 2)).toBe(8); // quarters
    expect(snares(4, 6)).toBe(16); // 8ths
    expect(snares(6, 7)).toBe(16); // 16ths
    expect(snares(7, 8)).toBe(32); // 32nds
    expect(score.onsetsBetween(7 * bar, to - 1e-6, { voice: "kick" })).toEqual([]);
    expect(score.onsetsBetween(to - bar / 4 - 1e-6, to, { voice: "whistle" }).length).toBe(2);
    expect(score.select({ voice: "riser" })).toMatchObject([{ t: 4 * bar, shape: "swell" }]);
    expect(score.onsetsBetween(to, to + 0.01).map((e) => e.voice).sort()).toEqual(["brass", "clap", "hat", "kick", "synthBass"]);
    // the snare gets louder as it builds
    const sn = score.select({ voice: "snare" });
    expect(sn[sn.length - 1].vel).toBeGreaterThan(sn[0].vel * 2);
  });

  it("layers switch off, `level` scales, `at` skips what's already played, `origin` keeps the grid", () => {
    expect(hear(dembow, { from: 0, to: 5, layers: { drums: false, perc: false } }).score.events.every((e) => e.voice === "synthBass")).toBe(true);
    const loud = hear(dembow, { from: 0, to: 5 }).score.select({ voice: "kick" });
    const soft = hear(dembow, { from: 0, to: 5, level: 0.5 }).score.select({ voice: "kick" });
    expect(soft[0].vel).toBeCloseTo(loud[0].vel / 2, 9);
    const late = hear(dembow, { from: 0, to: 5, at: (t) => (t < 2 ? null : t) }).score.select({ voice: "kick" });
    expect(late[0].t).toBeGreaterThanOrEqual(2);
    expect(late.length).toBe(loud.filter((e) => e.t >= 2).length);
    // a section starting mid-bar on the first section's grid
    const { score, p } = hear(dembow, { from: 1, to: 5, origin: 0 });
    expect(score.select({ voice: "kick" })[0].t).toBeCloseTo(4 * p.step * Math.ceil(1 / (4 * p.step)), 9);
  });

  it("harmony(t) is the chord of the bar at t (for s.harmony)", () => {
    const { p } = hear(cumbia, { from: 0, to: 12, chords: "Am Dm" });
    expect([...p.harmony(0.1)].sort((a, b) => a - b)).toEqual([0, 4, 9]);
    expect([...p.harmony(p.bar + 0.1)].sort((a, b) => a - b)).toEqual([2, 5, 9]);
    expect(p.chordAt(2 * p.bar + 0.1).root).toBe(9);
  });

  it("patterns join as one bed with crossfadeBed, and are deterministic", () => {
    const schedule: Schedule = (s, bus, at) => {
      const band = new Instruments(s);
      crossfadeBed(s, bus.drums, [
        { from: 0, to: 8, write: (out, t0, t1) => dembow(band, { drums: out, music: out }, { from: t0, to: t1, at }) },
        { from: 8, to: 16, write: (out, t0, t1) => merengue(band, { drums: out, music: out }, { from: t0, to: t1, at }) },
      ]);
    };
    const a = listen(schedule), b = listen(schedule);
    expect(a.events).toEqual(b.events);
    // both grooves sound through the join
    expect(a.onsetsBetween(7.5, 8.25, { voice: "snare" }).length).toBeGreaterThan(0);
    expect(a.onsetsBetween(7.75, 8.5, { voice: "guira" }).length).toBeGreaterThan(0);
  });
});
