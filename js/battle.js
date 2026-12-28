// Rules of a fight between two cards. No drawing here, so the rules can be tested on their own.
// Players take turns: startTurn(), buy anything, attack(). Players are numbered 1 and 2.
export const INSTAKILL = 100000;
export const OVERTIME = 10; // from this round every hit gets stronger
export const HEAL = 25;
export const COST = { heal: 5, power: 8, weaken: 10, thorns: 10, rob: 15, block: 25, lock: 64, bank: 1 };

export const WIN_AID = 100; // HP that Omar gets for every fight he wins
// Foreign aid by the opponent's good-meter: about 20% of cards give nothing, 60% a little and 20% a lot
export const foreignAidFrom = (good) => good >= GREAT ? 50 : good >= 2 ? 10 : 0;
const GREAT = 90;
const AID_POWER_HP = 100; // with at least this much HP, aid from the best cards also makes Omar stronger
export const REDACT = 0.5; // chance that the files black something out, rolled every turn
const FILES = "Jeffrey Epstein";
// Cards whose ability works while they attack or while they are attacked. The rest have nothing to redact.
const NO_ATTACK_ABILITY = ["Rishi Sunak", "Chuck Norris", "Jablko", "Rey Koranteng", "Katy Perry", "Saddam Hussein", "Omar"];
const DEFENCE_ABILITY = ["Katy Perry", "Saddam Hussein", "Sean Combs (Diddy)", "Amelia Earhart", "Omar"];

const MAX_ROUNDS = 60;
const SECOND_PLAYER_MANA = 6;
const ATTACK_MANA = 5;
const BANK_ROUNDS = 2;
const STRENGTHS = [["very weak", 0.7], ["weak", 0.85], ["normal", 1], ["strong", 1.15], ["very strong", 1.3]];

export const other = (player) => 3 - player;

export function startMana(card) {
  const mana = 1.5 * (0.05 * card.power + 0.2 * card.good + 0.05 * card.chaos + 0.1 * card.clumsy);
  return Math.trunc(Math.min(45, Math.max(10, mana)));
}

// Attacker's chaos + defender's clumsy of at least 100: the attacker jumps on them.
export function canBodySlam(attacker, defender) {
  return attacker.name !== FILES && defender.name !== "Chuck Norris" && attacker.chaos + defender.clumsy >= 100;
}

export function bodySlamDamage(attacker, defender) {
  return Math.min(50, 20 + Math.max(0, attacker.weight - defender.weight));
}

// Rishi Sunak helps his wife before every fight if they are in the same hand.
export function preFightBonus(hand) {
  const wife = hand.find((c) => c.name === "Akshata Murty");
  if (!wife || wife.hp >= 250 || !hand.some((c) => c.name === "Rishi Sunak")) return null;
  const before = wife.hp;
  wife.hp = Math.min(250, wife.hp + 100);
  return `Rishi Sunak helped his wife: Akshata Murty +${wife.hp - before} HP`;
}

export class Battle {
  constructor(card1, card2, { rnd = Math.random, mana = true, first = 1 } = {}) {
    this.cards = [null, card1, card2];
    this.rnd = rnd;
    this.manaOn = mana;
    this.first = first;
    this.turn = first;
    this.round = 1;
    this.log = [];        // what happened in the last turn
    this.lastDamage = 0;
    this.lastHeal = 0;
    this.lastAid = 0;       // what the defender healed before the last attack
    this.startHp = [0, card1.hp, card2.hp];
    this.slamCooldown = [0, 0, 0];
    this.block = [false, false, false];
    this.thorns = [false, false, false];
    this.locked = [false, false, false];
    this.immune = [0, 0, 0]; // turns until the player can be locked again
    this.bank = [null, [], []];
    this.hiding = false;     // Saddam is hiding
    this.hidingRounds = 0;
    this.invaded = false;    // Putin has already invaded
    this.crashed = false;    // Amelia has flown away
    this.files = [0, 1, 2].find((p) => p && this.cards[p].name === FILES) || 0; // whose opponent gets redacted
    this.redactedAbility = false;       // the opponent's ability does nothing this turn
    this.redactedItems = new Set();     // what the opponent can't buy this turn
    if (mana) this.cards[other(first)].mana += SECOND_PLAYER_MANA;
  }

  // true with a chance of 1 in n
  oneIn(n) { return Math.floor(this.rnd() * n) === 0; }

  overtime() { return this.round < OVERTIME ? 1 : 1 + 0.25 * (this.round - OVERTIME + 1); }

