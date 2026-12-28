// Plays thousands of games computer vs computer. Run with: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { CARDS } from "../js/cards.js";
import { Battle, preFightBonus, other, foreignAidFrom } from "../js/battle.js";
import { Game, dealCard } from "../js/game.js";
import { Computer } from "../js/ai.js";
import { BUFFS } from "../js/buffs.js";

// Repeatable random numbers
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function simulate(mode, games, { mana = true, hard = [null, true, true], hand = mode === "quick" ? 6 : 3 } = {}) {
  const rnd = seeded(7);
  const players = [null, new Computer(hard[1], rnd), new Computer(hard[2], rnd)];
  const stats = { wins: [0, 0, 0], fights: 0, firstWins: 0, longest: 0 };
  for (let g = 0; g < games; g++) {
    const game = new Game({ mode, hand }, CARDS.map((c) => dealCard(c, 60, rnd)), rnd);
    while (game.phase !== "over") {
      if (game.phase === "pick") { game.pick(players[game.turn].pickForHand(game.offer)); continue; }
      for (const p of [1, 2]) preFightBonus(game.hands[p]);
      const a = players[1].pickFighter(game.hands[1], game.hands[2]);
      const b = players[2].pickFighter(game.hands[2], game.hands[1]);
      const battle = new Battle(a, b, { rnd, mana, first: game.first });
      while (players[other(battle.first)].wantsOpeningHeal(battle)) battle.openingHeal();
      let winner = null;
      while (winner === null) {
        if (!battle.startTurn()) continue;
        players[battle.turn].shop(battle);
        winner = battle.attack();
        for (const c of [a, b]) for (const key of ["hp", "power", "mana"]) assert.ok(Number.isInteger(c[key]), `${c.name} ${key} = ${c[key]}`);
      }
      stats.fights++;
      if (winner === battle.first) stats.firstWins++;
      stats.longest = Math.max(stats.longest, battle.round);
      game.finishFight(battle, winner);
    }
    stats.wins[game.winner]++;
  }
  console.log(mode, mana ? "mana" : "no mana", JSON.stringify(stats), `first attacker ${Math.round(100 * stats.firstWins / stats.fights)}%`);
  return stats;
}

for (const mode of ["quick", "draft", "match", "free"]) {
  test(`${mode} is fair and always ends`, () => {
    const s = simulate(mode, 1500);
    const share = s.wins[1] / (s.wins[1] + s.wins[2]);
    assert.ok(share > 0.45 && share < 0.55, `player 1 wins ${share}`);
    assert.ok(s.firstWins / s.fights < 0.58);
    assert.ok(s.longest <= 60);
  });
}

test("works without mana", () => { simulate("quick", 800, { mana: false }); });

test("the hard computer beats the easy one", () => {
  const s = simulate("quick", 600, { hard: [null, true, false] });
  assert.ok(s.wins[1] / 600 > 0.85);
});

test("every card has a photo and an explanation", () => {
  for (const c of CARDS) {
    assert.ok(existsSync(new URL(`../img/cards/${c.img}.webp`, import.meta.url)), c.name);
    assert.ok(c.explain, c.name);
  }
});

test("a locked player loses the turn and can't be locked again right away", () => {
  const [a, b] = [CARDS[3], CARDS[21]].map((c) => dealCard(c, 0));
  a.hp = b.hp = 9999;
  a.mana = b.mana = 500;
  a.name = b.name = "Test";
  const battle = new Battle(a, b, { first: 1 });
  battle.startTurn();
  assert.ok(battle.buy("lock"));
  assert.equal(battle.attack(), null);
  assert.equal(battle.startTurn(), false);
  assert.ok(battle.startTurn());
  assert.equal(battle.whyNot("lock"), "Locked too recently");
});

test("the bank pays triple after two rounds", () => {
  const [a, b] = [CARDS[3], CARDS[21]].map((c) => dealCard(c, 0));
  a.name = b.name = "Test";
  a.hp = b.hp = 9999;
  a.mana = 20;
  const battle = new Battle(a, b, { first: 1 });
  battle.startTurn();
  battle.buy("bank", 20);
  for (let i = 0; i < 4; i++) { battle.attack(); battle.startTurn(); }
  assert.equal(a.mana, 60 + 10);
});

