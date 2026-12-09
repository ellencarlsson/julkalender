# Walkable Jönköping map (door 17)

> Moved to door 10 on 2026-12-09 (#359): the contents of doors 10 and 17 were swapped, each door keeping its reward. Task keys are now `10-karta…`; the pictures stay in `images/door-17/`.

## Why
Door 17 (Geografi) is replaced by a game: Haris walks around a pixel-art map of Jönköping as a little
character. Later he will walk to places on the map; this first step is only the map and walking.

## What
- New task type `walkmap`: `{ "id", "type": "walkmap", "map": "images/door-17/map.png", "walk": "images/door-17/walk.png", "start": [x, y] }`.
- Area: Stadsparken (west) to Rosenlund (east), Vättern's shore (north) and a bit south along Munksjön.
- The map is pixel art drawn from real OpenStreetMap data, so streets, water and parks sit where they
  really are. A one-off script (`tools/make-walkmap.py`, PIL like the parchment script) turns Overpass
  API data into the map PNG plus a black-and-white walk mask; both are committed, so nothing is fetched
  while playing.
- One map pixel = 1 m (4155 x 3006 px), so buildings are big and streets are wide next to the walker
  (#339, #340). The window fills the door column (76rem wide on a computer) and most of the screen
  height; it shows as many map pixels as fit at 2 screen px each (2.5 on phones), scaled up with
  `image-rendering: pixelated`.
- Free movement; water and buildings block, everything else is walkable. Moving into a wall slides along it, and walking into a slanted wall or a corner glides up to 45° to the side.
- The camera follows the character and shows a section of the map around him, inside the task card.
- Phone: a round joystick in the bottom-right corner of the field. Computer: arrow keys or WASD.
- Character: pixel art seen from above, dark brown hair, black jacket with three white stripes on the
  sleeves, a two-frame walk in four directions. Drawn from a small pixel array in code (no image file).
- The task is not completed by walking; completion comes with the places in a later issue.
- The old door 17 content goes to `content/removed/door-17-geografi.json`.

## Approaches
- Chosen: pixel art generated from OpenStreetMap data, so it looks like a game but matches Jönköping.
- A hand-drawn map looks less like the real city.
- Live map tiles (OpenStreetMap server) look like a map app, not a game, and depend on a server.

## Not now
Places to visit, completing the door, saving the character's position.

## Left to the builder
Exact bounding box, colours, scale and camera size, as long as it reads well on a phone.
