// Screens and the flow of the game. Rules live in battle.js, game.js and ai.js.
import { h, $, button, modal, closeModal, modalOpen, segmented, toggle, stepper, pickOne } from "./dom.js";
import { CARDS } from "./cards.js";
import { Battle, COST, OVERTIME, preFightBonus, other } from "./battle.js";
import { Game, dealCard, fixOptions } from "./game.js";
import { Computer } from "./ai.js";
import { BUFFS, describeBuff } from "./buffs.js";
import { cardEl, cardBack, updateCard, showCard } from "./card.js";
import { newsTicker } from "./news.js";
import { play, unlockSound } from "./sound.js";
import { install, isInstalled, onInstallChange } from "./install.js";
import { prefs, save, session, ruleset, activeCards, isComputer, isRemote, manaOn, playerName, gameOptions } from "./prefs.js";
import { Connection, seeded, cleanCode, cleanName } from "./net.js";

const SLOGANS = [
  "Contains one pig.", "Nobody reads the rules. Beautiful rules.", "Banned in zero countries. So far.",
  "The only game with an apple in the cabinet.", "Many people are saying it runs at 60 fps.",
  "Approved by nine out of ten people named Kuba.", "It has a How to Play. We checked."
];
const NO_PEEKING = [
  "No peeking, {0}!", "{0}, look at the wall. It's a great wall.", "{0}, close your eyes. Both of them.",
  "Pick wisely. Or don't. Nobody is judging. ({0} is.)", "Everyone is saying {0} is about to lose."
];
const ENDINGS = [
  "The loser demands a recount.", "The loser says the cards were rigged.", "Biggest crowd ever, period.",
  "Many people are saying it was the best game ever.", "The pig would have done better."
];
const SHOUTS = [
  ["SAD!", "FAKE HIT!", "LOW ENERGY!", "WRONG!"], ["MEH!", "WEAK!", "THAT TICKLES!", "NOT GREAT!"],
  ["BOOM!", "POW!", "HUGE!", "BELIEVE ME!"], ["TREMENDOUS!", "BIGLY!", "YUGE!", "COVFEFE!"]
];
const MODES = [["quick", "QUICK"], ["draft", "DRAFT"], ["match", "MATCH"], ["free", "FREE PICK"]];
const SHOP = [
  ["heal", "Heal 25 HP"], ["power", "+10 damage"], ["weaken", "Weaken by 20%"], ["thorns", "Thorns 25%"],
  ["block", "Block attack"], ["lock", "Mana lock"], ["rob", "Rob the bank"]
];

const app = $("#app");
let game = null;
let fightLog = [];   // [{ title, lines: [{ text, kind }] }]
let notes = [];      // what happened before the next fight
let rnd = Math.random; // online both devices use the same random numbers
let screenId = 0;    // changes with every screen, so old timers and clicks can't touch a new one

const upper = (player) => playerName(player).toUpperCase();
const forever = new Promise(() => {});
const brain = (player) => new Computer(!isComputer(player) || prefs.opponent === 2);

function show(name, background, ...content) {
  screenId++;
  document.body.dataset.bg = background;
  const el = h("main.screen." + name, content);
  app.replaceChildren(el);
  scrollTo(0, 0);
  return el;
}

// Waits, but stands still while a window is open or the app is in the background
async function wait(ms, skip = () => false) {
  const id = screenId;
  for (let left = ms; left > 0 && !skip();) {
    await new Promise((r) => setTimeout(r, 50));
    if (id !== screenId) return forever;
    if (!modalOpen() && !document.hidden) left -= 50;
  }
}

// ---------------------------------------------------------------- main menu

function menu() {
  leaveOnline();
  game = null;
  const cards = [...CARDS].sort(() => Math.random() - 0.5).slice(0, 3);
  const installButton = button("INSTALL APP", install, "blue");
  const updateInstall = () => { installButton.hidden = isInstalled(); };
  updateInstall();
  onInstallChange(updateInstall);

  show("menu", "duel",
    h("div.menu-main",
      h("h1", "TRUMP ", h("br"), "CARDS"),
      h("p.slogan", pickOne(SLOGANS)),
      h("div.menu-buttons",
        button("PLAY", setup, "main"), button("PLAY ONLINE", () => lobby(), "main blue"),
        button("HOW TO PLAY", rules, "dark"), button("SETTINGS", settings, "dark"),
        installButton, quitButton())),
    h("div.fan", { ariaHidden: "true" }, cardEl(cards[0], 1), cardEl(cards[1], 2), cardEl(cards[2], pickOne([1, 2]))),
    newsTicker());
}

