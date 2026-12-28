// Apple devices list joke voices as en-US, so "first en-US voice" is not safe.
const NOVELTY = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|deranged|hysterical|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley|fred|junior|kathy|ralph)\b/i;
// Best first.
const PREFERRED = [/google us english/i, /\b(aria|jenny)\b/i, /samantha/i, /\b(ava|allison)\b/i, /microsoft (zira|david|mark)/i, /\b(alex|nicky|aaron)\b/i];

function langOf(voice) {
  return String(voice?.lang || '').replace('_', '-').toLowerCase();
}

export function pickVoice(voices) {
  const rank = (voice) => {
    const index = PREFERRED.findIndex((pattern) => pattern.test(voice.name || ''));
    return (langOf(voice) === 'en-us' ? 0 : 100) + (index === -1 ? PREFERRED.length : index);
  };
  return Array.from(voices || [])
    .filter((voice) => /^en(-|$)/.test(langOf(voice)) && !NOVELTY.test(voice.name || ''))
    .sort((a, b) => rank(a) - rank(b))[0] || null;
}

export function isSupported() {
  return Boolean(globalThis.speechSynthesis && globalThis.SpeechSynthesisUtterance);
}

let pendingTimer = 0;
// Some browsers drop an utterance that gets garbage-collected while queued.
let current = null;
let followTimer = 0;
const queued = [];

// Voices load asynchronously; asking early makes them ready for the first tap.
if (isSupported()) globalThis.speechSynthesis.getVoices?.();

export function speak(text) {
  if (!text || !isSupported()) return false;
  clearTimeout(followTimer);
  queued.length = 0;

  try {
    const synth = globalThis.speechSynthesis;
    const utterance = new globalThis.SpeechSynthesisUtterance(String(text));
    const voice = pickVoice(synth.getVoices?.());
    if (voice) utterance.voice = voice;
    utterance.lang = voice ? voice.lang.replace('_', '-') : 'en-US';
    utterance.rate = 0.9;
    current = utterance;

    clearTimeout(pendingTimer);
    if (synth.speaking || synth.pending) {
      // Speaking right after cancel() can be swallowed, so wait a moment.
      synth.cancel();
      pendingTimer = setTimeout(() => synth.speak(current), 60);
    } else {
      // Stay synchronous: iOS needs the call inside the user's tap.
      synth.speak(utterance);
    }
    return true;
  } catch {
    return false;
  }
}

// Longer text goes in one sentence at a time: some browsers cut off a long utterance.
export function speakAll(text) {
  const sentences = String(text)
    .replace(/\b(Mr|Ms|Mrs|Dr)\. /g, '$1 ')
    .split('\n')
    .join(' ')
    .match(/[^.!?]+[.!?]*/g) || [String(text)];
  if (!speak(sentences[0])) return false;
  clearTimeout(followTimer);
  followTimer = setTimeout(() => {
    const synth = globalThis.speechSynthesis;
    for (const sentence of sentences.slice(1)) {
      const utterance = new globalThis.SpeechSynthesisUtterance(sentence);
      const voice = pickVoice(synth.getVoices?.());
      if (voice) utterance.voice = voice;
      utterance.lang = voice ? voice.lang.replace('_', '-') : 'en-US';
      utterance.rate = 0.9;
      queued.push(utterance);
      synth.speak(utterance);
    }
  }, 120);
  return true;
}

export function cancelSpeech() {
  clearTimeout(pendingTimer);
  clearTimeout(followTimer);
  if (!isSupported()) return;
  try {
    globalThis.speechSynthesis.cancel();
  } catch {
  }
}

export default { isSupported, speak, cancelSpeech, pickVoice };