  // Returns false when the player is mana locked and loses the whole turn.
  startTurn() {
    const player = this.turn;
    this.log = [];
    this.lastDamage = this.lastHeal = this.lastAid = 0;
    if (this.round === OVERTIME && player === this.first) this.log.push("OVERTIME! From now on every hit is stronger");
    if (this.locked[player]) {
      this.locked[player] = false;
      this.immune[player] = 2;
      this.log.push(`${this.cards[player].name} is mana locked and loses the turn`);
      this.nextPlayer();
      return false;
    }
    if (this.immune[player] > 0) this.immune[player]--;
    this.payBank(player);
    this.redact(player);
    return true;
  }

  redact(player) {
    this.redactedAbility = false;
    this.redactedItems.clear();
    if (!this.files) return;
    const victim = this.cards[other(this.files)];
    const attacking = player !== this.files;
    const hasAbility = attacking ? !NO_ATTACK_ABILITY.includes(victim.name) : DEFENCE_ABILITY.includes(victim.name);
    if (hasAbility && !this.hiding && this.rnd() < REDACT) {
      this.redactedAbility = true;
      this.log.push(`${this.cards[this.files].name} redacted the ability of ${victim.name}`);
    }
    if (attacking && this.manaOn) for (const item of Object.keys(COST)) if (this.rnd() < REDACT) this.redactedItems.add(item);
  }

  // The card's own ability can be blacked out by the files
  works(card) { return !(this.redactedAbility && card === this.cards[other(this.files)]); }

  nextPlayer() {
    this.turn = other(this.turn);
    if (this.turn === this.first) this.round++;
  }

  // Attack of the player on turn. Returns null while the fight goes on, else the winner (1, 2, or 0 for a draw).
  attack() {
    const player = this.turn;
    const attacker = this.cards[player];
    const defender = this.cards[other(player)];
    if (this.manaOn) attacker.mana += ATTACK_MANA;
    if (this.slamCooldown[player] > 0) this.slamCooldown[player]--;

    this.foreignAid(attacker, defender);
    const before = attacker.hp;
    if (this.block[other(player)]) {
      this.block[other(player)] = false;
      this.log.push(`${defender.name} blocked the attack`);
    } else {
      this.lastDamage = this.damage(attacker, defender, player);
      if (this.lastDamage === INSTAKILL) this.log.push(`${attacker.name} instantly defeats ${defender.name}`);
    }
    this.lastHeal = attacker.hp - before;
    defender.hp -= this.lastDamage;

    const winner = this.checkWinner();
    if (winner) {
      const card = this.cards[winner];
      card.mana = Math.max(20, Math.trunc(card.mana / 2));
      card.hp = Math.max(card.hp, 1, Math.trunc(this.startHp[winner] / 4));
      if (card.name === "Omar") {
        card.hp += WIN_AID;
        this.log.push(`Omar won, so more foreign aid arrives: +${WIN_AID} HP`);
      }
    } else if (winner === null) {
      this.nextPlayer();
    }
    return winner;
  }

  // Omar is healed right before every attack against him
  foreignAid(attacker, defender) {
    if (defender.name !== "Omar" || !this.works(defender)) return;
    this.lastAid = foreignAidFrom(attacker.good);
    if (!this.lastAid) return;
    defender.hp += this.lastAid;
    const stronger = attacker.good >= GREAT && defender.hp >= AID_POWER_HP;
    if (stronger) defender.power += 10;
    this.log.push(`Foreign aid from ${attacker.name}: Omar gains ${this.lastAid} HP${stronger ? " and +10 damage" : ""}`);
  }

  damage(attacker, defender, player) {
    const bonus = this.ability(attacker, defender);

    if (this.hiding) {
      if (attacker.name === "Saddam Hussein") {
        if (++this.hidingRounds >= 5) {
          this.log.push("Saddam Hussein went out of hiding");
          this.stopHiding();
        }
        this.log.push("Saddam Hussein sent people to attack: 15 damage");
        return 15;
      }
      if (defender.name === "Saddam Hussein") {
        if (this.oneIn(10)) {
          this.log.push("Saddam Hussein got found!");
          this.stopHiding();
          return INSTAKILL;
        }
        this.log.push("Saddam Hussein was not found");
        return 0;
      }
    }
    if (bonus === INSTAKILL) return INSTAKILL;

    const amelia = [attacker, defender].find((c) => c.name === "Amelia Earhart" && this.works(c));
    if (amelia && this.oneIn(26)) {
      this.crashed = true;
      amelia.hp = 0;
      this.log.push("Amelia Earhart flew away and disappeared");
      return 0;
    }
    if ([attacker, defender].some((c) => c.name === "Sean Combs (Diddy)" && this.works(c)) && this.oneIn(3)) {
      this.log.push(`Diddy slipped: ${attacker.name} does no damage`);
      return 0;
    }
    if (attacker.name === "Chuck Norris" && defender.name === "Jablko" && this.oneIn(2)) {
      this.log.push("Chuck Norris got concussed by an apple");
      return 0;
    }
    if (attacker.name === "Joe Biden" && this.works(attacker) && this.oneIn(2)) {
      attacker.hp += 40;
      this.log.push("Joe Biden forgot to attack and got ice cream: +40 HP");
      return 0;
    }
    if (defender.name === "Katy Perry" && this.works(defender) && !this.oneIn(4)) {
      this.log.push(`Katy Perry is in space: ${attacker.name} misses`);
      return 0;
    }

    const [label, strength] = STRENGTHS[Math.floor(this.rnd() * STRENGTHS.length)];
    const base = Math.trunc(attacker.power * strength * this.overtime());
    const slam = this.bodySlam(attacker, defender, player);
    const total = Math.max(0, base + bonus - defender.armor) + slam;
    const sign = (n) => (n > 0 ? "+" : "") + n;
    const details = [`${label} attack`];
    if (bonus) details.push(`ability ${sign(bonus)}`);
    if (defender.armor) details.push(`${defender.buff} ${sign(-defender.armor)}`);
    if (slam) details.push(`body slam +${slam}`);
    this.log.push(`${attacker.name} hits for ${total} (${details.join(", ")})`);

    if (this.thorns[other(player)]) {
      this.thorns[other(player)] = false;
      const back = Math.trunc(base / 4);
      attacker.hp -= back;
      this.log.push(`Thorns: ${attacker.name} takes ${back} damage back`);
    }
    return total;
  }

