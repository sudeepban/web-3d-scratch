/** Auto-reconnecting WebSocket. The server talks 20 to 30 times a second, so silence means the Wi-Fi is stuck: after SLOW
 * seconds the game is told (`slow`), after DEAD seconds we stop waiting for the old connection and open a new one. The token is kept per device, so closing and reopening the page reclaims the same bird. */
// ?seat=2 lets several players share one browser tab or PC (used for testing).
export const SEAT = new URLSearchParams(location.search).get('seat') || '';
let token = localStorage.getItem('token' + SEAT);
if (!token) {
  token = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
  localStorage.setItem('token' + SEAT, token);
}

// Which build this page is. The server compares it with its own, because a page that stayed open during an update shows broken menus.
const file = (q, k) => document.querySelector(q)?.[k].match(/assets\/([^/]+)$/)?.[1];
const VERSION = [file('script[type=module][src]', 'src'), file('link[rel=stylesheet][href]', 'href')].filter(Boolean).join('+');

/** Fetch the page again, but never in a loop. */
export function renew(wait = 15000) {
  if (Date.now() - (Number(sessionStorage.getItem('renewed' + SEAT)) || 0) < wait) return;
  sessionStorage.setItem('renewed' + SEAT, Date.now()); location.reload();
}

const SLOW = 0.5, DEAD = 3, LOOK = 100;

export class Net {
  constructor(onMessage, onStatus) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.profile = null;
    this.quiet = 0; // seconds without a word, counted only while this page is awake
    this.slow = false;
    this.onSlow = null;
    let last = performance.now();
    setInterval(() => {
      const now = performance.now(), dt = Math.min((now - last) / 1000, 0.3); last = now;
      if (document.hidden) { this.quiet = 0; return; }
      this.quiet += dt;
      if (this.quiet > SLOW && !this.slow && this.ws.readyState === 1) { this.slow = true; this.onSlow?.(true); }
      if (this.quiet > DEAD) this.reopen();
    }, LOOK);
    this.open();
    setInterval(() => { if (!document.hidden) this.send({ t: 'ping' }); }, 2000); // silence means this device is asleep
    addEventListener('pagehide', () => this.ws.close());
  }
  /** Walk away from a stuck connection. Closing it properly could take the browser a minute. */
  reopen() {
    const old = this.ws;
    old.onopen = old.onmessage = old.onclose = null;
    try { old.close(); } catch { /* already gone */ }
    this.onStatus(false);
    this.open();
  }
  open() {
    this.quiet = 0;
    const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?v=${encodeURIComponent(VERSION)}`));
    ws.onopen = () => {
      this.onStatus(true);
      if (this.profile && !document.hidden) this.send({ t: 'join', token, ...this.profile });
    };
    ws.onmessage = (e) => {
      this.quiet = 0;
      if (this.slow) { this.slow = false; this.onSlow?.(false); }
      const m = JSON.parse(e.data);
      if (m.t !== 'old') return this.onMessage(m);
      this.old = true; renew(); // the game was updated
    };
    ws.onclose = (e) => {
      this.quiet = -1e9; // nothing to wait for until the next try
      if (e.code === 4001) return this.onStatus(false, this.old ? 'There is a new version. Tap to get it' : 'Playing in another tab. Tap to play here');
      this.onStatus(false);
      setTimeout(() => this.open(), 600);
    };
  }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  join(profile) { this.profile = profile; this.send({ t: 'join', token, ...profile }); }
}