// Runs away three times, then goes home and gives up
function quitButton() {
  const taunts = ["NOPE", "TOO SLOW", "NOBODY QUITS"];
  let runs = 0;
  let resting = true; // false while it moves, so sliding under the mouse doesn't count
  const b = button("QUIT", (e) => {
    if (runs <= taunts.length) { if (resting) run(e); return; }
    modal("You can't quit", h("p.big", "You're hired. Congratulations."), {
      onclose: () => { runs = 0; b.textContent = "QUIT"; }
    });
  }, "dark");

  const run = (e) => {
    const home = runs === taunts.length;
    b.textContent = home ? "FINE, QUIT" : taunts[runs];
    runs++;
    resting = false;
    setTimeout(() => { resting = true; }, 250);
    if (home) { b.style.transform = ""; return; }

    const box = b.getBoundingClientRect();
    let x, y;
    do { // somewhere on the screen, but not under the mouse
      x = 12 + Math.random() * (innerWidth - box.width - 24);
      y = 12 + Math.random() * (innerHeight - box.height - 70);
    } while (Math.abs(x + box.width / 2 - e.clientX) < box.width / 2 + 20 && Math.abs(y + box.height / 2 - e.clientY) < box.height / 2 + 20);
    const now = new DOMMatrix(getComputedStyle(b).transform);
    b.style.transform = `translate(${now.e + x - box.left}px, ${now.f + y - box.top}px)`;
  };
  b.classList.add("runaway");
  b.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && resting && runs <= taunts.length) run(e); });
  return b;
}

function rules() {
  const rule = (title, text) => h("p", h("b", title + " "), text);
  modal("How to play", [
    h("p", "Both players send in one card and the two fight until one is out. The winner stays, run out of cards and you lose."),
    rule("Your turn:", "spend mana on whatever you like, then attack. Attacking earns 5 mana. Whoever starts second gets 6 extra and may heal first. The order swaps every fight."),
    rule("Damage:", "70% to 130% of the number on the card, plus the ability."),
    rule("Body slam:", "if your chaos + their clumsy is 100 or more, you also jump on them for 20 to 50 damage, every other turn."),
    rule("Overtime:", `from round ${OVERTIME} every hit gets stronger.`),
    rule("Good-meter:", "if both cards fall together, the better one survives."),
    h("p", "Winners keep half their mana (at least 20) and at least a quarter of their HP. You may always claim you won.")
  ], { buttons: [button("GOT IT", closeModal)], wide: true });
}

// ---------------------------------------------------------------- settings

function settings() {
  const most = Math.max(1, Math.floor(activeCards().length / 2));
  const number = (label, key, options) => stepper(label, prefs[key], options, (v) => save({ [key]: v }));
  const onOff = (label, key) => toggle(label, prefs[key], (v) => save({ [key]: v }));
  const page = h("div");

  const pages = {
    rules: () => [
      number("Cards per hand (Quick)", "quickHand", { min: 1, max: Math.min(12, most) }),
      number("Team size (Draft, Match, Free pick)", "team", { min: 1, max: Math.min(6, most) }),
      number("Cards each in a Match", "deck", { min: 3, max: most }),
      number("Cards on offer in a Draft", "offer", { min: 2, max: 6 }),
      number("New cards (rerolls)", "rerolls", { min: 0, max: 5 }),
      h("div.toggles", onOff("MANA", "mana"), onOff("SOUND", "sound"), onOff("FAST FIGHTS", "fast"))
    ],
    cards: () => [
      h("p.muted.center", "Red cards are in. Grey cards have been fired."),
      toggle("SHOW ABILITIES", prefs.showAbilities, (v) => { save({ showAbilities: v }); open("cards"); }),
      h("div.card-switches" + (prefs.showAbilities ? ".with-abilities" : ""), CARDS.map((card) => {
        const b = button(card.name, () => {
          const fired = prefs.fired.includes(card.name);
          if (!fired && activeCards().length <= 2) return; // both players need a card
          save({ fired: fired ? prefs.fired.filter((n) => n !== card.name) : [...prefs.fired, card.name] });
          draw();
        });
        const draw = () => {
          b.classList.toggle("off", prefs.fired.includes(card.name));
          b.setAttribute("aria-pressed", !prefs.fired.includes(card.name));
        };
        draw();
        return prefs.showAbilities ? h("div", b, h("p", card.explain)) : b;
      }))
    ],
    buffs: () => [
      h("p.muted.center", "Random extras that cards get when they are dealt."),
      toggle("BUFFS", prefs.buffsOn, (v) => { save({ buffsOn: v }); open("buffs"); }),
      prefs.buffsOn && [
        h("div.buff-chance", number("Chance of a buff", "buffs", { min: 10, max: 100, step: 10, unit: "%" })),
        h("div.card-switches.with-abilities", BUFFS.map(({ name }) => {
          const b = button(name, () => {
            const off = prefs.buffsOff.includes(name);
            save({ buffsOff: off ? prefs.buffsOff.filter((n) => n !== name) : [...prefs.buffsOff, name] });
            draw();
          });
          const draw = () => {
            b.classList.toggle("off", prefs.buffsOff.includes(name));
            b.setAttribute("aria-pressed", !prefs.buffsOff.includes(name));
          };
          draw();
          return h("div", b, h("p", describeBuff(name).slice(name.length + 2)));
        }))
      ]
    ]
  };
  const open = (name) => page.replaceChildren(...pages[name]().flat().filter(Boolean));
  open("rules");
  modal("Settings", [segmented("Page", [["rules", "RULES"], ["cards", "CARDS"], ["buffs", "BUFFS"]], "rules", open), page], {
    wide: true,
    onclose: () => { if ($(".setup")) setup(); if ($(".online")) lobby(); }
  });
}

// ---------------------------------------------------------------- before the game

