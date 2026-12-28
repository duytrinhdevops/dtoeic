// Game sound effects. Web Audio, because new Audio() lags on phones.
const NAMES = ['correct', 'wrong', 'pop', 'win', 'lose'];
const MUTE_KEY = 'toeic-quest-muted';
const buffers = new Map();
let audio = null;
let muted = false;

try {
  muted = globalThis.localStorage?.getItem(MUTE_KEY) === '1';
} catch {}

async function load(name) {
  try {
    const response = await fetch(new URL(`../sounds/${name}.mp3`, import.meta.url));
    const data = await response.arrayBuffer();
    // Callback form: older iOS Safari has no promise here.
    audio.decodeAudioData(data, (buffer) => buffers.set(name, buffer), () => {});
  } catch {}
}

// Browsers only allow audio to start from a user gesture.
function unlock() {
  try {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) return;
    if (!audio) {
      audio = new Context();
      NAMES.forEach(load);
    }
    if (audio.state !== 'running') audio.resume();
  } catch {}
}

// Touch devices grant audio on release, not on pointerdown.
['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach((type) => {
  globalThis.addEventListener?.(type, unlock, true);
});

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = Boolean(value);
  try {
    globalThis.localStorage?.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {}
}

export function play(name, delay = 0) {
  // While suspended, queued sounds would all fire at once on resume.
  if (muted || audio?.state !== 'running' || !buffers.has(name)) return false;
  try {
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    source.buffer = buffers.get(name);
    gain.gain.value = 0.45;
    source.connect(gain).connect(audio.destination);
    source.start(audio.currentTime + delay);
    return true;
  } catch {
    return false;
  }
}
