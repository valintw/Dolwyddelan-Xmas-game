# Dolwyddelan Christmas Adventure

A point-and-click Christmas adventure set in Dolwyddelan, made for the village website. Work in progress.

On Christmas Eve, a few pints of Will's cider send you back through time, to a Dolwyddelan that never grew because Gethin Jones's viaduct was never finished. Put history right, bring the village back, and get the star on the tree so Siôn Corn can find you.

## Playing it

Open `index.html` in a browser. Everything (art, music, sound effects) is in that one file; there is nothing to install.

- Tap the ground to walk, or tap something to go and look, talk or pick it up.
- Tap an item in your pocket, then tap what to use it on. Drinks are drunk.
- **Map** gets you about. On Medium and Hard, the goal and **Hint** appear only once you've been stuck for a while.
- Your progress saves in the browser, and finished scores can go on the village score table.

## What's in it

- Eras: Christmas Eve today, the village that never was, the 1870s (Gethin Jones and the Old Fish Inn), opening day at the station in 1879, the 1930s (Socket No. 1), and Boxing Day.
- Scenes: the square and Y Gwydyr, the school and Ali's kitchen, St Gwyddelan's inside and out, the war memorial garden, the station, the meadow, the castle, the viaduct works and the Old Fish Inn.
- Mini-games: the crocodile game, the steampunk pike comeback duel, and the dash for the rail replacement bus.
- Music generated live per location and era, sound effects, and silent-film title cards in the Victorian scenes.

## Score table

Finished games can post their score to a Google Sheet. Posting is optional: the credits offer a button, and nothing is sent unless the player presses it.

Setting it up (about five minutes, once):

1. Create a new Google Sheet, for example "Dolwyddelan scores".
2. In the sheet, choose **Extensions → Apps Script**. Delete what's there, paste in the contents of `leaderboard/Code.gs`, and save.
3. Choose **Deploy → New deployment**. Click the cog next to "Select type" and pick **Web app**. Set **Execute as** to *Me* and **Who has access** to *Anyone*, then **Deploy**. Google will ask you to authorise it; it only needs access to that one sheet.
4. Copy the **Web app URL** (it ends in `/exec`).
5. In `index.html`, find `var SCORES_URL = '';` and paste the address between the quotes.

The first score creates a **Scores** tab with the columns When, Name, Score, Difficulty, Minutes, Hints and Hide. To take a score off the public table, type anything in its Hide cell, or delete the row.

If you change `Code.gs` later, use **Deploy → Manage deployments → Edit → New version** so the address stays the same.

Scores are worked out in the player's browser, so the table runs on trust. The script refuses blank names, unknown difficulties and impossible scores, and stops names being read as formulas, but someone determined could still post a made-up score. Hide or delete it if so.

## Files

- `index.html`: the game.
- `art-test.html`: an early style test of the square.
- `leaderboard/Code.gs`: the Google Apps Script behind the score table.
- `tools/playthrough-test.js`: plays the whole game start to finish in a headless browser (Playwright) to check nothing is broken. Run from the `tools` folder with `node playthrough-test.js`.
- `tools/phone-playthrough-test.js`: the same, on an emulated iPhone held sideways.
- `tools/save-test.js`: checks saving and Continue.
- `tools/score-table-test.js`: checks the score table against a stand-in for Google that runs `leaderboard/Code.gs`. Run from the `tools` folder with `node score-table-test.js`.

## Still to do

- Welsh (North Walian) version, checked by a first-language speaker.
- Permission from the real villagers who appear as characters before the game goes public.
- Facts to confirm with the village historians.
