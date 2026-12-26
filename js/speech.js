export function isSupported() {
  return Boolean(globalThis.speechSynthesis && globalThis.SpeechSynthesisUtterance);
}

export function speak(text) {
  if (!text || !isSupported()) return false;

  try {
    const synth = globalThis.speechSynthesis;
    if (typeof synth.cancel === 'function') synth.cancel();
    const utterance = new globalThis.SpeechSynthesisUtterance(String(text));
    utterance.lang = 'en-US';
    utterance.rate = 0.9;
    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function cancelSpeech() {
  if (!isSupported()) return;
  try {
    globalThis.speechSynthesis.cancel();
  } catch {
  }
}

export default { isSupported, speak, cancelSpeech };