  stopHiding() {
    this.hiding = false;
    this.hidingRounds = 0;
  }

  // Extra damage from the attacker's ability, or INSTAKILL.
  ability(attacker, defender) {
    const say = (text) => this.log.push(text);
    const kill = (text) => { say(text); return INSTAKILL; };

    if (defender.name === "Saddam Hussein" && this.works(defender) && !this.hiding && this.oneIn(5)) {
      say("Saddam Hussein went into hiding");
      this.hiding = true;
    }
    if (defender.name === "Bashar al-Assad" && attacker.leader && this.oneIn(2)) return kill("Bashar al-Assad got overthrown");
    if (defender.name === "Rey Koranteng" && attacker.rude) {
      attacker.rude = false;
      say(`Rey Koranteng taught ${attacker.name} some manners`);
    }

    if (!this.works(attacker)) return 0;
    switch (attacker.name) {
      case "Pope Leo XIV":
        return defender.rude ? kill("Pope Leo XIV summoned the Chicago Bean") : 0;
      case "Rosa Parks":
        return defender.rude && this.oneIn(3) ? kill(`Rosa Parks sat down. ${defender.name} told her to move and was shamed out of the game`) : 0;
      case "Marie Curie":
        attacker.hp -= 40;
        say("Marie Curie irradiated everybody: -40 HP for her too");
        return 40;
      case "Trump":
        return defender.chinese ? 80 : defender.american ? 0 : 40;
      case "JD Vance":
        return defender.name.startsWith("Pope ") ? kill("JD Vance visited the pope") : 0;
      case "Pope Francis":
        return defender.good < 20 ? kill("Pope Francis doesn't have to be here with you") : 0;
      case "Pig":
        if (defender.name === "Jablko") return kill("Pig ate the apple");
        return defender.american ? 10 : 0;
      case "Emanuel Macron":
        return 20;
      case "Karoline Leavitt":
        return 30;
      case "Elon Musk":
        if (!defender.american) return 0;
        attacker.hp += 10;
        say("Elon Musk cut the opponent's water and electricity (for efficiency): +10 HP");
        return 20;
      case "Xi Jinping":
        return defender.employee ? 50 : 0;
      case "Greta Thunberg": {
        const before = defender.power;
        defender.power = Math.trunc(before * 0.8);
        say(`Eco-rant: ${defender.name} loses ${before - defender.power} power`);
        return 0;
      }
      case "Luigi Mangione":
        return defender.ceo ? kill("Luigi Mangione met a CEO") : 0;
      case "Kanye West":
        attacker.hp += 10;
        say("Kanye West gains 10 HP");
        return defender.rude ? -10 : 10;
      case "Bashar al-Assad":
        return defender.employee ? kill("Bashar al-Assad imprisoned the opponent") : 0;
      case "Andrew Tate":
        if (defender.woman) return 0;
        attacker.hp += 10;
        say("Andrew Tate gains 10 HP");
        return 10;
      case "Yevgeny Prigozhin":
        return defender.leader && this.oneIn(2) ? kill("Yevgeny Prigozhin overthrew the government") : 0;
      case "Akshata Murty":
        attacker.hp += Math.trunc(attacker.hp * 0.1);
        attacker.power += Math.trunc(attacker.power * 0.2);
        say("Akshata Murty healed and got stronger");
        return 0;
      case "Vladimir Putin":
        if (defender.good < 20 || defender.rude || this.invaded) return 0;
        this.invaded = true;
        say("Putin invaded the opponent's country");
        return 35;
      case "Kim Jong Un":
        if (attacker.power * 1.25 < defender.power) return kill("Kim launched an ICBM");
        if (this.round === 1) say(`Kim's missile stays home: needs an opponent over ${Math.trunc(attacker.power * 1.25)} power, ${defender.name} has ${defender.power}`);
        return 0;
      case "Bibi":
        return defender.name === "Omar" ? kill("Bibi found out who made this game") : 0;
      default:
        return 0;
    }
  }

