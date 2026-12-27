import { prefs } from "./prefs.js";

const NAMES = ["click", "card", "buy", "hit", "bighit", "miss", "ko", "win"];
const clips = {};
let context;

// Browsers only allow sound after the first tap
export function unlockSound() {
  if (context) { if (context.state !== "running") context.resume(); return; }
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  context = new Context();
  for (const name of NAMES) {
    fetch(`sounds/${name}.wav`).then((r) => r.arrayBuffer())
      .then((data) => context.decodeAudioData(data, (clip) => { clips[name] = clip; }, () => {}))
      .catch(() => {});
  }
}

export function play(name) {
  if (!prefs.sound || !context || !clips[name]) return;
  const source = context.createBufferSource();
  const volume = context.createGain();
  volume.gain.value = 0.6;
  source.buffer = clips[name];
  source.connect(volume).connect(context.destination);
  source.start();
}
