// The whole game around the fights: dealing, drafting, battles and score.
import { startMana, other } from "./battle.js";
import { maybeBuff } from "./buffs.js";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// A fresh copy of a card, ready to be dealt. Fights change its numbers.
export function dealCard(card, buffChance, rnd = Math.random, buffsOff = []) {
  const copy = { ...card, armor: 0, buff: "" };
  for (const tag of card.tags) copy[tag] = true;
  if (card.wobble) {
    for (const key of ["hp", "power", "weight", "good", "chaos", "clumsy"]) {
      copy[key] = Math.max(0, copy[key] + Math.floor(rnd() * (2 * card.wobble + 1)) - card.wobble);
    }
  }
  copy.mana = startMana(copy);
  maybeBuff(copy, buffChance, rnd, buffsOff);
  return copy;
}

export function fixOptions({ mode = "quick", hand = 6, deck = 9, offer = 4, rerolls = 2 }, available) {
  const max = Math.max(1, Math.floor(available / 2));
  hand = clamp(hand, 1, max);
  return { mode, hand, deck: clamp(deck, hand, max), offer: clamp(offer, 2, 6), rerolls: clamp(rerolls, 0, 5) };
}

// phase: "pick" (building hands), "fight" or "over"
export class Game {
  constructor(options, cards, rnd = Math.random) {
    this.options = fixOptions(options, cards.length);
    this.rnd = rnd;
    this.pool = [...cards];
    this.hands = [null, [], []];
    this.reserve = [null, [], []];
    this.score = [0, 0, 0];
    this.battle = 0;
    this.fights = 0;
    this.winner = 0;
    this.target = this.options.hand;
    this.first = rnd() < 0.5 ? 1 : 2; // who attacks first in the next fight
    this.turn = this.first;           // who picks a card
    const { mode, rerolls } = this.options;
    const r = mode === "quick" || mode === "draft" ? rerolls : 0;
    this.rerolls = [0, r, r];

    if (mode === "quick") {
      for (const p of [1, 2]) this.hands[p] = this.draw(this.pool, this.target);
      this.startBattle();
    } else if (mode === "match") {
      for (const p of [1, 2]) this.reserve[p] = this.draw(this.pool, this.options.deck);
      this.startPicking();
    } else {
      this.phase = "pick";
      this.newOffer();
    }
  }

  get battles() { return this.options.mode === "match" ? Math.ceil(this.options.deck / this.options.hand) : 1; }
  get offer() { return this.options.mode === "match" ? this.reserve[this.turn] : this.offered; }
  get left() { return this.target - this.hands[this.turn].length; }

  draw(cards, count) {
    const drawn = [];
    while (drawn.length < count && cards.length) drawn.push(cards.splice(Math.floor(this.rnd() * cards.length), 1)[0]);
    return drawn;
  }

  pick(card) {
    if (this.phase !== "pick" || !this.offer.includes(card)) return;
    const me = this.turn;
    const foe = other(me);
    this.hands[me].push(card);

    if (this.options.mode === "match") {
      // The whole hand is picked at once
      this.reserve[me] = this.reserve[me].filter((c) => c !== card);
      if (this.hands[me].length < this.target) return;
      if (this.hands[foe].length < this.target) this.turn = foe;
      else this.startBattle();
      return;
    }

    this.pool = this.pool.filter((c) => c !== card);
    if (this.hands[me].length === this.target && this.hands[foe].length === this.target) {
      this.startBattle();
      return;
    }
    if (this.hands[foe].length < this.target) this.turn = foe;
    this.newOffer();
  }

  rerollOffer() {
    if (this.rerolls[this.turn] <= 0) return;
    this.rerolls[this.turn]--;
    this.newOffer();
  }

  canRerollHand(player) { return this.options.mode === "quick" && this.fights === 0 && this.rerolls[player] > 0; }

  rerollHand(player) {
    if (!this.canRerollHand(player)) return;
    this.rerolls[player]--;
    this.pool.push(...this.hands[player]);
    this.hands[player] = this.draw(this.pool, this.target);
  }

  // Removes the losers and moves on. Returns the names of cards lost in Amelia's crash.
  finishFight(battle, winner) {
    const victims = [];
    for (const p of [1, 2]) if (winner !== p) this.hands[p] = this.hands[p].filter((c) => c !== battle.cards[p]);
    if (battle.crashed) {
      const foe = battle.cards[1].name === "Amelia Earhart" ? 2 : 1;
      const possible = this.hands[foe].filter((c) => c !== battle.cards[foe]);
      for (const victim of this.draw(possible, 2)) {
        this.hands[foe] = this.hands[foe].filter((c) => c !== victim);
        victims.push(victim.name);
      }
    }
    this.fights++;
    this.first = other(this.first);

    const empty1 = !this.hands[1].length;
    const empty2 = !this.hands[2].length;
    if (!empty1 && !empty2) return victims;
    if (empty1 && empty2) {
      this.score[1] += 0.5;
      this.score[2] += 0.5;
    } else {
      this.score[empty1 ? 2 : 1]++;
    }

    const decided = Math.max(this.score[1], this.score[2]) > this.battles / 2;
    if (this.options.mode === "match" && !decided && this.battle < this.battles) {
      this.startPicking();
    } else {
      this.winner = this.score[1] > this.score[2] ? 1 : this.score[2] > this.score[1] ? 2 : 0;
      this.phase = "over";
    }
    return victims;
  }

  startPicking() {
    this.hands = [null, [], []];
    this.target = Math.min(this.options.hand, this.reserve[1].length);
    this.turn = this.first;
    this.phase = "pick";
  }

  startBattle() {
    this.battle++;
    this.phase = "fight";
  }

  newOffer() {
    this.offered = this.options.mode === "free" ? [...this.pool] : this.draw([...this.pool], this.options.offer);
  }
}