function describeMode() {
  const o = fixOptions(gameOptions(), activeCards().length);
  switch (o.mode) {
    case "quick": return `Everybody gets ${o.hand} random cards and the fights start right away.`;
    case "draft": return `Take turns picking a team of ${o.hand}. Every pick is from ${o.offer} random cards.`;
    case "match": return `Everybody gets ${o.deck} cards and uses them up ${o.hand} at a time over several battles. Most battles won wins.`;
    default: return `Take turns building a team of ${o.hand}. Every card is on offer.`;
  }
}

function setup() {
  const about = h("p.about", describeMode());
  const names = h("div.names");
  const drawNames = () => names.replaceChildren(...[1, 2].map((p) => h("label.p" + p, "P" + p,
    isComputer(p) ? h("strong", upper(p)) : h("input", {
      type: "text", maxLength: 14, value: prefs["name" + p], placeholder: "Player " + p, autocomplete: "off", spellcheck: false,
      oninput: (e) => save({ ["name" + p]: e.target.value })
    }))));
  drawNames();

  show("setup", "duel",
    h("h1.title", "THE BEST CARDS, FOLKS"),
    h("section.window.setup-box",
      segmented("Opponent", [[0, "FRIEND", "blue"], [1, "EASY PC", "blue"], [2, "HARD PC", "blue"]], prefs.opponent, (v) => { save({ opponent: v }); drawNames(); }),
      names,
      segmented("Game mode", MODES, prefs.mode, (v) => { save({ mode: v }); about.textContent = describeMode(); }),
      about,
      segmented("Fights", [[false, "MANUAL FIGHTS"], [true, "AUTO FIGHTS"]], prefs.auto, (v) => save({ auto: v }))),
    h("div.actions.sticky", button("BACK", menu, "dark"), button("SETTINGS", settings, "dark"), button("PLAY", startGame, "main")),
    h("p.hint", "Tap a card to see what it does"),
    h("div.deck", activeCards().map((c) => cardEl(c, 0, () => showCard(c)))));
}

function startGame() {
  const rules = session.online ? session.online.rules : ruleset();
  rnd = session.online ? seeded(rules.seed) : Math.random;
  const cards = CARDS.filter((c) => !rules.fired.includes(c.name));
  game = new Game(rules, cards.map((c) => dealCard(c, rules.buffs, rnd, rules.buffsOff)), rnd);
  fightLog = [];
  notes = [];
  nextStep();
}

async function nextStep() {
  while (game.phase === "pick") await pickForHand();
  for (const p of [1, 2]) {
    const note = preFightBonus(game.hands[p]);
    if (note) notes.push(note);
  }
  const [card1, card2] = await chooseFighters();
  fight(card1, card2);
}

// ---------------------------------------------------------------- online

const SITE = location.origin + location.pathname;
const send = (message) => session.online?.net.send(message);

function leaveOnline() {
  session.online?.net.leave();
  session.online = null;
  netStatus("");
}

function netStatus(text) {
  $(".net-status")?.remove();
  if (text) document.body.append(h("div.net-status", { role: "status" }, text));
}

const ENDED = {
  nocode: ["No such game", "Check the code, or ask your friend for a new one. The game has to stay open on their screen."],
  full: ["Too late", "Somebody else is already playing this game."],
  version: ["Different versions", "One of you has an older version of the game. Both close it completely, open it again and try once more."],
  failed: ["Can't connect", "Try again. If it keeps failing, one of you should switch between wifi and mobile data."],
  lost: ["Connection lost", "The other player didn't come back."],
  mismatch: ["Something went wrong", "The two games don't match anymore. Start a new one."]
};

function onlineEnded(reason) {
  const { names, me } = session.online;
  const [title, text] = ENDED[reason] || [`${names[other(me)]} left`, "That means you win. Many people are saying it."];
  netStatus("");
  if (game?.phase === "over") { // the result stays on the screen
    modal(title, h("p.big", reason === "left" ? "No rematch, then." : text));
    return;
  }
  const again = !game;
  session.online.net.leave();
  screenId++; // stops everything that still waits
  modal(title, h("p.big", text), { onclose: () => { if (again) lobby(); else menu(); }, buttons: [button("OK", closeModal)] });
}

function mismatch() {
  if (!session.online) return forever;
  session.online.net.leave();
  onlineEnded("mismatch");
  return forever;
}

// Create a game or join one
function lobby(code = "") {
  leaveOnline();
  game = null;
  const about = h("p.about", describeMode());
  const input = h("input", { type: "text", value: code, placeholder: "CODE", ariaLabel: "Code of the game", autocomplete: "off", spellcheck: false,
    oninput: () => { input.value = cleanCode(input.value); },
    onkeydown: (e) => { if (e.key === "Enter") join(input.value); } });
  input.setAttribute("autocapitalize", "characters");
  const create = h("section.window",
    h("h2", "NEW GAME"),
    segmented("Game mode", MODES, prefs.mode, (v) => { save({ mode: v }); about.textContent = describeMode(); }),
    about, button("CREATE GAME", createGame, "main"));
  const enter = h("section.window.p2", h("h2", "JOIN A FRIEND"), h("div.join", input, button("JOIN", () => join(input.value), "main blue")));

  show("online", "duel",
    h("h1.title", "PLAY ONLINE"),
    h("section.window.names", h("label.p1", "YOU", h("input", {
      type: "text", maxLength: 14, value: prefs.name1, placeholder: "Your name", autocomplete: "off", spellcheck: false,
      oninput: (e) => save({ name1: e.target.value }) }))),
    code ? [enter, create] : [create, enter],
    h("div.actions", button("BACK", menu, "dark"), button("SETTINGS", settings, "dark")));
}

