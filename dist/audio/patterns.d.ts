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
/** A chord by name ("Dm", "G7", "F^7", "Bb"), voiced with its root between A3 and G#4. */
export declare function chord(name: string): Chord;
/**
 * Dembow, reggaeton's riddim (~96 BPM): kick on every beat, snare and clap on
 * the 3-3-2 (16ths 3, 6, 11 and 14), hats on the 8ths with an open hat
 * closing every other bar, congas and a shaker, a sub bass on 1, the "and"
 * of 2, 3's "e" and 4's "and". Pad and brass layers off by default.
 */
export declare function dembow(band: Instruments, bus: PatternBus, o: PatternOptions): Pattern;
/**
 * Merengue (~128 BPM): güira on every 16th (a long scrape on the beat,
 * short ones between), the tambora's rim–stick–open pattern, a four-on-the-
 * floor kick and a two-step bass (root on 1 and 3, fifth on 2 and 4).
 */
export declare function merengue(band: Instruments, bus: PatternBus, o: PatternOptions): Pattern;
/**
 * Cumbia (~100 BPM): the guacharaca's long–short–short on every beat (played
 * on the güira), kick on 1 and 3, a rim on 2 and 4, congas (mute, slap,
 * open, low open), a root–fifth bass on 1 and 3 with a pickup, a sunny pad.
 */
export declare function cumbia(band: Instruments, bus: PatternBus, o: PatternOptions): Pattern;
/**
 * Latin house (~124 BPM): four-on-the-floor, claps on 2 and 4, 16th hats with
 * open hats on the offbeats, congas, a shaker, a timbales fill closing every
 * 8th bar, an offbeat synth bass. Brass stabs (a hook) when its layer is on.
 */
export declare function latinHouse(band: Instruments, bus: PatternBus, o: PatternOptions): Pattern;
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
export declare function build(band: Instruments, bus: PatternBus, o: BuildOptions): Pattern;
