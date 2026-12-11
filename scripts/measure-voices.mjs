// Objective measures of the Instruments voices, each rendered alone (no mix,
// no room) in headless Chromium's OfflineAudioContext at 48 kHz:
//   node scripts/measure-voices.mjs [--json] [--only snare,clap]
// For each voice: peak (no clipping), DC offset, spectral centroid and band
// shares (<200 Hz, 200 Hz–2 kHz, 2–6 kHz, >6 kHz), attack (10% → 90% of the
// 1 ms RMS envelope), decay (peak → last time above −20 dB) and loudness (the
// loudest 50 ms RMS, dBFS). Each new voice is checked against the range its
// real instrument sits in, and its loudness against the existing voices'
// (kick, shaker, rim, rhodes, piano, upright, pluck, brush) ± 6 dB.
// A struck membrane or shell's attack runs a few ms past its envelope's: its
// partials (different pitches, different decays) take a period or two to
// line up into the loudest moment, as a real hand drum's do.
// The phone share of a sub bass is small by nature (the kick and upright carry
// 1%); the synth bass must carry at least three times that, more when brighter.
// Exits 1 if any check fails. Needs playwright's Chromium and esbuild.
import { build } from "esbuild";
import { chromium } from "playwright";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SR = 48000;
const argv = process.argv.slice(2);
const json = argv.includes("--json");
const onlyAt = argv.indexOf("--only");
const only = onlyAt >= 0 ? new Set(argv[onlyAt + 1].split(",")) : null;

// name, call (b = Instruments, out = destination, T = start), seconds, expectations
// c: centroid Hz [lo, hi]; atk: attack ms [lo, hi]; dec: decay to −20 dB ms [lo, hi]; len: a sustained
// voice's length above −20 dB, ms [lo, hi] (its attack is then against its plateau level); hi2k: share above 2 kHz ≥; phone: share 200 Hz–6 kHz ≥
const REF = [
  ["kick", "b.kick(T, out)", 0.6],
  ["shaker", "b.shaker(T, out)", 0.3],
  ["rim", "b.rim(T, out)", 0.3],
  ["rhodes", "b.rhodes(T, 64, out)", 2.5],
  ["piano", "b.piano(T, 60, out)", 2.5],
  ["upright", "b.upright(T, 40, out)", 1.6],
  ["pluck", "b.pluck(T, 64, out)", 1.8],
  ["brush", "b.brush(T, out)", 0.4],
];
const NEW = [
  ["snare", "b.snare(T, out)", 0.5, { c: [1500, 6000], atk: [0, 3], dec: [50, 250] }],
  ["clap", "b.clap(T, out)", 0.6, { c: [900, 3000], atk: [0, 5], dec: [60, 300] }],
  ["hat (closed)", "b.hat(T, out)", 0.3, { c: [6000, 14000], atk: [0, 5], dec: [5, 60], hi2k: 0.9 }],
  ["hat (open)", "b.hat(T, out, { open: true })", 0.9, { c: [6000, 14000], atk: [0, 5], dec: [120, 600], hi2k: 0.9 }],
  ["conga open", "b.conga(T, out)", 0.8, { c: [180, 900], atk: [0, 10], dec: [100, 400] }],
  ["conga open (tumba)", "b.conga(T, out, { drum: 'tumba' })", 0.8, { c: [150, 800], atk: [0, 10], dec: [100, 400] }],
  ["conga slap", "b.conga(T, out, { stroke: 'slap' })", 0.4, { c: [1000, 4000], atk: [0, 3], dec: [5, 100] }],
  ["conga mute", "b.conga(T, out, { stroke: 'mute' })", 0.4, { c: [200, 1000], atk: [0, 5], dec: [5, 80] }],
  ["güira long", "b.guira(T, out, { dur: 0.12 })", 0.4, { c: [3000, 8000], atk: [5, 60], dec: [5, 150], hi2k: 0.8 }],
  ["güira short", "b.guira(T, out, { dur: 0.04 })", 0.3, { c: [3000, 8000], atk: [3, 30], dec: [5, 80], hi2k: 0.8 }],
  ["timbale high", "b.timbale(T, out)", 1.2, { c: [500, 3000], atk: [0, 8], dec: [150, 700] }],
  ["timbale low rim", "b.timbale(T, out, { drum: 'low', stroke: 'rim' })", 1.2, { c: [500, 3500], atk: [0, 8], dec: [150, 700] }],
  ["timbale paila", "b.timbale(T, out, { stroke: 'paila' })", 0.4, { c: [1500, 4000], atk: [0, 3], dec: [5, 80] }],
  ["timbale fill", "b.timbaleFill(T, 0.5, out)", 1.5, {}],
  ["tambora open", "b.tambora(T, out)", 0.8, { c: [100, 500], atk: [0, 12], dec: [100, 400], phone: 0.2 }],
  ["tambora mute", "b.tambora(T, out, { stroke: 'mute' })", 0.4, { c: [120, 600], atk: [0, 5], dec: [5, 100] }],
  ["tambora stick", "b.tambora(T, out, { stroke: 'stick' })", 0.4, { c: [200, 1500], atk: [0, 5], dec: [20, 150] }],
  ["tambora rim", "b.tambora(T, out, { stroke: 'rim' })", 0.3, { c: [900, 3000], atk: [0, 3], dec: [5, 60] }],
  ["brass stab (C maj)", "b.brass(T, [60, 64, 67], out)", 0.8, { c: [700, 3000], atk: [8, 40], len: [180, 450] }],
  ["brass (fall)", "b.brass(T, 72, out, { dur: 0.3, fall: 5 })", 0.9, { c: [900, 4000], atk: [8, 40], len: [300, 600] }],
  ["whistle", "b.whistle(T, out)", 0.6, { c: [2500, 4000], atk: [2, 20], len: [250, 400] }],
  ["synth bass (D2)", "b.synthBass(T, 38, out)", 1, { c: [60, 400], atk: [0, 15], len: [300, 600], phone: 0.03 }],
  ["synth bass (glide)", "b.synthBass(T, 45, out, { glide: -5, bright: 0.7 })", 1, { c: [80, 600], atk: [0, 15], len: [300, 600], phone: 0.1 }],
  ["synth bass (no sub)", "b.synthBass(T, 38, out, { sub: 0.1, bright: 0.6 })", 1, { c: [80, 800], atk: [0, 15], len: [300, 600], phone: 0.15 }],
  ["pad (Dm)", "b.pad(T, [62, 65, 69], out)", 3.5, { c: [250, 2000], atk: [150, 600], len: [2000, 3200] }],
];