  bodySlam(attacker, defender, player) {
    if (this.slamCooldown[player] > 0 || !canBodySlam(attacker, defender)) return 0;
    this.slamCooldown[player] = 2;
    return bodySlamDamage(attacker, defender);
  }

  checkWinner() {
    const [, a, b] = this.cards;
    if (a.hp > 0 && b.hp > 0) {
      if (this.round < MAX_ROUNDS) return null;
      this.log.push("Nobody can win this one: draw");
      return 0;
    }
    if (a.hp > 0) return 1;
    if (b.hp > 0) return 2;
    // Both fell at once (thorns, radiation)
    if (a.name === "Chuck Norris" || b.name === "Chuck Norris" || a.good === b.good) return 0;
    this.log.push(`Both fell! Good-meter decides: ${a.good} vs ${b.good}`);
    return a.good > b.good ? 1 : 2;
  }

  // ---- mana shop

  banked(player) { return this.bank[player].reduce((sum, b) => sum + b.amount, 0); }

  // Why the player on turn can't buy this right now, or null when they can.
  whyNot(item) {
    const me = this.turn;
    const foe = other(me);
    if (!this.manaOn) return "Mana is off";
    if (this.hiding) return "Closed: Saddam is hiding";
    if (this.redactedItems.has(item)) return "Redacted";
    if (item === "block" && this.block[me]) return "Already blocking";
    if (item === "thorns" && this.thorns[me]) return "Already on";
    if (item === "lock" && this.locked[foe]) return "Already locked";
    if (item === "lock" && this.immune[foe] > 0) return "Locked too recently";
    if (item === "rob" && this.banked(foe) === 0) return "Their bank is empty";
    if (item === "weaken" && this.cards[foe].power === 0) return "No power left";
    return this.cards[me].mana < COST[item] ? `Needs ${COST[item]} mana` : null;
  }

  buy(item, deposit = 10) {
    if (this.whyNot(item)) return false;
    const me = this.turn;
    const foe = other(me);
    const card = this.cards[me];
    const enemy = this.cards[foe];

    if (item === "bank") {
      const amount = Math.min(deposit, card.mana);
      if (amount < 1) return false;
      card.mana -= amount;
      this.bank[me].push({ amount, round: this.round + BANK_ROUNDS });
      this.log.push(`${card.name} puts ${amount} mana in the bank`);
      return true;
    }

    card.mana -= COST[item];
    switch (item) {
      case "heal":
        card.hp += HEAL;
        this.log.push(`${card.name} buys +${HEAL} HP`);
        break;
      case "power":
        card.power += 10;
        this.log.push(`${card.name} buys +10 damage`);
        break;
      case "weaken":
        enemy.power = Math.trunc(enemy.power * 0.8);
        this.log.push(`${card.name} weakens ${enemy.name} to ${enemy.power} damage`);
        break;
      case "thorns":
        this.thorns[me] = true;
        this.log.push(`${card.name} puts on thorns`);
        break;
      case "block":
        this.block[me] = true;
        this.log.push(`${card.name} prepares a block`);
        break;
      case "lock":
        this.locked[foe] = true;
        this.log.push(`${card.name} mana locks ${enemy.name}`);
        break;
      case "rob": {
        const stolen = this.banked(foe);
        this.bank[foe] = [];
        card.mana += stolen;
        this.log.push(`${card.name} robs the bank: ${stolen} mana stolen`);
        break;
      }
    }
    return true;
  }

  payBank(player) {
    const due = this.bank[player].filter((b) => b.round <= this.round);
    if (!due.length) return;
    const payout = due.reduce((sum, b) => sum + b.amount * 3, 0);
    this.bank[player] = this.bank[player].filter((b) => b.round > this.round);
    this.cards[player].mana += payout;
    this.log.push(`The bank pays ${this.cards[player].name} ${payout} mana`);
  }

  // Whoever attacks second may heal before the fight.
  canOpeningHeal() { return this.manaOn && this.cards[other(this.first)].mana >= COST.heal; }

  openingHeal() {
    const card = this.cards[other(this.first)];
    card.mana -= COST.heal;
    card.hp += HEAL;
  }
}
