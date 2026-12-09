# Door 17 eating mission

## Why
Haris walks the Jönköping map (see 2026-12-09-jonkoping-walk-map-design.md) to the places he and
Ellen eat at, filling a hunger bar. There are no markers: he finds the places himself.

## Step 1 (#343): hunger bar and eating
- `walkmap` tasks may have `places: [{ id, kind: "food" | "dessert", x, y, message }]` in map pixels.
- Hunger bar ("Mättnad") on top of the map, starting at 0%. Each food place adds an equal share of
  99%; the dessert (ICA Klostergatan) can only be eaten once every food place is eaten, fills the bar
  to 100% and completes the task.
- Eat with Space or E on a computer, the round "Ät" button bottom-left on phones (joystick is
  bottom-right). Eating counts at the nearest place within 35 m (positions are estimated, and some
  places sit 15-20 m apart). Messages: the place's own text, or "Här finns inget att äta.",
  "Du har redan ätit här.", "Du är inte mätt nog för efterrätt än."
- Eaten place ids are saved with `progress.saveCrossword(key, ids)`.
- P on a computer toggles the map position, so estimated places can be checked and adjusted.
- Haris starts at Slottsgatan 39M, which is also a food place ("mmm köttbullar").

## Step 2 (later issue)
Ellen at Sturegatan 4B unlocks eating and follows Haris; chokladbollar from Sturegatan 4B and Annie
Johanssons hembageri; state-dependent hints for one chokladboll.

## Approaches
- Chosen: places in the door content and the rules in a small pure module beside the walkable map,
  so positions and messages can change with an upload.
- A general quest engine for all doors is more than this one door needs.

## Places
Tortellini, Sichuan, Annie Johanssons and ICA come from OpenStreetMap. Mexik (Södra Strandgatan 7),
Rotisserie (Södra Strandgatan 25D), Sora Sushi (Östra Torpagatan), Lasarettsgatan 12, Slottsgatan
39M and Sturegatan 4B have no house numbers in OpenStreetMap; they are estimated along their streets
(numbers counted from the end nearest the centre, about 18 m per number pair).