const page0 = `
import { Synth } from ${JSON.stringify(join(root, "src/audio/synth.js"))};
import { Instruments } from ${JSON.stringify(join(root, "src/audio/instruments.js"))};
window.__render = async (code, secs) => {
  const ctx = new OfflineAudioContext(1, Math.ceil(secs * ${SR}), ${SR});
  const s = new Synth(ctx), b = new Instruments(s), out = ctx.destination;
  new Function("b", "s", "out", "T", code)(b, s, out, 0.01);
  const buf = await ctx.startRendering();
  return Array.from(buf.getChannelData(0));
};`;
const bundled = await build({ stdin: { contents: page0, resolveDir: root, loader: "js" }, bundle: true, write: false, format: "iife", logLevel: "warning" });

/** In-place radix-2 FFT; returns the power spectrum (bins 0…n/2). */
function power(x) {
  let n = 1;
  while (n < x.length) n <<= 1;
  const re = new Float64Array(n), im = new Float64Array(n);
  re.set(x);
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
  const p = new Float64Array(n / 2 + 1);
  for (let k = 0; k <= n / 2; k++) p[k] = re[k] ** 2 + im[k] ** 2;
  return { p, hz: SR / n };
}

/**
 * The measures of one rendered voice. The envelope is a causal peak-hold over
 * a bit more than one period of the strongest partial (so a low sine's phase
 * doesn't read as a wobble), on a 1 ms hop. A hit's attack is 10% → 90% of
 * its peak and its decay the peak → the last time above −20 dB; a sustained
 * voice (brass, whistle, pad: its loudest moment can fall anywhere in the
 * hold) measures its attack against its plateau (the 75th percentile of its level while sounding), and its
 * length from the first to the last time above −20 dB.
 */
