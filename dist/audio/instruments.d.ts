export class Instruments {
    /** @param s the soundtrack's Synth (its context, shared noise and plumbing) */
    constructor(s: any);
    s: any;
    ctx: any;
    ksCache: Map<any, any>;
    gain(v: any): any;
    pan(p: any, out: any): any;
    filter(type: any, f: any, q: any): any;
    noiseSrc(t: any, dur: any, seed: any): any;
    env(t: any, o: any): any;
    /** Karplus–Strong plucked string: a burst of noise in a damped delay line. Sounds like a nylon guitar / harp. */
    pluck(t: any, midi: any, out: any, { vel, bright, dur, pan, seed }?: {
        vel?: number | undefined;
        bright?: number | undefined;
        dur?: number | undefined;
        pan?: number | undefined;
        seed?: number | undefined;
    }): void;
    /** A soft kick: a pitch-dropped sine with a felt click on top. */
    kick(t: any, out: any, { vel }?: {
        vel?: number | undefined;
    }): void;
    /** Shaker: high-passed noise, a short swell. */
    shaker(t: any, out: any, { vel, seed }?: {
        vel?: number | undefined;
        seed?: number | undefined;
    }): void;
    /**
     * Rhodes-style electric piano: 2-op FM (sine modulating sine at 1:1) whose
     * index decays — the warm bell of a DX "E.Piano" — plus a short high tine.
     * Round and clean: no saws, nothing buzzy.
     */
    rhodes(t: any, midi: any, out: any, { vel, dur, pan }?: {
        vel?: number | undefined;
        dur?: number | undefined;
        pan?: number | undefined;
    }): void;
    /** Acoustic piano: slightly inharmonic partials, brighter when struck harder, and a felt hammer. */
    piano(t: any, midi: any, out: any, { vel, dur, pan }?: {
        vel?: number | undefined;
        dur?: number | undefined;
        pan?: number | undefined;
    }): void;
    /** Upright bass: a low plucked string (Karplus–Strong, dark) with a finger thump. */
    upright(t: any, midi: any, out: any, { vel, dur }?: {
        vel?: number | undefined;
        dur?: number | undefined;
    }): void;
    /** Rim click (the bossa clave): a woody tock. */
    rim(t: any, out: any, { vel, seed }?: {
        vel?: number | undefined;
        seed?: number | undefined;
    }): void;
    /** Brushes on a snare: a soft swept swish. */
    brush(t: any, out: any, { vel, dur, seed }?: {
        vel?: number | undefined;
        dur?: number | undefined;
        seed?: number | undefined;
    }): void;
    /** A sine whose pitch bends from `f0 * bend` down to `f0` (a struck head settling), on its own envelope. */
    _tone(t: any, f0: any, out: any, { bend, bendT, a, h, d, peak, type }?: {
        bend?: number | undefined;
        bendT?: number | undefined;
        a?: number | undefined;
        h?: number | undefined;
        d?: number | undefined;
        peak?: number | undefined;
        type?: string | undefined;
    }): void;
    /** Noise through a band (a high-pass then a low-pass) on its own envelope. */
    _noise(t: any, out: any, { lo, hi, bp, q, a, h, d, peak, seed }?: {
        lo?: number | undefined;
        hi?: number | undefined;
        bp?: number | undefined;
        q?: number | undefined;
        a?: number | undefined;
        h?: number | undefined;
        d?: number | undefined;
        peak?: number | undefined;
        seed?: number | undefined;
    }): void;
    /**
     * The dembow snare: a short, crisp head (two modes near 190 and 330 Hz,
     * bending down as it's struck) under bright wires. `tone` is how much head,
     * `snap` how much wire.
     */
    snare(t: any, out: any, { vel, tone, snap, pan, seed }?: {
        vel?: number | undefined;
        tone?: number | undefined;
        snap?: number | undefined;
        pan?: number | undefined;
        seed?: number | undefined;
    }): void;
    /** A hand clap: three or four quick bursts of band-passed noise (the hands of a few people, not quite together) and a short room tail. */
    clap(t: any, out: any, { vel, pan, seed }?: {
        vel?: number | undefined;
        pan?: number | undefined;
        seed?: number | undefined;
    }): void;
    /**
     * Hi-hat, 808-style: six square waves at inharmonic ratios (a metallic
     * cluster) high-passed into the cymbal's band, with a little noise.
     * `open` rings ~0.35 s, closed ~0.05 s (or set `dur`).
     */
    hat(t: any, out: any, { vel, open, dur, pan, seed }?: {
        vel?: number | undefined;
        open?: boolean | undefined;
        dur?: number | undefined;
        pan?: number | undefined;
        seed?: number | undefined;
    }): void;
    /**
     * Conga. `stroke`: "open" (the head rings at its pitch), "slap" (a sharp,
     * bright crack) or "mute" (a short pressed tone). `drum`: "quinto" (high),
     * "conga" or "tumba" (low).
     * @param {number} t
     * @param {AudioNode} out
     * @param {{ vel?: number, stroke?: "open" | "slap" | "mute", drum?: "quinto" | "conga" | "tumba", pan?: number, seed?: number }} [o]
     */
    conga(t: number, out: AudioNode, { vel, stroke, drum, pan, seed }?: {
        vel?: number;
        stroke?: "open" | "slap" | "mute";
        drum?: "quinto" | "conga" | "tumba";
        pan?: number;
        seed?: number;
    }): void;
    /**
     * Güira: a metal scraper dragged over its ridges. High, band-passed noise
     * chopped by the ridges (a ~300 Hz flutter) and swelled over the stroke;
     * a long stroke (`dur` ~0.12 s) on the beat, short ones (~0.04 s) between.
     */
    guira(t: any, out: any, { vel, dur, pan, seed }?: {
        vel?: number | undefined;
        dur?: number | undefined;
        pan?: number | undefined;
        seed?: number | undefined;
    }): void;
    /**
     * Timbale: a metal-shelled drum, tuned high and ringing. `drum` "high" or
     * "low"; `stroke` "head" (open), "rim" (a rimshot: louder, brighter) or
     * "paila" (a stick on the shell: the cáscara click).
     * @param {number} t
     * @param {AudioNode} out
     * @param {{ vel?: number, drum?: "high" | "low", stroke?: "head" | "rim" | "paila", pan?: number, seed?: number }} [o]
     */
    timbale(t: number, out: AudioNode, { vel, drum, stroke, pan, seed }?: {
        vel?: number;
        drum?: "high" | "low";
        stroke?: "head" | "rim" | "paila";
        pan?: number;
        seed?: number;
    }): void;
    /**
     * A timbales fill across `dur` seconds: `notes` even hits, high then low,
     * building, ending on a rimshot (the downbeat after it is the caller's:
     * a brass stab, a kick).
     */
    timbaleFill(t: any, dur: any, out: any, { vel, notes, pan, seed }?: {
        vel?: number | undefined;
        notes?: number | undefined;
        pan?: number | undefined;
        seed?: number | undefined;
    }): void;
    /**
     * Tambora, the merengue's two-headed drum. `stroke`: "open" (the hand on
     * the low head), "mute" (the hand pressed), "stick" (the stick on the other
     * head) or "rim" (the stick on the wooden ring: the merengue's tak).
     * @param {number} t
     * @param {AudioNode} out
     * @param {{ vel?: number, stroke?: "open" | "mute" | "stick" | "rim", pan?: number, seed?: number }} [o]
     */
    tambora(t: number, out: AudioNode, { vel, stroke, pan, seed }?: {
        vel?: number;
        stroke?: "open" | "mute" | "stick" | "rim";
        pan?: number;
        seed?: number;
    }): void;
    /**
     * A brass section stab: each note voiced by three detuned saws (a section,
     * not one synth) starting together, so the stab hits at its front and the
     * detune only spreads it as it holds, through a filter that
     * blares open on the attack and closes as it holds. `midi` is a note or a
     * chord; `fall` drops the pitch at the end (semitones, a fall-off).
     * @param {number} t
     * @param {number | readonly number[]} midi
     * @param {AudioNode} out
     * @param {{ vel?: number, dur?: number, bright?: number, fall?: number, pan?: number, seed?: number }} [o]
     */
    brass(t: number, midi: number | readonly number[], out: AudioNode, { vel, dur, bright, fall, pan, seed }?: {
        vel?: number;
        dur?: number;
        bright?: number;
        fall?: number;
        pan?: number;
        seed?: number;
    }): void;
    /**
     * A whistle (the class leader's): a bright sine with the pea rattling in it
     * (a fast flutter of pitch and level) and a breath of noise. `f` its pitch
     * in Hz, `trill` how much rattle (0 = a plain tone).
     */
    whistle(t: any, out: any, { vel, dur, f, trill, pan, seed }?: {
        vel?: number | undefined;
        dur?: number | undefined;
        f?: number | undefined;
        trill?: number | undefined;
        pan?: number | undefined;
        seed?: number | undefined;
    }): void;
    /**
     * Sub / synth bass: a sine sub under a saw whose filter snaps open and
     * closes (`bright`), with a 2nd harmonic so it still reads on a phone.
     * `sub` 0…1 is the sub's share; `glide` bends into the note from that many
     * semitones away (an 808 slide).
     */
    synthBass(t: any, midi: any, out: any, { vel, dur, sub, bright, glide, pan }?: {
        vel?: number | undefined;
        dur?: number | undefined;
        sub?: number | undefined;
        bright?: number | undefined;
        glide?: number | undefined;
        pan?: number | undefined;
    }): void;
    /**
     * A pad: each note two detuned saws and a soft triangle an octave down,
     * through a warm low-pass, swelling in over `attack` and fading over
     * `release`. `midi` is a note or a chord (spread across the stereo field).
     * @param {number} t
     * @param {number | readonly number[]} midi
     * @param {AudioNode} out
     * @param {{ vel?: number, dur?: number, attack?: number, release?: number, bright?: number, pan?: number, seed?: number }} [o]
     */
    pad(t: number, midi: number | readonly number[], out: AudioNode, { vel, dur, attack, release, bright, pan, seed }?: {
        vel?: number;
        dur?: number;
        attack?: number;
        release?: number;
        bright?: number;
        pan?: number;
        seed?: number;
    }): void;
}