function connection(me) {
  const names = [null, "Player 1", "Player 2"];
  names[me] = cleanName(prefs.name1, "Player " + me);
  const net = new Connection(names[me], {
    ready: (name) => { names[other(me)] = cleanName(name, "Player " + other(me)); play("win"); newOnlineGame(); },
    status: netStatus,
    end: onlineEnded
  });
  session.online = { me, names, net, rules: null };
  return net;
}

function waitingRoom(...content) {
  return show("pass", "duel", h("section.window", content, h("div.actions", button("CANCEL", () => lobby(), "dark"))), newsTicker());
}

async function createGame() {
  const net = connection(1);
  waitingRoom(h("h2", "ONE MOMENT"), h("p.big", "Building the game. It's going to be huge."));
  let code;
  try { code = await net.host(); } catch { net.finish("failed"); return; }
  if (net.closed || net.started) return;
  const link = `${SITE}#join=${code}`;
  const share = button("SEND LINK", async () => {
    try {
      if (navigator.share) { await navigator.share({ title: "Trump Cards", text: `Play Trump Cards with me. Code: ${code}`, url: link }); return; }
      await navigator.clipboard.writeText(link);
      share.textContent = "LINK COPIED";
    } catch (e) {
      if (e.name !== "AbortError") modal("The link", h("p.big.link", link));
    }
  }, "main");
  waitingRoom(h("h2", "YOUR CODE"), h("p.code", code), share,
    h("p.big", "Waiting for the other player..."), h("p.muted", "Come back here after you send it. The game starts on its own."));
}

async function join(text) {
  const code = cleanCode(text);
  if (code.length < 5) { modal("The code", h("p.big", "The code has 5 letters or numbers.")); return; }
  const net = connection(2);
  waitingRoom(h("h2", "CONNECTING"), h("p.code", code), h("p.big", "Calling the other player..."));
  try { await net.join(code); } catch { net.finish("failed"); }
}

// The host sends the rules and the seed, the guest waits for them
async function newOnlineGame() {
  const online = session.online;
  if (online.me === 1) {
    online.rules = { ...ruleset(), seed: crypto.getRandomValues(new Uint32Array(1))[0] };
    send({ start: online.rules });
  } else {
    const rules = checkRules((await online.net.next()).start);
    if (!rules) { mismatch(); return; }
    online.rules = rules;
  }
  if (session.online === online) startGame();
}

// Never trust what comes over the internet
function checkRules(rules) {
  if (!rules || !MODES.some(([m]) => m === rules.mode)) return null;
  const number = (value) => Math.trunc(Number(value)) || 0;
  const known = (list, all) => Array.isArray(list) ? all.map((x) => x.name).filter((name) => list.includes(name)) : [];
  const fired = known(rules.fired, CARDS);
  if (CARDS.length - fired.length < 2) return null;
  return { mode: rules.mode, hand: number(rules.hand), deck: number(rules.deck), offer: number(rules.offer), rerolls: number(rules.rerolls),
    buffs: number(rules.buffs), seed: number(rules.seed), mana: rules.mana === true, fired, buffsOff: known(rules.buffsOff, BUFFS) };
}

async function rematch(controls) {
  const online = session.online;
  if (!online || online.net.closed) { lobby(); return; }
  controls.replaceChildren(h("p.big", `Waiting for ${playerName(other(online.me))}...`), button("MAIN MENU", menu, "dark"));
  send({ again: true });
  const answer = await online.net.next();
  if (session.online !== online) return;
  if (!answer.again) { mismatch(); return; }
  game = null;
  newOnlineGame();
}

// ---------------------------------------------------------------- picking cards

const quitGame = () => button("✕", () => modal("Leave the game?", h("p.big", "This game will be lost. Sad!"), {
  buttons: [button("STAY", closeModal, "dark"), button("LEAVE", () => { closeModal(); menu(); })]
}), "dark quit");

// Cards to choose from: the first tap selects, the button confirms
function chooser(cards, player, label, onchoose) {
  let selected = null;
  const info = h("p.info", "Tap a card to see its ability.");
  const confirm = button(label, () => { if (selected) onchoose(selected); }, "main");
  if (player === 2) confirm.classList.add("blue");
  confirm.disabled = true;
  const list = h("div.choices", { style: { "--count": cards.length } });
  for (const card of cards) {
    const el = cardEl(card, player, () => {
      if (selected === card) { showCard(card, player); return; }
      play("card");
      selected = card;
      for (const c of list.children) c.classList.toggle("selected", c === el);
      info.replaceChildren(h("b", card.name + ": "), card.explain, card.buff ? h("span.muted", " " + describeBuff(card.buff)) : "");
      confirm.disabled = false;
    });
    list.append(el);
  }
  if (cards.length > 6) list.classList.add("many");
  return { list, info, confirm };
}