export function measure(x, sustained = false) {
  let peak = 0, sum = 0;
  for (const v of x) { peak = Math.max(peak, Math.abs(v)); sum += v; }
  const mean = sum / x.length;
  const { p, hz } = power(x);
  let tot = 0, cen = 0, kpk = 1;
  const bands = [0, 0, 0, 0];
  for (let k = 1; k < p.length; k++) {
    const f = k * hz;
    tot += p[k]; cen += f * p[k];
    if (p[k] > p[kpk]) kpk = k;
    bands[f < 200 ? 0 : f < 2000 ? 1 : f < 6000 ? 2 : 3] += p[k];
  }
  const hold = Math.max(Math.round(0.002 * SR), Math.round((1.2 / (kpk * hz)) * SR)), hop = 48, env = [];
  for (let i = 0; i < x.length; i += hop) { let m = 0; for (let k = Math.max(0, i - hold + 1); k <= i; k++) m = Math.max(m, Math.abs(x[k])); env.push(m); }
  const emax = Math.max(...env), ipk = env.indexOf(emax);
  const first = env.findIndex((e) => e >= emax * 0.1);
  let last = ipk;
  for (let i = env.length - 1; i > ipk; i--) if (env[i] >= emax * 0.1) { last = i; break; }
  const ref = sustained ? [...env.slice(first, last + 1)].sort((a, b) => a - b)[Math.floor((last - first) * 0.75)] : emax;
  const i10 = env.findIndex((e) => e >= ref * 0.1), i90 = env.findIndex((e) => e >= ref * 0.9);
  const L = Math.round(0.05 * SR);
  let loud = 0, acc = 0;
  for (let i = 0; i < x.length; i++) { acc += x[i] ** 2; if (i >= L) acc -= x[i - L] ** 2; if (i >= L - 1) loud = Math.max(loud, acc / L); }
  let ss = 0;
  for (const v of x) ss += (v - mean) ** 2;
  return {
    peak: +peak.toFixed(3),
    dc: +(Math.abs(mean) / Math.max(1e-9, Math.sqrt(ss / x.length))).toFixed(4), // |mean| / RMS over the render
    centroid: Math.round(cen / tot),
    bands: bands.map((b) => +(b / tot).toFixed(3)),
    attackMs: i90 - i10,
    decayMs: last - ipk,
    lengthMs: last - first,
    loudDb: +(10 * Math.log10(loud + 1e-12)).toFixed(1),
  };
}

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent("<!doctype html><title>romp voices</title>");
await page.addScriptTag({ content: bundled.outputFiles[0].text });
const run = async ([name, code, secs, e = {}]) => ({ name, ...measure(await page.evaluate(([c, s]) => window.__render(c, s), [code, secs]), !!e.len) });
const refs = [];
for (const r of REF) refs.push(await run(r));
const lo = Math.min(...refs.map((r) => r.loudDb)) - 6, hi = Math.max(...refs.map((r) => r.loudDb)) + 6;
const rows = [];
let failed = 0;
for (const v of NEW) {
  if (only && !only.has(v[0].split(" ")[0])) continue;
  const m = await run(v), e = v[3], fails = [];
  const inR = (x, [a, b]) => x >= a && x <= b;
  if (m.peak >= 0.99) fails.push(`clips (peak ${m.peak})`);
  if (m.dc > 0.02) fails.push(`DC ${m.dc}`);
  if (e.c && !inR(m.centroid, e.c)) fails.push(`centroid ${m.centroid} ∉ [${e.c}]`);
  if (e.atk && !inR(m.attackMs, e.atk)) fails.push(`attack ${m.attackMs} ms ∉ [${e.atk}]`);
  if (e.dec && !inR(m.decayMs, e.dec)) fails.push(`decay ${m.decayMs} ms ∉ [${e.dec}]`);
  if (e.len && !inR(m.lengthMs, e.len)) fails.push(`length ${m.lengthMs} ms ∉ [${e.len}]`);
  if (e.hi2k != null && m.bands[2] + m.bands[3] < e.hi2k) fails.push(`only ${(m.bands[2] + m.bands[3]).toFixed(2)} above 2 kHz`);
  if (e.phone != null && m.bands[1] + m.bands[2] < e.phone) fails.push(`only ${(m.bands[1] + m.bands[2]).toFixed(2)} in 200 Hz–6 kHz`);
  if (!inR(m.loudDb, [lo, hi])) fails.push(`loudness ${m.loudDb} dB ∉ [${lo.toFixed(1)}, ${hi.toFixed(1)}]`);
  failed += fails.length ? 1 : 0;
  rows.push({ ...m, expect: e, fails });
}
await browser.close();
if (json) console.log(JSON.stringify({ refs, rows, loudness: [lo, hi] }, null, 2));
else {
  const fmt = (r) => `${r.name.padEnd(20)} peak ${r.peak.toFixed(2)}  dc ${r.dc.toFixed(3)}  centroid ${String(r.centroid).padStart(5)} Hz  bands ${r.bands.map((b) => b.toFixed(2)).join("/")}  attack ${String(r.attackMs).padStart(3)} ms  decay ${String(r.decayMs).padStart(4)} ms  length ${String(r.lengthMs).padStart(4)} ms  loud ${r.loudDb} dB`;
  console.log("existing voices (loudness reference):");
  for (const r of refs) console.log("  " + fmt(r));
  console.log(`new voices (loudness window ${lo.toFixed(1)} … ${hi.toFixed(1)} dB):`);
  for (const r of rows) console.log(`${r.fails.length ? "✗" : "✓"} ${fmt(r)}${r.fails.length ? "\n    " + r.fails.join("; ") : ""}`);
}
process.exit(failed ? 1 : 0);
