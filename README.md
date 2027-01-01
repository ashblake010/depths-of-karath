# Depths of Karath

A mobile-first, real-time dungeon crawler. Explore ten procedurally generated floors, fight the Bone Colossus on floor 5, and defeat Karath the Undying on floor 10. Step onto the gold stairs to descend. Boss floors stay locked until the boss falls.

[Play the published version](https://Ashblake010.github.io/depths-of-karath/)

## How to play

Keep moving while you attack. Hold **Attack** to aim at the nearest foe in reach. A red circle marks where an enemy strike will land. Get outside the circle before its rim fills or dash through the hit. Enemies keep moving even when you stand still.

| Action | Touch | Keyboard |
| --- | --- | --- |
| Move | Drag the left stick | WASD or arrows |
| Attack | Tap or hold Attack | Space |
| Dash | Dash while steering, or use your last direction | Shift |
| Class skill | Skill | Z |
| Pause and manage gear | Bag | X or Esc |
| Spend level points | Upgrade | L |
| View explored floor | Tap the minimap | M |

Tap or click to select menu options. In the bag, select an item to see its stats, then equip, use or drop it. Walk back over dropped items to pick them up. In the map, cyan marks your position, orange marks enemies and gold marks the exit.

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