async function pickForHand() {
  const player = game.turn;
  const computer = isComputer(player);
  const watching = computer || isRemote(player);
  const { mode, hand } = game.options;
  const subtitle = mode === "match" ? `Battle ${game.battle + 1} of ${game.battles}, score ${game.score[1]} : ${game.score[2]}. Cards you use now are gone for the next battle.`
    : mode === "free" ? "Every card is on offer." : "What you leave goes back in the deck.";

  const picked = await new Promise((resolve) => {
    const { list, info, confirm } = chooser(game.offer, 0, "TAKE THIS CARD", resolve);
    const squads = h("div.squads", [1, 2].map((p) => h("div.squad.p" + p,
      h("h3", `${upper(p)}: ${game.hands[p].length}/${hand}`),
      h("div", game.hands[p].map((c) => cardEl(c, p, () => showCard(c, p)))))));
    const reroll = mode === "draft" && game.rerolls[player] > 0
      && button(`NEW CARDS (${game.rerolls[player]})`, () => resolve(null), "dark");
    show("pick", player === 1 ? "red" : "blue",
      h("header.window.head", h("h2.p" + player, watching ? `${upper(player)} IS PICKING...` : `${upper(player)}, PICK ${game.left} MORE`), h("p", subtitle), quitGame()),
      list, !watching && h("div.window.bar", info, h("div.actions", reroll, confirm)), squads);
    if (watching) list.inert = true;
    if (isRemote(player)) {
      session.online.net.next().then(({ pick }) => {
        if (pick !== -1 && !game.offer[pick]) return mismatch();
        resolve(pick === -1 ? null : game.offer[pick]);
      });
    }
    if (computer) {
      wait(prefs.fast ? 300 : 900).then(() => resolve(brain(player).pickForHand(game.offer)));
    }
  });
  play("card");
  if (!watching) send({ pick: picked ? game.offer.indexOf(picked) : -1 });
  if (picked) game.pick(picked);
  else game.rerollOffer();
}

async function chooseFighters() {
  if (!session.online) return [await chooseFighter(1), await chooseFighter(2)];
  const { me } = session.online;
  const foe = other(me);
  const inOrder = (mine, theirs) => me === 1 ? [mine, theirs] : [theirs, mine];

  // New hands come from the same pile, so while they are allowed player 1 has to go first
  if (game.canRerollHand(1) || game.canRerollHand(2)) {
    if (me === 1) {
      const mine = await chooseFighter(1);
      waitForFighter(mine);
      return [mine, await remoteFighter(2)];
    }
    waitForFighter();
    const theirs = await remoteFighter(1);
    return [theirs, await chooseFighter(2)];
  }
  let done = false;
  const theirs = remoteFighter(foe).then((card) => { done = true; return card; });
  const mine = await chooseFighter(me);
  await new Promise((r) => setTimeout(r)); // their choice may already be here
  if (!done) waitForFighter(mine);
  return inOrder(mine, await theirs);
}

async function remoteFighter(player) {
  const hand = () => game.hands[player];
  if (hand().length === 1) return hand()[0];
  for (;;) {
    const { fighter, reroll } = await session.online.net.next();
    if (reroll) { game.rerollHand(player); continue; }
    return hand()[fighter] || mismatch();
  }
}

function waitForFighter(mine) {
  const { me } = session.online;
  show("pick", me === 1 ? "red" : "blue",
    h("header.window.head", h("h2.p" + other(me), `${upper(other(me))} IS PICKING...`), h("p", mine ? `You are sending in ${mine.name}.` : "Then it's your turn. These are your cards."), quitGame()),
    h("div.choices" + (game.hands[me].length > 6 ? ".many" : ""), { style: { "--count": game.hands[me].length } }, game.hands[me].map((c) => {
      const el = cardEl(c, me, () => showCard(c, me));
      if (c === mine) el.classList.add("selected");
      return el;
    })));
}

async function chooseFighter(player) {
  const hand = () => game.hands[player];
  const foe = other(player);
  const enemies = game.hands[foe];
  if (isComputer(player)) return brain(player).pickFighter(hand(), enemies);
  if (hand().length === 1) return hand()[0];
  if (!isComputer(foe) && !session.online) await passTheDevice(player);

  for (;;) {
    const card = await new Promise((resolve) => {
      const { list, info, confirm } = chooser(hand(), player, "SEND IN", resolve);
      const reroll = game.canRerollHand(player) && button(`NEW CARDS (${game.rerolls[player]})`, () => resolve(null), "dark");
      show("pick", player === 1 ? "red" : "blue",
        h("header.window.head", h("h2.p" + player, `${upper(player)}, PICK YOUR FIGHTER`), h("p", `${playerName(game.first)} attacks first.`), quitGame()),
        h("div.enemy", { ariaLabel: `${playerName(foe)} has ${enemies.length} cards` }, enemies.map((_, i) => cardBack(foe, i))),
        list, h("div.window.bar", info, h("div.actions", reroll, confirm)));
    });
    play("card");
    send(card ? { fighter: hand().indexOf(card) } : { reroll: true });
    if (card) return card;
    game.rerollHand(player);
  }
}

