// 30-second demos of romp/audio's Latin dance-fitness patterns, for `romp sound`:
//   romp sound examples/patterns.ts --arg '"dembow"' --out out/patterns/dembow.wav
// (dembow, merengue, cumbia or latinHouse; latinHouse is a groove, an 8-bar build and the drop).
import { Instruments, renderWav, dembow, merengue, cumbia, latinHouse, build, type Schedule } from "../src/audio/index.js";

const D = 30;
const all = { drums: true, perc: true, bass: true, pad: true, brass: true };
const schedules: Record<string, Schedule> = {
  dembow: (s, bus, at) => {
    const band = new Instruments(s);
    s.harmony = dembow(band, bus, { from: 0, to: D, at, layers: all }).harmony;
  },
  merengue: (s, bus, at) => {
    const band = new Instruments(s);
    merengue(band, bus, { from: 0, to: D, at, layers: all });
  },
  cumbia: (s, bus, at) => {
    const band = new Instruments(s);
    cumbia(band, bus, { from: 0, to: D, at, layers: all });
  },
  latinHouse: (s, bus, at) => {
    const band = new Instruments(s);
    const bar = (60 / 124) * 4;
    latinHouse(band, bus, { from: 0, to: 4 * bar, at });
    build(band, bus, { from: 4 * bar, to: 12 * bar, origin: 0, at });
    latinHouse(band, bus, { from: 12 * bar, to: D, origin: 0, at, layers: all });
  },
};

export const render = (name: keyof typeof schedules = "dembow") => renderWav(schedules[name], { duration: D });
