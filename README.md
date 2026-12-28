# Trump Cards

A satirical card game in the browser, for two players (on one device or online) or one player against the computer. It is a web version of the Unity game, with the same rules and cards plus a few cards the Unity game doesn't have. It installs on a phone like a normal app and works without internet.

## Play it on your computer

```
npm start
```

Then open http://localhost:8000. There is nothing to build and nothing to install except Python 3, which runs the small web server. Opening `index.html` directly doesn't work, because browsers block JavaScript modules in local files.

## Online version

https://mazaj75.github.io/TrumpCards/

Every push to `main` runs the tests and then publishes the game there, which takes about a minute (see the **Actions** tab). If a test fails, the old version stays online. Installed apps update themselves the next time they are opened with internet.

## Install it on a phone

- **Android:** open the address in Chrome and tap **Install app** in the game's menu.
- **iPhone:** open the address in Safari, tap Share, then **Add to Home Screen**.

## Online games

One player creates a game and sends the other the link or the 5 character code. There is no game server: the two browsers find each other through the free [PeerJS](https://peerjs.com) server and then talk directly. Both run the same game from the same random numbers and only send their choices, so both need the same version. That also means the game can't stop somebody who cheats with developer tools, so play with friends.

## Change it

| What | Where |
| --- | --- |
| Cards | `js/cards.js`, photos in `img/cards` |
| Abilities, damage, mana prices | `js/battle.js` |
| Buffs | `js/buffs.js` |
| Game modes and score | `js/game.js` |
| Computer player | `js/ai.js` |
| Online connection | `js/net.js` |
| Screens | `js/main.js`, `css/style.css` |
| Fake news | `js/news.js` |

After changing rules run `npm test`. It plays thousands of games and checks that both players win equally often (needs Node.js 20 or newer).

The fonts are Anton and Barlow Condensed, their licences are in `fonts`.
