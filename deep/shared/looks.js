// How a diver can look; the same list on every device and on the server.
/** Skin tones, from light to dark. */
export const SKINS = ['#ffe3c8', '#ffd9b0', '#f0bf8f', '#dca06d', '#c08350', '#9c6238', '#77462a', '#54301f'];
/** The same text means the same looks. */
export const looksOf = (s) => `${s.color}|${s.hat}|${s.suit}|${s.skin}`;
