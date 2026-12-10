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

Scores go to a Google Sheet, and only for players who choose it. On the start screen, ticking **Show my progress on the village score table** puts the player on the table and updates their row as they move between scenes (at most every 20 seconds), marking it finished at the end. Players who don't tick it are offered a button in the credits instead. Nothing is sent otherwise.

Setting it up (about five minutes, once):

1. Create a new Google Sheet, for example "Dolwyddelan scores".
2. In the sheet, choose **Extensions → Apps Script**. Delete what's there, paste in the contents of `leaderboard/Code.gs`, and save.
3. Choose **Deploy → New deployment**. Click the cog next to "Select type" and pick **Web app**. Set **Execute as** to *Me* and **Who has access** to *Anyone*, then **Deploy**. Google will ask you to authorise it; it only needs access to that one sheet.
4. Copy the **Web app URL** (it ends in `/exec`).
5. In `index.html`, find `var SCORES_URL = '';` and paste the address between the quotes.

The first score creates a **Scores** tab with the columns When, Name, Score, Difficulty, Minutes, Hints, Hide, Run, Status, Scene and Language. Each game is one row: Run identifies it, Status is *playing* or *finished*, Scene is where an unfinished player last was, and Language is English or Cymraeg. (After updating `Code.gs`, use **Deploy → Manage deployments → edit → Version: New version** so the live web app picks it up. The address stays the same. An older sheet gains the new column by itself.) The public table shows unfinished games that have gone quiet for a day as *Wandered off*. To take a score off the public table, type anything in its Hide cell, or delete the row.

If you change `Code.gs` later, use **Deploy → Manage deployments → Edit → New version** so the address stays the same.

Scores are worked out in the player's browser, so the table runs on trust. The script refuses blank names, unknown difficulties and impossible scores, and stops names being read as formulas, but someone determined could still post a made-up score. Hide or delete it if so.

## Welsh version

All the wording players see, including words painted on signs in the pictures, is in `lang/strings.csv`: one row per line, with columns English, Welsh, Where (who says it, or where it appears) and Notes. About 1,600 rows.

1. **Translate.** Open `lang/strings.csv` in Google Sheets or Excel and fill in the Welsh column. Leave a row blank to keep the English. Keep anything in `{curly brackets}` exactly as it is (the game fills in the player's name, a score and so on) and keep `<b>` tags around the same words. The Notes column says when a row has these. Text that is already Welsh, such as bilingual signs, can be left blank. Download it again as CSV with the same name.
2. **Check and copy in.** From `tools/i18n`, run `npm install` once, then `node import-welsh.js`. It reports how much is done, and lists any row it left out because a `{placeholder}` or tag was lost (those show in English until fixed). `node import-welsh.js --check` only checks.
3. **Try it.** Open the game with `?lang=cy` on the end of the address. The Cymraeg / English choice then shows on the start screen.
4. **Switch it on for everyone.** Run `node import-welsh.js --ready`. Every player then sees the choice, it is remembered, and the score table records which language each game was played in.

**First draft (December 2026).** The Welsh column holds a complete first draft, written to be checked and corrected by a first-language speaker. Choices made in it:
- North Walian and informal throughout: *chdi/ti*, *rŵan*, *efo*, *isio*, *’dan ni*, *be’*, *Taid/Nain*, and *ti* in the menus and buttons too.
- Names of people and places stay as they are. The Old Fish Inn is *Yr Hen Bysgodyn*; Medium Chris is *Chris Canolig* (Big Chris *Chris Mawr*, Big Truck *Lori Fawr*); Socket Number One is *Soced Rhif Un*.
- Starfish is *seren fôr*, so the star/fish joke works in Welsh too.
- Signs that are bilingual or Welsh already are left blank, and so are GWYDYR HOTEL and HELP, which are the real signs (and CYMORTH does not fit).
- Gethin's poem is rewritten to rhyme in Welsh (*mawr / awr*).

If the game's wording changes later, run `node extract-strings.js` from `tools/i18n`. It rewrites `lang/strings.csv` with the new lines added and keeps every Welsh translation that still matches. Translations whose English has gone are moved to `lang/unused-translations.csv`, so nothing is lost.

To find English that slips past the translation, add `?lang=xx` to the address: every translatable line is shown inside «these marks», so anything without them has been missed.

## Files

- `index.html`: the game.
- `art-test.html`: an early style test of the square.
- `leaderboard/Code.gs`: the Google Apps Script behind the score table.
- `tools/playthrough-test.js`: plays the whole game start to finish in a headless browser (Playwright) to check nothing is broken. Run from the `tools` folder with `node playthrough-test.js`.
- `tools/phone-playthrough-test.js`: the same, on an emulated iPhone held sideways.
- `tools/save-test.js`: checks saving and Continue.
- `lang/strings.csv`: every line in the game, for translating.
- `tools/i18n/extract-strings.js` and `tools/i18n/import-welsh.js`: build the list of lines, and put the Welsh back into the game.
- `tools/score-table-test.js`: checks the score table against a stand-in for Google that runs `leaderboard/Code.gs`. Run from the `tools` folder with `node score-table-test.js`.

## Still to do

- Welsh (North Walian) version: first draft done; needs checking by a first-language speaker.
- Permission from the real villagers who appear as characters before the game goes public.
- Facts to confirm with the village historians.