// So the other player doesn't see the cards
function passTheDevice(player) {
  const foe = other(player);
  return new Promise((resolve) => show("pass", player === 1 ? "red" : "blue",
    h("section.window",
      h("h2.p" + player, upper(player)),
      h("p.big", `You have ${game.hands[player].length}, ${playerName(foe)} has ${game.hands[foe].length}`),
      h("p.muted", pickOne(NO_PEEKING).replace("{0}", playerName(foe))),
      h("div.actions", fightLog.length > 0 && button("LOG", showLog, "dark"), button("SHOW MY CARDS", resolve, player === 2 ? "main blue" : "main"))),
    newsTicker()));
}

// ---------------------------------------------------------------- fight

const logLine = (text, kind = "") => fightLog.at(-1).lines.push({ text, kind });

function showLog() {
  const list = h("div.log", fightLog.map((f) => h("section", h("h3", f.title), f.lines.map((l) => h("p", { className: l.kind }, l.text)))));
  modal("Fight log", list, { wide: true });
  list.parentElement.scrollTop = list.parentElement.scrollHeight;
}

async function fight(card1, card2) {
  const id = screenId + 1;
  const cards = [null, card1, card2];
  const battle = new Battle(card1, card2, { rnd, mana: manaOn(), first: game.first });

  fightLog.push({ title: `Fight ${fightLog.length + 1}: ${playerName(1)} - ${card1.name} (${card1.hp} HP) vs ${playerName(2)} - ${card2.name} (${card2.hp} HP)`, lines: [] });
  for (const c of [card1, card2]) if (c.buff) logLine(`${c.name} has ${describeBuff(c.buff)}`);
  notes.forEach((n) => logLine(n));
  notes = [];
  logLine(`${playerName(battle.first)} attacks first`);

  // One side of the arena: name, card, health bar and mana
  const sides = [null, 1, 2].map((p) => {
    if (!p) return null;
    const card = cardEl(cards[p], p, () => showCard(cards[p], p));
    const fill = h("i");
    const mana = h("span.mana");
    const spot = h("div.spot", card);
    return { max: cards[p].hp, card, spot, fill, mana, el: h(`section.side.p${p}`, h("h2", upper(p)), spot, h("div.hp-bar", fill), mana) };
  });
  const title = h("h2");
  const text = h("div.happened");
  const controls = h("div.controls");
  let wake = () => {}; // called when something the fight waits for has changed
  const mode = button("", () => { save({ auto: !prefs.auto }); drawMode(); wake(); }, "dark");
  const drawMode = () => { mode.textContent = prefs.auto ? "FIGHT: AUTO" : "FIGHT: MANUAL"; };
  drawMode();
  const tools = h("div.tools", mode, button("LOG", showLog, "dark"), quitGame());

  show("fight", "duel", newsTicker(card1.name, card2.name),
    h("div.arena", sides[1].el, sides[2].el, tools, h("section.window.panel", title, text, controls)));

  const refresh = () => [1, 2].forEach((p) => {
    const s = sides[p];
    s.max = Math.max(s.max, cards[p].hp);
    updateCard(s.card);
    s.fill.style.width = 100 * Math.max(0, cards[p].hp) / s.max + "%";
    s.mana.textContent = manaOn() ? `MANA ${cards[p].mana}` : "";
  });
  const heading = (t, player) => { title.replaceChildren(h("span", t)); title.className = "p" + player; };
  const say = (lines) => text.replaceChildren(...lines.map((l) => h("p", l)));
  const automatic = (p) => prefs.auto || isComputer(p);

  // Auto: a short pause. Manual: until NEXT is tapped.
  const pause = async () => {
    if (session.online) return wait(prefs.fast ? 700 : 1700);
    if (!prefs.auto) {
      await new Promise((resolve) => {
        wake = () => { if (prefs.auto) resolve(); };
        controls.replaceChildren(button("NEXT", resolve, "main"));
        controls.firstChild.focus({ preventScroll: true });
      });
      wake = () => {};
      controls.replaceChildren();
      return;
    }
    await wait(prefs.fast ? 450 : 1500, () => !prefs.auto);
    if (!prefs.auto) await pause();
  };

  refresh();
  heading(`${upper(battle.first)} STARTS`, battle.first);

  // Whoever attacks second may heal first
  const second = other(battle.first);
  if (manaOn() && isRemote(second)) {
    say([`${playerName(second)} may heal before the fight...`]);
    const heals = Math.trunc(Number((await session.online.net.next()).heals)) || 0;
    if (id !== screenId) return;
    let healed = 0;
    for (; healed < heals && battle.canOpeningHeal(); healed++) battle.openingHeal();
    if (healed) logLine(`${cards[second].name} buys +${healed * 25} HP before the fight`);
    say([healed ? `${cards[second].name} heals ${healed * 25} HP before the fight` : `${playerName(second)} is ready`]);
    refresh();
    await pause();
  } else if (manaOn() && !automatic(second)) {
    send({ heals: await openingHeal() });
  } else {
    let healed = 0;
    while (brain(second).wantsOpeningHeal(battle)) { battle.openingHeal(); healed += 25; }
    if (healed) {
      say([`${cards[second].name} heals ${healed} HP before the fight`]);
      logLine(`${cards[second].name} heals ${healed} HP before the fight`);
    }
    if (manaOn()) send({ heals: healed / 25 });
    refresh();
    await pause();
  }

  let winner = null;
  while (winner === null) {
    const player = battle.turn;
    const round = battle.round;
    const plays = battle.startTurn();
    refresh();
    if (plays) {
      const state = [round, ...[card1, card2].flatMap((c) => [c.hp, c.power, c.mana])].join();
      if (isRemote(player)) {
        if (manaOn() && !(await remoteTurn(player, state))) return mismatch();
      } else {
        const bought = recordPurchases();
        if (automatic(player)) brain(player).shop(battle);
        else if (manaOn()) await shop(player);
        if (manaOn()) send({ bought, state });
      }
      if (id !== screenId) return;
      winner = battle.attack();
      animate(player);
    }
    if (id !== screenId) return;
    heading(`${round >= OVERTIME ? "OVERTIME" : "ROUND"} ${round}`, player);
    say(battle.log);
    refresh();
    logLine(`Round ${round}, ${playerName(player)}`, "round");
    battle.log.forEach((l) => logLine(l));
    logLine(`HP: ${card1.name} ${Math.max(0, card1.hp)}, ${card2.name} ${Math.max(0, card2.hp)}`, "muted");
    if (winner === null) await pause();
  }
  finish();

  // Notes everything that is bought in this turn, so it can be sent
  function recordPurchases() {
    const bought = [];
    delete battle.buy;
    const buy = battle.buy.bind(battle);
    battle.buy = (item, deposit) => {
      const done = buy(item, deposit);
      if (done) bought.push([item, deposit || 0]);
      return done;
    };
    return bought;
  }

  // Repeats what the other player bought. False when the two games don't match.
  async function remoteTurn(player, state) {
    heading(`${upper(player)}'S TURN`, player);
    say([...battle.log, "Thinking..."]);
    const turn = await session.online.net.next();
    if (id !== screenId) return forever;
    if (turn.state !== state || !Array.isArray(turn.bought)) return false;
    delete battle.buy;
    return turn.bought.every((entry) => {
      const [item, deposit] = Array.isArray(entry) ? entry : [];
      return Object.hasOwn(COST, item) && battle.buy(item, Math.trunc(Number(deposit)) || 0);
    });
  }

  function finish() {
    const lost = game.finishFight(battle, winner);
    play("ko");
    for (const p of [1, 2]) {
      if (p === winner) { sides[p].card.classList.add("winner"); continue; }
      sides[p].card.classList.add("loser");
      sides[p].spot.append(h("div.stamp", "YOU'RE FIRED"));
    }
    const result = winner ? `${cards[winner].name.toUpperCase()} WINS` : "DRAW";
    heading(result, winner || 1);
    logLine("Result: " + result, "p" + (winner || 1));
    const extra = [];
    if (lost.length) {
      extra.push("The crash also took out " + lost.join(" and "));
      logLine(extra[0]);
    }
    mode.hidden = true;
    if (game.phase === "over") { end(extra); return; }
    const nextBattle = game.phase === "pick";
    extra.push(nextBattle ? `Battle ${game.battle} is over. Score ${game.score[1]} : ${game.score[2]}` : `Cards left: ${game.hands[1].length} vs ${game.hands[2].length}`);
    say([...battle.log, ...extra]);
    controls.replaceChildren(button(nextBattle ? "NEXT BATTLE" : "NEXT FIGHT", nextStep, "main"));
  }

  function end(extra) {
    const lines = [...extra];
    if (game.battles > 1) lines.push(`Final score ${game.score[1]} : ${game.score[2]}.`);
    else if (game.winner) lines.push("Still standing: " + game.hands[game.winner].map((c) => c.name).join(", "));
    lines.push(pickOne(ENDINGS));
    if (isComputer(2)) {
      if (game.winner === 1) save({ won: prefs.won + 1 });
      if (game.winner === 2) save({ lost: prefs.lost + 1 });
      lines.push(`You against the computer: ${prefs.won} won, ${prefs.lost} lost.`);
    }
    play("win");
    heading(game.winner ? `${upper(game.winner)} WINS BIGLY` : "A DRAW! EVERYBODY LOSES!", game.winner || 1);
    say([...battle.log, ...lines]);
    controls.replaceChildren(h("div.actions", button("MAIN MENU", menu, "dark"),
      session.online ? button("REMATCH", () => rematch(controls), "main") : button("PLAY AGAIN", setup, "main")));
  }

  function openingHeal() {
    return new Promise((resolve) => {
      const card = cards[second];
      let heals = 0;
      const done = () => { wake = () => {}; text.replaceChildren(); controls.replaceChildren(); resolve(heals); };
      wake = () => { if (prefs.auto) done(); };
      const draw = () => {
        heading(`${upper(second)}: ${card.mana} MANA`, second);
        say([`${playerName(battle.first)} attacks first, so you got 6 extra mana and may heal.`]);
        const heal = shopButton("Heal 25 HP", COST.heal, () => {
          battle.openingHeal();
          heals++;
          logLine(`${card.name} buys +25 HP before the fight`);
          play("buy");
          refresh();
          draw();
        });
        heal.disabled = !battle.canOpeningHeal();
        controls.replaceChildren(h("div.shop", heal), button("START THE FIGHT", done, second === 2 ? "main blue" : "main"));
      };
      draw();
    });
  }

  // Resolves when the player attacks or switches to auto
  function shop(player) {
    return new Promise((resolve) => {
      const card = cards[player];
      let deposit = 10;
      const done = () => { wake = () => {}; controls.replaceChildren(); resolve(); };
      wake = () => { if (prefs.auto) done(); };
      const buy = (item) => { if (battle.buy(item, deposit)) play("buy"); refresh(); draw(); };
      const draw = () => {
        const banked = battle.banked(player);
        heading(`${upper(player)}: ${card.mana} MANA`, player);
        say([...battle.log, `Round ${battle.round}. ` + (banked ? `In the bank: ${banked}, pays back triple.` : "Spend it, bank it or save it.")]);
        const items = SHOP.map(([item, label]) => {
          const why = battle.whyNot(item);
          if (why === "Redacted") return blackout(label);
          const b = why && !why.startsWith("Needs") ? button(why, () => {}, "dark item") : shopButton(label, COST[item], () => buy(item));
          b.disabled = !!why;
          return b;
        });
        deposit = Math.max(1, Math.min(deposit, card.mana));
        const change = (by) => () => { deposit = Math.max(1, Math.min(card.mana, deposit + by)); draw(); };
        const less = button("−", change(-5), "dark");
        const more = button("+", change(5), "dark");
        less.ariaLabel = "Bank less";
        more.ariaLabel = "Bank more";
        const bank = [less, button(`Bank ${deposit}`, () => buy("bank"), "dark"), more];
        const noBank = battle.whyNot("bank");
        bank.forEach((b) => { b.disabled = !!noBank; });
        controls.replaceChildren(h("div.shop", items, noBank === "Redacted" ? blackout("Bank mana") : h("div.bank", bank)),
          h("p.muted.small", "Yellow is the price. The bank pays 3x after two rounds, unless you get robbed."),
          button("ATTACK", done, player === 2 ? "main blue" : "main"));
      };
      draw();
    });
  }

  function animate(player) {
    const { lastDamage: damage, lastHeal: heal, lastAid: aid } = battle;
    const kill = damage >= 1000;
    const from = sides[player];
    const to = sides[other(player)];
    restart(from.card, player === 1 ? "lunge-right" : "lunge-left");
    if (heal) pop(from.spot, h("div.heal", { className: "heal" + (heal < 0 ? " hurt" : "") }, (heal > 0 ? "+" : "") + heal));
    if (aid) pop(to.spot, h("div.heal", "+" + aid));
    if (damage > 0) {
      restart(to.card, "shake");
      pop(to.spot, h("img.slash", { src: `img/slash-${player}.webp`, alt: "", style: { "--size": Math.min(1.35, 0.75 + damage / 180) } }));
      if (damage >= 60) navigator.vibrate?.(60);
    }
    const level = damage <= 0 ? 0 : damage < 40 ? 1 : damage < 75 ? 2 : 3;
    pop(to.spot, h("div.damage", h("b", kill ? "K.O." : damage <= 0 ? "0" : "-" + damage), pickOne(SHOUTS[level])));
    play(damage <= 0 ? "miss" : damage < 60 ? "hit" : "bighit");
  }
}

