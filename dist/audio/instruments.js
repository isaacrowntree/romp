/*
  The band's instruments, modelled in Web Audio (no samples): Karplus–Strong
  pluck, soft kick, shaker, FM Rhodes, additive piano, upright bass, rim click
  and brushes; and a Latin dance-fitness kit: snare, clap, hats, conga, güira,
  timbales, tambora, a brass section, a whistle, a synth bass and a pad
  (patterns.ts plays them as grooves). Deterministic: the same schedule always renders the same take.
  They play on the synth's own context, borrowing its plumbing (synth.js).
*/
import { midiHz, rng } from "./synth.js";
export class Instruments {
    /** @param s the soundtrack's Synth (its context, shared noise and plumbing) */
    constructor(s) {
        this.s = s;
        this.ctx = s.ctx;
        this.ksCache = new Map();
        // listen() records what a schedule plays: it asks to wrap these voices too.
        s.wrapVoices?.(this);
    }
    gain(v) { return this.s.gain(v); }
    pan(p, out) { return this.s.pan(p, out); }
    filter(type, f, q) { return this.s.filter(type, f, q); }
    noiseSrc(t, dur, seed) { return this.s.noiseSrc(t, dur, seed); }
    env(t, o) { return this.s.env(t, o); }
    /** Karplus–Strong plucked string: a burst of noise in a damped delay line. Sounds like a nylon guitar / harp. */
    pluck(t, midi, out, { vel = 0.5, bright = 0.5, dur = 1.6, pan = 0, seed = 1 } = {}) {
        const key = `${midi}|${bright.toFixed(2)}|${dur}|${seed % 4}`;
        let buf = this.ksCache.get(key);
        if (!buf) {
            const sr = this.ctx.sampleRate, n = Math.floor(sr * dur);
            buf = this.ctx.createBuffer(1, n, sr);
            const out = buf.getChannelData(0);
            const period = sr / midiHz(midi), L = Math.floor(period), frac = period - L;
            const line = new Float32Array(L + 2), r = rng(seed * 977 + midi);
            // A softened excitation (brightness = how much of the raw noise survives).
            let prev = 0;
            for (let i = 0; i < line.length; i++) {
                const x = r() * 2 - 1;
                prev = prev + (x - prev) * (0.25 + bright * 0.7);
                line[i] = prev;
            }
            const damp = 0.996 - (1 - bright) * 0.004;
            let p = 0;
            for (let i = 0; i < n; i++) {
                const a = line[p], b = line[(p + 1) % line.length];
                const v = a * (1 - frac * 0.5) + b * frac * 0.5;
                out[i] = a;
                line[p] = ((a + b) / 2) * damp + (v - a) * 0.0;
                p = (p + 1) % L;
            }
            // Fade the tail so a cut-off never clicks.
            for (let i = 0; i < 2000 && i < n; i++)
                out[n - 1 - i] *= i / 2000;
            this.ksCache.set(key, buf);
        }
        const s = this.ctx.createBufferSource();
        s.buffer = buf;
        const g = this.gain(vel);
        s.connect(g).connect(this.pan(pan, out));
        s.start(t);
    }
    /** A soft kick: a pitch-dropped sine with a felt click on top. */
    kick(t, out, { vel = 0.55 } = {}) {
        const o = this.ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(130, t);
        o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
        const g = this.env(t, { a: 0.002, d: 0.2, peak: vel * 0.7 });
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + 0.5);
        const n = this.noiseSrc(t, 0.03, t * 13), bp = this.filter("bandpass", 1800, 1.2), ng = this.env(t, { a: 0.001, d: 0.025, peak: vel * 0.35 });
        n.connect(bp).connect(ng).connect(out);
    }
    /** Shaker: high-passed noise, a short swell. */
    shaker(t, out, { vel = 0.06, seed = 1 } = {}) {
        const n = this.noiseSrc(t, 0.08, seed), hp = this.filter("highpass", 6500, 0.7);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vel, t + 0.02);
        g.gain.linearRampToValueAtTime(0, t + 0.07);
        n.connect(hp).connect(g).connect(out);
    }
    /**
     * Rhodes-style electric piano: 2-op FM (sine modulating sine at 1:1) whose
     * index decays — the warm bell of a DX "E.Piano" — plus a short high tine.
     * Round and clean: no saws, nothing buzzy.
     */
    rhodes(t, midi, out, { vel = 0.14, dur = 1.6, pan = 0 } = {}) {
        const f = midiHz(midi), p = this.pan(pan, out);
        const car = this.ctx.createOscillator();
        car.type = "sine";
        car.frequency.value = f;
        const mod = this.ctx.createOscillator();
        mod.type = "sine";
        mod.frequency.value = f;
        const idx = this.ctx.createGain();
        idx.gain.setValueAtTime(f * (1.4 + vel * 3), t);
        idx.gain.setTargetAtTime(f * 0.25, t, 0.25);
        mod.connect(idx).connect(car.frequency);
        const g = this.env(t, { a: 0.004, h: 0.02, d: dur, peak: vel });
        car.connect(g).connect(p);
        const tine = this.ctx.createOscillator();
        tine.type = "sine";
        tine.frequency.value = f * 14.2;
        const tg = this.env(t, { a: 0.001, d: 0.05, peak: vel * 0.05 });
        tine.connect(tg).connect(p);
        for (const o of [car, mod, tine]) {
            o.start(t);
            o.stop(t + dur * 1.3 + 0.1);
        }
    }
    /** Acoustic piano: slightly inharmonic partials, brighter when struck harder, and a felt hammer. */
    piano(t, midi, out, { vel = 0.18, dur = 2.2, pan = 0 } = {}) {
        const f = midiHz(midi), p = this.pan(pan, out), B = 0.0004;
        for (let n = 1; n <= 7; n++) {
            const o = this.ctx.createOscillator();
            o.type = "sine";
            o.frequency.value = f * n * Math.sqrt(1 + B * n * n);
            const amp = (vel / n ** (1.5 - vel)) * (n === 1 ? 1 : 0.8);
            const g = this.env(t, { a: 0.002, d: dur / (1 + (n - 1) * 0.55), peak: amp });
            o.connect(g).connect(p);
            o.start(t);
            o.stop(t + dur + 0.1);
        }
        const h = this.noiseSrc(t, 0.03, midi * 3 + t), lp = this.filter("lowpass", 2500), hg = this.env(t, { a: 0.001, d: 0.02, peak: vel * 0.08 });
        h.connect(lp).connect(hg).connect(p);
    }
    /** Upright bass: a low plucked string (Karplus–Strong, dark) with a finger thump. */
    upright(t, midi, out, { vel = 0.32, dur = 1.0 } = {}) {
        // A round body (fundamental + a soft 2nd harmonic so it carries on a phone), with only a whisper
        // of plucked string on top — a louder string layer twangs like a jazz guitar.
        const f = midiHz(midi);
        [[1, 1], [2, 0.32], [3, 0.08]].forEach(([n, a]) => {
            const o = this.ctx.createOscillator();
            o.type = "sine";
            o.frequency.value = f * n;
            const g = this.env(t, { a: 0.012, h: dur * 0.25, d: dur * 0.9, peak: vel * a });
            o.connect(g).connect(out);
            o.start(t);
            o.stop(t + dur * 1.6 + 0.1);
        });
        this.pluck(t, midi, out, { vel: vel * 0.18, bright: 0.12, dur: Math.max(0.6, dur), seed: 3 });
    }
    /** Rim click (the bossa clave): a woody tock. */
    rim(t, out, { vel = 0.1, seed = 1 } = {}) {
        const o = this.ctx.createOscillator();
        o.type = "triangle";
        o.frequency.setValueAtTime(1750 + (seed % 3) * 30, t);
        const g = this.env(t, { a: 0.0005, d: 0.025, peak: vel });
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + 0.06);
        const b = this.ctx.createOscillator();
        b.type = "sine";
        b.frequency.value = 520;
        const bg = this.env(t, { a: 0.0005, d: 0.04, peak: vel * 0.5 });
        b.connect(bg).connect(out);
        b.start(t);
        b.stop(t + 0.08);
    }
    /** Brushes on a snare: a soft swept swish. */
    brush(t, out, { vel = 0.05, dur = 0.22, seed = 1 } = {}) {
        const n = this.noiseSrc(t, dur, seed), bp = this.filter("bandpass", 3500, 0.6);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vel, t + dur * 0.35);
        g.gain.linearRampToValueAtTime(0, t + dur);
        n.connect(bp).connect(g).connect(out);
    }
    // ── a Latin dance-fitness kit (0.16) ────────────────────────────────────────
    // Measured against the shape of the real instruments: spectral centroid and
    // band shares, attack and decay times, no clipping or DC, at levels beside
    // the kick and shaker (scripts/measure-voices.mjs).
    /** A sine whose pitch bends from `f0 * bend` down to `f0` (a struck head settling), on its own envelope. */
    _tone(t, f0, out, { bend = 1, bendT = 0.03, a = 0.001, h = 0, d = 0.2, peak = 0.2, type = "sine" } = {}) {
        const o = this.ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(f0 * bend, t);
        if (bend !== 1)
            o.frequency.exponentialRampToValueAtTime(f0, t + bendT);
        const g = this.env(t, { a, h, d, peak });
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + a + h + d * 1.5 + 0.05);
    }
    /** Noise through a band (a high-pass then a low-pass) on its own envelope. */
    _noise(t, out, { lo = 0, hi = 0, bp = 0, q = 0.7, a = 0.001, h = 0, d = 0.05, peak = 0.1, seed = 1 } = {}) {
        let node = this.noiseSrc(t, a + h + d * 1.5, seed);
        if (lo)
            node = node.connect(this.filter("highpass", lo, 0.7));
        if (hi)
            node = node.connect(this.filter("lowpass", hi, 0.7));
        if (bp)
            node = node.connect(this.filter("bandpass", bp, q));
        node.connect(this.env(t, { a, h, d, peak })).connect(out);
    }
    /**
     * The dembow snare: a short, crisp head (two modes near 190 and 330 Hz,
     * bending down as it's struck) under bright wires. `tone` is how much head,
     * `snap` how much wire.
     */
    snare(t, out, { vel = 0.3, tone = 0.5, snap = 0.6, pan = 0, seed = 1 } = {}) {
        const r = rng(seed * 131 + 7), p = this.pan(pan, out), f = 190 * (1 + (r() - 0.5) * 0.04);
        this._tone(t, f, p, { bend: 1.3, bendT: 0.025, d: 0.12, peak: vel * tone });
        this._tone(t, f * 1.74, p, { bend: 1.2, bendT: 0.02, d: 0.07, peak: vel * tone * 0.45 });
        this._noise(t, p, { lo: 1500, hi: 8500, d: 0.16 + r() * 0.03, peak: vel * snap * 0.9, seed: seed * 7 + 1 });
        this._noise(t, p, { bp: 3200, q: 1.1, d: 0.05, peak: vel * snap * 0.5, seed: seed * 7 + 2 });
    }
    /** A hand clap: three or four quick bursts of band-passed noise (the hands of a few people, not quite together) and a short room tail. */
    clap(t, out, { vel = 0.3, pan = 0, seed = 1 } = {}) {
        // Each burst is its own grain of noise: a shared source through several
        // envelopes would leak, since a gain passes everything until its envelope starts.
        const r = rng(seed * 59 + 3), p = this.pan(pan, out), bp = 1350 + r() * 150;
        let dt = 0;
        for (let k = 0; k < 4; k++) {
            this._noise(t + dt, p, { bp, q: 1.1, a: 0.0006, d: 0.011, peak: vel * (k === 0 ? 0.85 : 0.75), seed: seed * 11 + k });
            dt += 0.007 + r() * 0.004;
        }
        this._noise(t + dt, p, { bp, q: 1.1, a: 0.001, d: 0.17, peak: vel * 0.55, seed: seed * 11 + 7 });
    }
    /**
     * Hi-hat, 808-style: six square waves at inharmonic ratios (a metallic
     * cluster) high-passed into the cymbal's band, with a little noise.
     * `open` rings ~0.35 s, closed ~0.05 s (or set `dur`).
     */
    hat(t, out, { vel = 0.1, open = false, dur = 0, pan = 0, seed = 1 } = {}) {
        const d = dur || (open ? 0.36 : 0.05), r = rng(seed * 37 + 1), p = this.pan(pan, out);
        const bp = this.filter("bandpass", 9500 + r() * 600, 0.9), hp = this.filter("highpass", 7000, 0.7);
        const g = this.env(t, { a: 0.0008, d, peak: vel });
        bp.connect(hp).connect(g).connect(p);
        const f = 40 + r() * 1.5;
        for (const ratio of [2, 3, 4.16, 5.43, 6.79, 8.21]) {
            const o = this.ctx.createOscillator();
            o.type = "square";
            o.frequency.value = f * ratio;
            const og = this.gain(1);
            o.connect(og).connect(bp);
            o.start(t);
            o.stop(t + d * 1.5 + 0.05);
        }
        this._noise(t, p, { lo: 6000, hi: 14000, d: d * 0.8, peak: vel * 0.6, seed: seed * 5 + 9 });
    }
    /**
     * Conga. `stroke`: "open" (the head rings at its pitch), "slap" (a sharp,
     * bright crack) or "mute" (a short pressed tone). `drum`: "quinto" (high),
     * "conga" or "tumba" (low).
     * @param {number} t
     * @param {AudioNode} out
     * @param {{ vel?: number, stroke?: "open" | "slap" | "mute", drum?: "quinto" | "conga" | "tumba", pan?: number, seed?: number }} [o]
     */
    conga(t, out, { vel = 0.25, stroke = "open", drum = "conga", pan = 0, seed = 1 } = {}) {
        const r = rng(seed * 23 + 11), p = this.pan(pan, out);
        const f = { quinto: 330, conga: 250, tumba: 196 }[drum] * (1 + (r() - 0.5) * 0.02);
        if (stroke === "slap") {
            this._noise(t, p, { bp: 2300, q: 0.9, a: 0.0005, d: 0.05, peak: vel * 0.9, seed: seed * 3 + 1 });
            this._tone(t, f * 2.14, p, { d: 0.06, peak: vel * 0.35 });
            this._tone(t, f, p, { bend: 1.1, d: 0.06, peak: vel * 0.3 });
        }
        else if (stroke === "mute") {
            this._tone(t, f * 1.06, p, { bend: 1.08, bendT: 0.02, d: 0.06, peak: vel * 0.7 });
            this._tone(t, f * 2.14, p, { d: 0.03, peak: vel * 0.12 });
            this._noise(t, p, { hi: 1400, d: 0.02, peak: vel * 0.25, seed: seed * 3 + 2 });
        }
        else {
            this._tone(t, f, p, { bend: 1.08, bendT: 0.03, a: 0.0015, d: 0.34, peak: vel * 0.8 });
            this._tone(t, f * 1.59, p, { a: 0.0015, d: 0.16, peak: vel * 0.28 });
            this._tone(t, f * 2.14, p, { a: 0.0015, d: 0.09, peak: vel * 0.14 });
            this._noise(t, p, { bp: 1200, q: 0.8, d: 0.018, peak: vel * 0.22, seed: seed * 3 + 3 });
        }
    }
    /**
     * Güira: a metal scraper dragged over its ridges. High, band-passed noise
     * chopped by the ridges (a ~300 Hz flutter) and swelled over the stroke;
     * a long stroke (`dur` ~0.12 s) on the beat, short ones (~0.04 s) between.
     */
    guira(t, out, { vel = 0.07, dur = 0.06, pan = 0, seed = 1 } = {}) {
        const r = rng(seed * 41 + 13), p = this.pan(pan, out);
        const n = this.noiseSrc(t, dur + 0.02, seed * 13 + 7);
        const hp = this.filter("highpass", 2600, 0.7), lp = this.filter("lowpass", 8500, 0.7);
        const bp = this.filter("peaking", 5200 + r() * 600, 1);
        bp.gain.value = 6;
        // The ridges: the noise's level fluttering at the scrape's ridge rate.
        const chop = this.gain(0.55), lfo = this.ctx.createOscillator(), depth = this.gain(0.45);
        lfo.type = "triangle";
        lfo.frequency.value = 280 + r() * 60;
        lfo.connect(depth).connect(chop.gain);
        lfo.start(t);
        lfo.stop(t + dur + 0.05);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vel, t + dur * 0.3);
        g.gain.linearRampToValueAtTime(vel * 0.6, t + dur * 0.75);
        g.gain.linearRampToValueAtTime(0, t + dur);
        n.connect(hp).connect(lp).connect(bp).connect(chop).connect(g).connect(p);
    }
    /**
     * Timbale: a metal-shelled drum, tuned high and ringing. `drum` "high" or
     * "low"; `stroke` "head" (open), "rim" (a rimshot: louder, brighter) or
     * "paila" (a stick on the shell: the cáscara click).
     * @param {number} t
     * @param {AudioNode} out
     * @param {{ vel?: number, drum?: "high" | "low", stroke?: "head" | "rim" | "paila", pan?: number, seed?: number }} [o]
     */
    timbale(t, out, { vel = 0.22, drum = "high", stroke = "head", pan = 0, seed = 1 } = {}) {
        const r = rng(seed * 29 + 5), p = this.pan(pan, out);
        if (stroke === "paila") {
            this._noise(t, p, { bp: 2600, q: 1.6, a: 0.0004, d: 0.035, peak: vel * 0.8, seed: seed * 3 + 1 });
            this._tone(t, 1900 + r() * 80, p, { type: "triangle", a: 0.0004, d: 0.05, peak: vel * 0.4 });
            return;
        }
        const f = (drum === "low" ? 390 : 540) * (1 + (r() - 0.5) * 0.02), rim = stroke === "rim";
        this._tone(t, f, p, { bend: 1.04, bendT: 0.02, d: 0.42, peak: vel * 0.55 });
        this._tone(t, f * 1.59, p, { d: 0.3, peak: vel * 0.3 });
        this._tone(t, f * 2.14, p, { d: 0.22, peak: vel * (rim ? 0.3 : 0.18) });
        // The steel shell ringing, inharmonic and high.
        this._tone(t, f * 5.7, p, { d: 0.25, peak: vel * (rim ? 0.14 : 0.06) });
        this._tone(t, f * 7.9, p, { d: 0.18, peak: vel * (rim ? 0.1 : 0.04) });
        this._noise(t, p, { bp: 3000, q: 0.9, a: 0.0004, d: rim ? 0.03 : 0.015, peak: vel * (rim ? 0.9 : 0.5), seed: seed * 3 + 2 });
    }
    /**
     * A timbales fill across `dur` seconds: `notes` even hits, high then low,
     * building, ending on a rimshot (the downbeat after it is the caller's:
     * a brass stab, a kick).
     */
    timbaleFill(t, dur, out, { vel = 0.22, notes = 8, pan = 0, seed = 1 } = {}) {
        const step = dur / notes;
        for (let k = 0; k < notes; k++) {
            const x = notes > 1 ? k / (notes - 1) : 1, last = k === notes - 1;
            this.timbale(t + k * step, out, { vel: vel * (0.6 + 0.4 * x), drum: k < notes / 2 ? "high" : "low", stroke: last ? "rim" : "head", pan: pan + (k < notes / 2 ? 0.15 : -0.15), seed: seed * 17 + k });
        }
    }
    /**
     * Tambora, the merengue's two-headed drum. `stroke`: "open" (the hand on
     * the low head), "mute" (the hand pressed), "stick" (the stick on the other
     * head) or "rim" (the stick on the wooden ring: the merengue's tak).
     * @param {number} t
     * @param {AudioNode} out
     * @param {{ vel?: number, stroke?: "open" | "mute" | "stick" | "rim", pan?: number, seed?: number }} [o]
     */
    tambora(t, out, { vel = 0.3, stroke = "open", pan = 0, seed = 1 } = {}) {
        const r = rng(seed * 47 + 9), p = this.pan(pan, out), j = 1 + (r() - 0.5) * 0.02;
        if (stroke === "rim") {
            this._tone(t, 1150 * j, p, { type: "triangle", a: 0.0004, d: 0.035, peak: vel * 0.55 });
            this._noise(t, p, { bp: 2200, q: 1.4, a: 0.0004, d: 0.02, peak: vel * 0.5, seed: seed * 3 + 1 });
            this._tone(t, 480 * j, p, { a: 0.0005, d: 0.03, peak: vel * 0.2 });
        }
        else if (stroke === "stick") {
            this._tone(t, 210 * j, p, { bend: 1.15, bendT: 0.02, d: 0.12, peak: vel * 0.55 });
            this._tone(t, 210 * j * 2.3, p, { d: 0.05, peak: vel * 0.2 });
            this._noise(t, p, { bp: 1600, q: 0.8, a: 0.0005, d: 0.025, peak: vel * 0.4, seed: seed * 3 + 2 });
        }
        else if (stroke === "mute") {
            this._tone(t, 135 * j, p, { bend: 1.1, bendT: 0.02, d: 0.07, peak: vel * 0.7 });
            this._tone(t, 135 * j * 2.3, p, { d: 0.04, peak: vel * 0.2 });
            this._noise(t, p, { hi: 900, d: 0.02, peak: vel * 0.25, seed: seed * 3 + 3 });
        }
        else {
            this._tone(t, 118 * j, p, { bend: 1.2, bendT: 0.04, a: 0.002, d: 0.32, peak: vel * 0.8 });
            // the 2nd mode and a palm thump, so it carries on a phone
            this._tone(t, 118 * j * 2.3, p, { a: 0.002, d: 0.14, peak: vel * 0.6 });
            this._tone(t, 118 * j * 3.6, p, { a: 0.002, d: 0.06, peak: vel * 0.2 });
            this._noise(t, p, { bp: 900, q: 0.8, d: 0.03, peak: vel * 0.35, seed: seed * 3 + 4 });
        }
    }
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
    brass(t, midi, out, { vel = 0.16, dur = 0.18, bright = 0.6, fall = 0, pan = 0, seed = 1 } = {}) {
        const notes = Array.isArray(midi) ? midi : [midi], r = rng(seed * 53 + 17);
        const per = vel / Math.sqrt(notes.length * 3);
        notes.forEach((m, i) => {
            const f = midiHz(m), p = this.pan(pan + (notes.length > 1 ? (i / (notes.length - 1) - 0.5) * 0.4 : 0), out);
            // the bell's two formants, around 1.2 and 2.5 kHz: the brass "blat"
            const form = this.filter("peaking", 1250, 1);
            form.gain.value = 8;
            const form2 = this.filter("peaking", 2500, 1.2);
            form2.gain.value = 5;
            const lp = this.filter("lowpass", f * 2, 1.2);
            lp.frequency.setValueAtTime(f * 2, t);
            lp.frequency.exponentialRampToValueAtTime(Math.min(16000, f * (6 + bright * 10)), t + 0.03);
            lp.frequency.setTargetAtTime(Math.min(12000, f * (4 + bright * 4)), t + 0.05, 0.08);
            const g = this.env(t, { a: 0.035, h: dur, d: 0.14, peak: per });
            lp.connect(form).connect(form2).connect(g).connect(p);
            for (const c of [-7, 0, 6]) {
                const cents = c * (0.8 + r() * 0.4), s0 = t, o = this.ctx.createOscillator();
                o.type = "sawtooth";
                o.frequency.setValueAtTime(f * 2 ** (cents / 1200), s0);
                if (fall) {
                    o.frequency.setValueAtTime(f * 2 ** (cents / 1200), t + dur);
                    o.frequency.exponentialRampToValueAtTime(f * 2 ** ((cents - fall * 100) / 1200), t + dur + 0.14);
                }
                o.connect(lp);
                o.start(s0);
                o.stop(t + dur + 0.25);
            }
        });
    }
    /**
     * A whistle (the class leader's): a bright sine with the pea rattling in it
     * (a fast flutter of pitch and level) and a breath of noise. `f` its pitch
     * in Hz, `trill` how much rattle (0 = a plain tone).
     */
    whistle(t, out, { vel = 0.08, dur = 0.28, f = 3000, trill = 1, pan = 0, seed = 1 } = {}) {
        const r = rng(seed * 61 + 19), p = this.pan(pan, out), f0 = f * (1 + (r() - 0.5) * 0.02);
        const o = this.ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(f0 * 0.97, t);
        o.frequency.exponentialRampToValueAtTime(f0, t + 0.02);
        const lfo = this.ctx.createOscillator();
        lfo.type = "sine";
        lfo.frequency.value = 38 + r() * 8;
        const fm = this.gain(f0 * 0.035 * trill);
        lfo.connect(fm).connect(o.frequency);
        const am = this.gain(1 - 0.35 * trill), amDepth = this.gain(0.35 * trill);
        lfo.connect(amDepth).connect(am.gain);
        const g = this.env(t, { a: 0.008, h: dur, d: 0.04, peak: vel });
        o.connect(am).connect(g).connect(p);
        for (const x of [o, lfo]) {
            x.start(t);
            x.stop(t + dur + 0.1);
        }
        this._noise(t, p, { bp: f0, q: 4, a: 0.008, h: dur, d: 0.04, peak: vel * 0.3, seed: seed * 7 + 3 });
    }
    /**
     * Sub / synth bass: a sine sub under a saw whose filter snaps open and
     * closes (`bright`), with a 2nd harmonic so it still reads on a phone.
     * `sub` 0…1 is the sub's share; `glide` bends into the note from that many
     * semitones away (an 808 slide).
     */
    synthBass(t, midi, out, { vel = 0.3, dur = 0.4, sub = 0.5, bright = 0.35, glide = 0, pan = 0 } = {}) {
        const f = midiHz(midi), p = this.pan(pan, out), end = t + dur + 0.25;
        const g = this.env(t, { a: 0.004, h: dur * 0.75, d: 0.12, peak: vel });
        g.connect(p);
        const freq = (o, k) => {
            o.frequency.setValueAtTime(f * k * 2 ** (glide / 12), t);
            if (glide)
                o.frequency.exponentialRampToValueAtTime(f * k, t + 0.07);
            o.start(t);
            o.stop(end);
        };
        const s = this.ctx.createOscillator();
        s.type = "sine";
        freq(s, 1);
        s.connect(this.gain(sub)).connect(g);
        const h2 = this.ctx.createOscillator();
        h2.type = "sine";
        freq(h2, 2);
        h2.connect(this.gain(0.22)).connect(g);
        // the pluck of the attack: a short click that tells a phone a note began
        this._noise(t, p, { bp: 1400, q: 1, a: 0.0005, d: 0.018, peak: vel * 0.25, seed: midi * 3 + 1 });
        const saw = this.ctx.createOscillator();
        saw.type = "sawtooth";
        freq(saw, 1);
        const lp = this.filter("lowpass", f * 2, 2);
        lp.frequency.setValueAtTime(Math.min(8000, f * (4 + bright * 16)), t);
        lp.frequency.setTargetAtTime(f * (3 + bright * 5), t + 0.01, 0.08);
        saw.connect(lp).connect(this.gain(1 - sub)).connect(g);
    }
    /**
     * A pad: each note two detuned saws and a soft triangle an octave down,
     * through a warm low-pass, swelling in over `attack` and fading over
     * `release`. `midi` is a note or a chord (spread across the stereo field).
     * @param {number} t
     * @param {number | readonly number[]} midi
     * @param {AudioNode} out
     * @param {{ vel?: number, dur?: number, attack?: number, release?: number, bright?: number, pan?: number, seed?: number }} [o]
     */
    pad(t, midi, out, { vel = 0.08, dur = 2, attack = 0.4, release = 0.8, bright = 0.4, pan = 0, seed = 1 } = {}) {
        const notes = Array.isArray(midi) ? midi : [midi], r = rng(seed * 67 + 23);
        const per = vel / Math.sqrt(notes.length), end = t + dur + release * 2;
        notes.forEach((m, i) => {
            const f = midiHz(m), p = this.pan(pan + (notes.length > 1 ? (i / (notes.length - 1) - 0.5) * 0.6 : 0), out);
            const lp = this.filter("lowpass", 500 + bright * 2500, 0.5);
            lp.frequency.setValueAtTime(400 + bright * 1500, t);
            lp.frequency.linearRampToValueAtTime(500 + bright * 2500, t + attack);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(per, t + attack);
            g.gain.setValueAtTime(per, t + dur);
            g.gain.setTargetAtTime(0, t + dur, release / 4);
            lp.connect(g).connect(p);
            for (const [type, k, cents, a] of [["sawtooth", 1, -8 - r() * 3, 0.5], ["sawtooth", 1, 8 + r() * 3, 0.5], ["triangle", 0.5, 0, 0.6]]) {
                const o = this.ctx.createOscillator();
                o.type = type;
                o.frequency.value = f * k * 2 ** (cents / 1200);
                o.connect(this.gain(a)).connect(lp);
                o.start(t);
                o.stop(end);
            }
        });
    }
}
//# sourceMappingURL=instruments.js.map