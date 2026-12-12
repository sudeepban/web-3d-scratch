// One surprise per round, from the second round on. `tune` overrides movement constants, so the
// server and the client's prediction must both use it (see stepBody).
export const TWISTS = {
  eruption: { name: 'Eruption!', text: 'The vent blows twice as often' },
  gold: { name: 'Gold rush!', text: 'Big crystals everywhere' },
  turbo: { name: 'Turbo dash!', text: 'Dash recharges in half the time', tune: { DASH_CD: 0.6 } },
  mega: { name: 'Mega knock!', text: 'Hits send birds flying' },
  isles: { name: 'Treasure isles!', text: 'Ride the gold pads to find piles of gold' },
  ice: { name: 'Slippery ice!', text: 'Everything slides', tune: { ACCEL: 11 } },
};
