/** The Bird's caption and voice. Speech uses the device's own text-to-speech, so player names never leave the house. */
import { isMuted, quiet, sfx } from './audio.js';

const synth = window.speechSynthesis, box = document.getElementById('caster'), words = document.getElementById('casterText');
let on = false, hideT, said; // `said` is kept so the browser cannot drop an utterance halfway through
function pickVoice() {
  const own = (synth?.getVoices() || []).filter((v) => v.localService && /^en/i.test(v.lang));
  return own.find((v) => /en[-_](GB|AU)/i.test(v.lang)) || own.find((v) => v.default) || own[0];
}
/** Can this device speak right now? Browsers only allow it after a first tap. */
export const canTalk = () => !isMuted() && !document.hidden && !!navigator.userActivation?.hasBeenActive && !!pickVoice();
let awake = false;
/** iPhones and iPads only let a page speak later if it first spoke during a tap. Call this from a tap. */
export function wakeVoice() { if (awake || !synth || isMuted()) return; awake = true; if (synth.speaking) return; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); }
export function setVoice(v) { on = v; if (!on) hush(); }
export function hush() { synth?.cancel(); quiet(false); }
export function hideBird() { clearTimeout(hideT); box.hidden = true; hush(); }

export function say({ text, hype, cut, ms }) {
  words.textContent = text;
  box.hidden = false; box.classList.toggle('hype', !!hype);
  box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
  clearTimeout(hideT); hideT = setTimeout(() => { box.hidden = true; }, ms + 500);
  if (!on || isMuted() || !synth) return;
  if (cut || synth.pending) synth.cancel();
  if (hype) sfx.squawk();
  const u = (said = new SpeechSynthesisUtterance(text.replace(/\p{Extended_Pictographic}|‍|️/gu, '')));
  u.voice = pickVoice(); u.lang = u.voice?.lang || 'en-GB';
  u.pitch = hype ? 1.75 : 1.5; u.rate = hype ? 1.25 : 1.12;
  u.onstart = () => quiet(true);
  u.onend = u.onerror = () => { if (said === u) quiet(false); };
  setTimeout(() => on && said === u && synth.speak(u), cut ? 70 : 0); // Chrome ignores speech started in the same moment as a cancel
}
