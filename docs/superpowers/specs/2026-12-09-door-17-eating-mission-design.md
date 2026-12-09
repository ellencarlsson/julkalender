# Door 17 eating mission

> Moved to door 10 on 2026-12-09 (#359): the contents of doors 10 and 17 were swapped, each door keeping its reward. Task keys are now `10-karta…`; the pictures stay in `images/door-17/`.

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

## Step 2 (#344): Ellen, chokladbollar and hints
- More place kinds: `pickup` (Sturegatan 4B: a "Knacka på" button, or Space/E, picks Ellen up there, #352) and `treat` (Annie
  Johanssons hembageri: "eat" takes a chokladboll). Places may have a `hint` text.
- Before Ellen is picked up nothing can be eaten or taken ("Du kan inte börja äta förrän du har
  plockat upp någon."). Ellen (blond hair, beige jacket, #351) appears at her door and walks 14 m behind
  Haris along his trail, waiting while he has not walked that far.
- Sturegatan 4B and Annie each give one chokladboll: saved as `foundChokladbollar` keys
  (`17-karta|sturegatan`), counted into the hint balance next to side quests. "Rensa lucka" gives them
  back, and now also forgets the eaten places.
- The calendar's standard chokladboll hint (quiz-hint.js, given live steps, #346) sells one hint per chokladboll (saved with `useHint`
  as `17-karta|hint-<place>`): Sturegatan 4B first while Ellen is not along, then untaken places in
  content order (food, then the treat), ICA last. Bought hints stay listed in the panel.

## Approaches
- Chosen: places in the door content and the rules in a small pure module beside the walkable map,
  so positions and messages can change with an upload.
- A general quest engine for all doors is more than this one door needs.

## Places
Tortellini, Sichuan, Annie Johanssons and ICA come from OpenStreetMap. Mexik (Södra Strandgatan 7),
Rotisserie (Södra Strandgatan 25D), Sora Sushi (Östra Torpagatan), Lasarettsgatan 12, Slottsgatan
39M and Sturegatan 4B have no house numbers in OpenStreetMap; they are estimated along their streets
(numbers counted from the end nearest the centre, about 18 m per number pair).

## Mission order (#347)
1. Pick up Ellen, 2. eat at every food place (Annie's treat opens at the same time), 3. dessert at ICA.
A place that is not open yet acts as if nothing were there ("Här finns inget att äta."). The nearest
place of all decides (#349), so standing outside a locked ICA never eats at Sichuan 20 m away.

## Remembered position (#350)
Haris's position is saved as `<taskKey>|position` (one "x,y" row) in the crossword map whenever he
stops walking, when the tab is hidden and when the door is left. Opening the map again puts him back
there if the spot is still walkable, with Ellen just behind him once she is picked up. A door reset
clears it.

## Return Ellen and the shop-window finale (#353)
New order: knock to pick up Ellen, every restaurant, dessert at ICA, walk Ellen back to her door
("Lämna tillbaka Ellen" button or Space/E; saved as `<pickup id>|back`, after which she is gone),
and last the shop-window chokladboll at Annie Johanssons, which completes the level. The shop window
is locked until Ellen is home. Once Haris is 70 m from her door the treat's `reminder` shows (once per
visit). Hints follow the same order.

## Standing still to eat, milestone messages (#355)
- No eat button. Two seconds standing still on one spot outside a place eats there (or says why not);
  the spot where the map opened never counts until Haris has walked. Ellen's door keeps its button.
- The hunger bar shows only once Ellen is picked up.
- Every message is kept in a list under the map, oldest first and the newest in bold, rebuilt from the
  saved steps (`storyLog`). The task's `milestones` ({ pickup, food, dessert, return }) add texts
  after picking Ellen up, the last restaurant, the dessert and walking her home. This replaces the
  treat's `reminder` from #353.
