# AVG Foundry Battle Guide

One page, `index.html`, in 13 languages. GitHub Pages serves the `main` branch at
https://codexomega404.github.io/avg-foundry-battle-guide/, so a push to `main` goes live.

- Rosters and power: `LEGIONS`. Battle date: `brandTitle` and `findNameSubtitle` in each language of `I18N`.
- Pre-battle checklist (city buffs and pet buffs): `PREP_I18N` holds every text, `PREP_IMAGES` the icons.
  Ticks stay on the player's device and clear 12 hours after the last one.
- In-game chat messages: at most 500 characters and 10 line breaks, and only emojis the game supports.
- Scroll only `#scrollViewport`. `scrollIntoView` would also move the Google Site around the page.
