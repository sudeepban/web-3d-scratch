/** Auto-reconnecting WebSocket. The token is kept per device, so closing and reopening the page reclaims the same bird. */
// ?seat=2 lets several players share one browser tab or PC (used for testing).
export const SEAT = new URLSearchParams(location.search).get('seat') || '';
let token = localStorage.getItem('token' + SEAT);
if (!token) {
  token = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
  localStorage.setItem('token' + SEAT, token);
}

export class Net {
  constructor(onMessage, onStatus) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.profile = null;
    this.open();
    setInterval(() => this.send({ t: 'ping' }), 2000); // silence means this device is asleep
    addEventListener('pagehide', () => this.ws.close());
  }
  open() {
    const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`));
    ws.onopen = () => {
      this.onStatus(true);
      if (this.profile) this.send({ t: 'join', token, ...this.profile });
    };
    ws.onmessage = (e) => this.onMessage(JSON.parse(e.data));
    ws.onclose = (e) => {
      if (e.code === 4001) return this.onStatus(false, 'Playing in another tab');
      this.onStatus(false);
      setTimeout(() => this.open(), 900);
    };
  }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  join(profile) { this.profile = profile; this.send({ t: 'join', token, ...profile }); }
}
