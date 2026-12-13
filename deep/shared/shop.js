// What you can build in the workshop with the metal you find. Everything is for the whole team and lasts until the end
// of the dive. cost: the first time, the second time.
export const SHOP = {
  bell: { icon: '🔔', name: 'Air bell', more: 'Bigger bell', text: 'Catch the air of a volcano and bring it to the submarine', moreText: 'Catches a lot more air', cost: [5, 6] },
  tank: { icon: '🫧', name: 'Bigger tanks', more: 'Even bigger tanks', text: 'Everybody can stay out longer', moreText: 'Everybody can stay out even longer', cost: [4, 7] },
  fins: { icon: '🦶', name: 'Better fins', more: 'Super fins', text: 'Everybody swims faster', moreText: 'Everybody swims even faster', cost: [4, 7] },
  lamp: { icon: '🔦', name: 'Strong lamps', text: 'See much further in the dark', cost: [3] },
};
export const price = (k, up) => (Object.hasOwn(SHOP, k) ? SHOP[k].cost[up[k] || 0] ?? null : null);
// A volcano: quiet, then it rumbles, then it erupts. Seconds.
export const FIRE = { QUIET: 32, RUMBLE: 3, ERUPT: 11, H: 17, W: 2 };
