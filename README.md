# Depths of Karath

A mobile-first, real-time dungeon crawler. Explore ten procedurally generated floors, fight the Bone Colossus on floor 5, and defeat Karath the Undying on floor 10. Step through the gold portal to descend. Boss floors stay locked until the boss falls.

[Play the published version](https://Ashblake010.github.io/depths-of-karath/)

## How to play

Choose **Classic** for the standard run or **Veteran** for faster pursuit, shorter enemy windups and harder hits. Pick your class to start. Each mode tracks its own fastest clear.

Keep moving while you attack. Hold **Attack** to aim at the nearest foe in reach. A red circle marks where an enemy strike will land. Get outside the circle before its rim fills or dash through the hit. Enemies keep moving even when you stand still.

| Action | Touch | Keyboard |
| --- | --- | --- |
| Move | Drag the left stick | WASD or arrows |
| Attack | Tap or hold Attack | Space |
| Dash | Dash while steering, or use your last direction | Shift |
| Class skill | Skill | Z |
| Quick heal | Green potion button | Q |
| Pause and manage gear | Bag | X or Esc |
| Spend level points | Upgrade | L |
| View explored floor | Tap the minimap | M |
| Enter a nearby Rift | Enter Rift | R |

On a phone, keep holding Attack and slide the same thumb onto Dash or Skill to trigger it. Keep steering with your other thumb. Slide back onto Attack to repeat the gesture.

Every new run starts with a small health potion. Quick heal uses the smallest potion that covers your missing HP, or the largest available if none is enough. It keeps your supplies intact at full health.

Tap or click to select menu options. In the bag, select an item to see its stats, then equip, use or drop it. Walk back over dropped items to pick them up. The top row lets you mute sound effects, resume or save and exit to the title screen.

## Rift Trials

On floors **2, 6 and 9**, look for a violet gate in the starting room. Tap **Enter Rift** nearby or press **R**. Walk past it to skip the trial. The violet diamond on the map marks the way back while the gate is open.

Each trial has three waves. Glowing circles show where enemies will arrive. Keep attacking and moving between waves. The Rift Knight closes each trial with a charge, a fan of shards and a strike aimed at your last position. Below half health, the Knight fires seven shards and the strike covers more ground.

| Floor | Relic | Effect for the rest of the run |
| --- | --- | --- |
| 2 | Ember | Dashing through an enemy deals 65% of your attack, rounded up, once per enemy per dash. |
| 6 | Echo | Landing a finisher cuts 1.25 seconds from your remaining skill cooldown. |
| 9 | Aegis | A violet shield absorbs the next unguarded hit. It recharges after 12 seconds of play. |

Winning returns you to the same spot on the original floor. You keep your health, items and experience. To retreat, open the bag with no item selected and pick **Abandon Rift**. This closes that gate and forfeits its relic. Death still ends the run. Saving inside a trial keeps the current wave and the suspended floor.

## The map and Warden hunts

The map remembers where you’ve been. Walls block sight. Tap an explored path to pin it and follow the gold arrows back. Cyan marks your position, orange marks visible foes, purple marks known loot and gold marks the exit. Portals stay sealed while a floor boss is alive.

On floors 1, 4 and 7, tap the turquoise diamond on the map to track an optional Warden. Only the known part of the route appears. Watch for a fan of shots followed by a ground attack. You can leave without fighting. Skipping a hunt leaves later hunts available.

| Floor | Warden |
| --- | --- |
| 1 | Briar Fang |
| 4 | The Pale Archer |
| 7 | Cinder Maw |

Each Warden you defeat upgrades the Wisp for the rest of that run.

1. The Wisp joins you and fires a bolt alongside your basic attacks, with a 1.75-second cooldown.
2. A perfect dodge also restores up to 5 HP.
3. The Wisp can hit up to three alerted foes at once.

The Wisp needs a clear shot and waits for your attack. Its rank stays with your saved run and resets when you start a new one.

## Finishers and dodges

Land three attacks with less than 1.4 seconds between hits. The two gold marks under your portrait track the chain. When Attack turns gold, the next hit triggers your finisher. The Warrior sweeps all around, the Rogue deals bonus damage through armor, and the Mage chains lightning to up to two more enemies.

Dash in the last 0.21 seconds before an imminent hit to ready a finisher for two seconds. Watch for **PERFECT**.

- Sidestep the solid red lanes when orcs or vampires charge.
- Dashed lines show where shots will travel. Dodge across them or use walls as cover.
- On floor 5, move out of the Colossus's Stomp circle and between the three shots of Bone Volley.
- On floor 10, move into the turquoise center of Dark Nova or escape its outer edge. Then leave each pink curse mark before its ring closes.

## Classes

| Class | Basic attack | Skill | Cooldown |
| --- | --- | --- | --- |
| Warrior | Wide sword sweep | Shieldwall blocks incoming hits for 1.6 seconds | 5 s |
| Rogue | Fast dagger strikes | Smoke Bomb stuns nearby foes and doubles your next hit | 4 s |
| Mage | Ranged bolt | Arcane Burst deals 45+ damage to nearby foes, ignoring armor | 6 s |

You earn three upgrade points per level. Spend them when you have a moment. Opening the bag, map or upgrade menu pauses the action. Switching away from the game also pauses a run.

## Running locally

Open `index.html` in a browser or serve the repository with `python -m http.server 8000`. No build step or external assets are required. Saves use browser local storage. Use the same browser and origin to continue a run. Starting a new class replaces the current save.

Run the simulation tests with Node.js 18 or later.

```sh
node --test tests/realtime.test.cjs
```

For a longer playtest, run the controller with ten seeded starts per class. It knows the floor layout, spends upgrade points, uses skills and picks equipment automatically. Each run reports the seed, class, outcome, floor, level, HP, kills, dashes, simulated seconds, Wisp rank and relic count. Combine the optional flags `no-dash`, `hunt`, `rifts` and `veteran` to compare routes and modes.

```sh
node tests/run-simulation.cjs 10
node tests/run-simulation.cjs 10 no-dash
node tests/run-simulation.cjs 10 hunt veteran rifts
```

Run `node tests/run-simulation.cjs 2000 layouts` to check procedural floors for unreachable exits and items, overlapping enemies, missing Rift gates or Wardens or misplaced bosses.

For the optional browser checks, run `node tests/mobile.cjs` with Playwright and Chromium installed. Set `CHROMIUM_PATH` to use a local Chromium executable. These checks cover touch controls, simultaneous inputs, healing, pins, save and reload, sound settings, Rift entry and retreat, and keyboard focus at four screen sizes.
