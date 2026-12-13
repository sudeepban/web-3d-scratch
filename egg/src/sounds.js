/** Egg Run's own sounds, made from the same little synthesiser as Flock & Knock's. */
import { tone, hiss, arp, duck, sfx as base } from '../../src/audio.js';

export const sfx = {
  ...base,
  throw() { tone(260, 900, 0.22, 'sine', 0.3); hiss(0.22, 500, 2600, 1.1); },
  catch(own) { tone(520, 780, 0.09, 'triangle', own ? 0.35 : 0.15); tone(780, 1170, 0.14, 'triangle', own ? 0.35 : 0.15, 0.07); },
  crack(big) { hiss(0.07, 3200, 900, 1.6); tone(big ? 420 : 620, 160, 0.12, 'square', 0.16); },
  smash() { duck(); hiss(0.5, 2600, 200, 2); tone(300, 40, 0.7, 'sawtooth', 0.3); arp(330, [0, -3, -7, -12], 0.2, 0.3); },
  ko(big) { tone(big ? 300 : 520, 90, big ? 0.4 : 0.18, 'triangle', 0.3); hiss(0.14, 1500, 300, 0.7); },
  seed() { tone(1250, 1600, 0.06, 'triangle', 0.14); },
  berry() { arp(660, [0, 5, 9], 0.05, 0.12); },
  steal() { arp(440, [7, 3, 7, 3, 0], 0.07, 0.1); },
  bolt() { hiss(0.3, 5200, 300, 1.8); tone(1600, 60, 0.25, 'sawtooth', 0.2); },
  boom() { duck(); tone(130, 35, 0.4, 'sine', 0.8); hiss(0.35, 900, 120, 1.6); },
  boing() { tone(150, 520, 0.16, 'sine', 0.4); tone(520, 240, 0.14, 'sine', 0.25, 0.15); },
  down() { arp(440, [0, -2, -5, -9], 0.11, 0.2); },
  back() { arp(440, [0, 4, 7, 12], 0.07, 0.16); },
  heal() { arp(523, [0, 7, 12], 0.07, 0.2); },
  pick() { arp(587, [0, 7], 0.06, 0.14); },
  hatch() { duck(); arp(392, [0, 4, 7, 12, 16, 19, 24], 0.09, 0.35); hiss(0.4, 800, 4200, 1); },
  stomp() { duck(); tone(110, 30, 0.35, 'sine', 0.9); hiss(0.25, 700, 120, 1.6); },
  bubble() { tone(300, 900, 0.3, 'sine', 0.3); tone(450, 1350, 0.3, 'sine', 0.2, 0.05); },
  song() { arp(523, [0, 4, 9, 7, 12], 0.1, 0.3); },
  wind() { hiss(0.9, 300, 2400, 1.6); },
  gust() { hiss(2.4, 260, 900, 2); },
};
export const SKILL_SOUND = { guardian: 'bubble', mender: 'heal', stomper: 'stomp', scout: 'wind', catcher: 'throw', singer: 'song' };
