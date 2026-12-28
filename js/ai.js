// The computer player. It only uses what a human can see too.
import { foreignAidFrom, canBodySlam, bodySlamDamage, other, HEAL } from "./battle.js";

// How much stronger a card is than its numbers look
const BONUS = {
  "Katy Perry": 90, "Pope Francis": 90,
  "Akshata Murty": 40, "Emanuel Macron": 40, "Greta Thunberg": 40, "Karoline Leavitt": 40,
  "Pope Leo XIV": 30, "Luigi Mangione": 30, "Marie Curie": 30, "Trump": 30, "Andrew Tate": 30,
  "Bashar al-Assad": 25, "Xi Jinping": 25, "Kim Jong Un": 25
};

function expected(attacker, defender, overtime = 1) {
  const slam = canBodySlam(attacker, defender) ? bodySlamDamage(attacker, defender) * 0.5 : 0;
  return Math.max(0, attacker.power * overtime - defender.armor) + slam;
}

// Roughly how much damage per attack the ability adds against this card
function threat(me, foe) {
  switch (me.name) {
    case "Trump": return foe.chinese ? 80 : foe.american ? 0 : 40;
    case "JD Vance": return foe.name.startsWith("Pope ") ? 120 : 0;
    case "Pope Francis": return foe.good < 20 ? 120 : 0;
    case "Pope Leo XIV": return foe.rude ? 120 : 0;
    case "Rosa Parks": return foe.rude ? 35 : 0;
    case "Marie Curie": return 30;
    case "Pig": return foe.name === "Jablko" ? 120 : foe.american ? 10 : 0;
    case "Emanuel Macron": return 20;
    case "Karoline Leavitt": return 30;
    case "Elon Musk": return foe.american ? 28 : 0;
    case "Xi Jinping": return foe.employee ? 50 : 0;
    case "Greta Thunberg": return foe.power * 0.35;
    case "Luigi Mangione": return foe.ceo ? 120 : 0;
    case "Kanye West": return foe.rude ? 0 : 15;
    case "Bashar al-Assad": return foe.employee ? 120 : 0;
    case "Andrew Tate": return foe.woman ? 0 : 18;
    case "Yevgeny Prigozhin": return foe.leader ? 50 : 0;
    case "Akshata Murty": return 14;
    case "Vladimir Putin": return foe.good >= 20 && !foe.rude ? 12 : 0;
    case "Kim Jong Un": return me.power * 1.25 < foe.power ? 120 : 0;
    case "Saddam Hussein": return 15;
    case "Sean Combs (Diddy)": return 8;
    case "Katy Perry": return foe.power * 0.7;
    case "Jeffrey Epstein": return 10;
    case "Bibi": return foe.name === "Omar" ? 120 : 0;
    case "Omar": return foreignAidFrom(foe.good);
    default: return 0;
  }
}

export class Computer {
  constructor(hard, rnd = Math.random) {
    this.hard = hard;
    this.rnd = rnd;
  }

  best(cards, rate) {
    const noise = this.hard ? 0.08 : 0.6; // the easy computer judges badly
    const rated = cards.map((card) => [rate(card) * (1 + (this.rnd() - 0.5) * noise), card]);
    return rated.reduce((a, b) => (b[0] > a[0] ? b : a))[1];
  }

  pickForHand(offer) {
    return this.best(offer, (c) => c.hp + c.power * 1.6 + c.mana * 1.5 + c.armor * 2 + (BONUS[c.name] || 0));
  }

  pickFighter(hand, enemies) {
    return this.best(hand, (me) => enemies.reduce((sum, foe) => {
      const mine = expected(me, foe) + threat(me, foe) + 1;
      const theirs = expected(foe, me) + threat(foe, me) + 1;
      return sum + (me.hp + me.mana * 2) / theirs / ((foe.hp + foe.mana * 2) / mine);
    }, 0) / enemies.length);
  }

  wantsOpeningHeal(battle) {
    if (!this.hard || !battle.canOpeningHeal()) return false;
    const me = battle.cards[other(battle.first)];
    const foe = battle.cards[battle.first];
    return me.mana >= 10 && me.hp < (expected(foe, me) + threat(foe, me)) * 2.5;
  }

  shop(battle) {
    for (let i = 0; i < 12 && this.buyOne(battle); i++);
  }

  buyOne(battle) {
    const player = battle.turn;
    const enemy = other(player);
    const me = battle.cards[player];
    const foe = battle.cards[enemy];
    const buy = (item, amount) => battle.buy(item, amount);

    if (!this.hard) {
      if (this.rnd() < 1 / 3) return false;
      if (me.hp < 45 && buy("heal")) return true;
      return this.rnd() < 1 / 3 && buy("power");
    }

    const myHit = expected(me, foe, battle.overtime()) + threat(me, foe) * 0.5;
    const theirHit = expected(foe, me, battle.overtime()) * 1.2 + threat(foe, me) * 0.6;
    // They will probably fall now, no need to spend
    if (myHit * 0.75 >= foe.hp && !battle.block[enemy]) return false;
    if (battle.banked(enemy) >= 18 && buy("rob")) return true;
    if (buy("lock")) return true;

    const safe = battle.block[player] || battle.locked[enemy];
    if (!safe && me.hp <= theirHit) {
      const heals = Math.ceil((theirHit - me.hp + 1) / HEAL);
      if (heals * 5 <= Math.min(me.mana, 24)) return buy("heal");
      return buy("block") || buy("heal");
    }
    // Early on it pays off to let mana triple in the bank
    if (battle.round <= 2 && battle.banked(player) === 0 && me.mana >= 12 && me.hp > theirHit * 2.4) return buy("bank", Math.min(me.mana - 5, 15));
    if (foe.power >= 60 && me.mana >= 20 && buy("weaken")) return true;
    if (me.mana >= 18 && me.hp > theirHit * 1.5 && buy("power")) return true;
    return me.mana >= 25 && buy("heal");
  }
}