test("the files redact abilities and mana abilities, but not normal attacks", () => {
  const find = (name) => dealCard(CARDS.find((c) => c.name === name), 0);
  const [foe, files] = [find("Pope Francis"), find("Jeffrey Epstein")];
  const always = new Battle(foe, files, { first: 1, rnd: () => 0 });
  always.startTurn();
  assert.equal(always.whyNot("heal"), "Redacted");
  assert.equal(always.attack(), null); // the pope's instant win is blacked out
  assert.ok(files.hp > 0);

  const [foe2, files2] = [find("Pope Francis"), find("Jeffrey Epstein")];
  const never = new Battle(foe2, files2, { first: 1, rnd: () => 0.99 });
  never.startTurn();
  assert.equal(never.whyNot("heal"), null);
  assert.equal(never.attack(), 1);
});

test("switched off buffs are never dealt", () => {
  const names = BUFFS.map((b) => b.name);
  const off = names.filter((n) => n !== "Tea");
  for (let i = 0; i < 300; i++) {
    assert.equal(dealCard(CARDS[0], 100, Math.random, off).buff, "Tea");
    assert.equal(dealCard(CARDS[0], 100, Math.random, names).buff, "");
  }
});

test("the files card is dealt with stats up to 5 higher or lower", () => {
  const card = CARDS.find((c) => c.name === "Jeffrey Epstein");
  const seen = { hp: new Set(), power: new Set(), weight: new Set(), good: new Set(), chaos: new Set(), clumsy: new Set() };
  for (let i = 0; i < 3000; i++) {
    const dealt = dealCard(card, 0);
    for (const key in seen) seen[key].add(dealt[key]);
  }
  for (const key in seen) {
    assert.equal(Math.min(...seen[key]), Math.max(0, card[key] - 5), key);
    assert.equal(Math.max(...seen[key]), card[key] + 5, key);
  }
});

test("Omar gets nothing, a little or a lot of foreign aid, about 20/60/20", () => {
  const find = (n) => dealCard(CARDS.find((c) => c.name === n), 0);
  for (const [name, heal] of [["Rosa Parks", 50], ["Joe Biden", 10], ["Vladimir Putin", 0]]) {
    const [foe, omar] = [find(name), find("Omar")];
    omar.hp = 40;
    const battle = new Battle(foe, omar, { first: 1 });
    battle.startTurn();
    battle.attack();
    assert.equal(battle.lastAid, heal, name);
    assert.equal(omar.hp, 40 + heal - battle.lastDamage, name);
    assert.equal(omar.power, 10, name); // too little HP to get stronger
  }
  const groups = { 0: 0, 10: 0, 50: 0 };
  for (const c of CARDS) if (c.name !== "Omar") groups[foreignAidFrom(c.good)]++;
  assert.deepEqual(groups, { 0: 6, 10: 19, 50: 6 });
});

test("aid from the best cards makes a healthy Omar stronger", () => {
  for (const [name, power] of [["Rosa Parks", 20], ["Greta Thunberg", 10]]) {
    const [foe, omar] = [name, "Omar"].map((n) => dealCard(CARDS.find((c) => c.name === n), 0));
    omar.hp = 100;
    const battle = new Battle(foe, omar, { first: 1 });
    battle.foreignAid(foe, omar);
    assert.equal(omar.power, power, name);
  }
});

test("Bibi defeats Omar instantly, but not other cards", () => {
  const deal = (name) => dealCard(CARDS.find((c) => c.name === name), 0);
  const fight = (name) => {
    const foe = deal(name);
    foe.hp = 9999;
    const battle = new Battle(deal("Bibi"), foe, { first: 1 });
    battle.startTurn();
    return battle.attack();
  };
  assert.equal(fight("Omar"), 1);
  assert.equal(fight("Pig"), null);
});

test("Omar gets 100 HP for every fight he wins", () => {
  const [omar, foe] = ["Omar", "Trump"].map((n) => dealCard(CARDS.find((c) => c.name === n), 0));
  foe.hp = 1;
  const battle = new Battle(omar, foe, { first: 1 });
  battle.startTurn();
  assert.equal(battle.attack(), 1);
  assert.equal(omar.hp, 120);
});