// A mana ability that the files have blacked out
function blackout(label) {
  return h("button.btn.item.paper", { type: "button", disabled: true, ariaLabel: "Redacted" }, h("span.redacted", label));
}

function shopButton(label, price, onclick) {
  return button([label, h("b", String(price))], onclick, "dark item");
}

function restart(el, animation) {
  el.classList.remove("lunge-left", "lunge-right", "shake");
  void el.offsetWidth;
  el.classList.add(animation);
}

function pop(parent, el) {
  parent.append(el);
  setTimeout(() => el.remove(), 1100);
}

// ---------------------------------------------------------------- app things

// The phone's back button closes a window, then asks before leaving a game
const invite = () => cleanCode((location.hash.match(/^#join=(\w+)$/) || ["", ""])[1]);
const firstInvite = invite();
history.replaceState("base", "", location.pathname);
history.pushState("app", "");
addEventListener("popstate", () => {
  if (invite()) return; // an invite link was opened, see hashchange
  if (!closeModal()) {
    if ($(".menu")) { history.back(); return; }
    if (game && game.phase !== "over") $(".quit")?.click();
    if (!modalOpen()) menu();
  }
  history.pushState("app", "");
});

addEventListener("hashchange", () => {
  const code = invite();
  if (!code) return;
  history.replaceState("app", "", location.pathname);
  if (!game && !session.online) lobby(code);
});

addEventListener("pointerdown", unlockSound);
addEventListener("keydown", unlockSound);
document.addEventListener("contextmenu", (e) => { if (e.target.closest(".card")) e.preventDefault(); });

if ("serviceWorker" in navigator) {
  // A new version was just installed: show it right away, unless somebody is in the middle of something
  const updating = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (updating && $(".menu") && !modalOpen()) location.reload();
  });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
}

if (firstInvite) lobby(firstInvite);
else menu();
