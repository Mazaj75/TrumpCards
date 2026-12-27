// Random upgrades (or downgrades) handed out with the cards.
export const BUFFS = [
  { name: "Piwo", hp: 10, weight: 1, power: 10, armor: 10 },
  { name: "Energy drink", hp: 10, weight: 1, power: 15 },
  { name: "Tea", hp: 25, weight: 1 },
  { name: "TRT", hp: -40, weight: 20, power: 50, good: -10 },
  { name: "Goth", weight: 10, power: 35, armor: 10, womenOnly: true },
  { name: "Rizzler", power: 5, good: 5 },
  { name: "Adoption", good: 30 },
  { name: "Karen", power: 5, good: -20 },
  { name: "Vape", hp: -20, weight: 1, power: -10, good: -5, armor: -5 },
  { name: "Cigar", hp: -10, weight: 1 },
  { name: "Youtube prank channel", good: -20 },
  { name: "Hradečák", hp: -10, power: -10, good: -20 },
  { name: "Triple espresso", joke: "Wide awake", power: 10, chaos: 25, hp: -10 },
  { name: "Saucepan armour", joke: "Loud but solid", weight: 15, clumsy: 15, armor: 10 },
  { name: "Bubble wrap", joke: "Handle with care", power: -4, armor: 6 },
  { name: "Too much goulash", joke: "Six dumplings", hp: 25, weight: 25, clumsy: 15, power: -5 },
  { name: "Rollerblades", joke: "Never learned to stop", power: 12, chaos: 20, clumsy: 35 },
  { name: "Lucky socks", joke: "Not washed since the win", good: 20, hp: 10 },
  { name: "Sore back", joke: "Slept wrong", hp: -15, clumsy: 10 },
  { name: "Hiccups", joke: "Won't go away", power: -8, chaos: 15 },
  { name: "Paper crown", joke: "Very official", good: 5, hp: 15, tag: "leader" },
  { name: "Fake moustache", joke: "Nobody will ever know", good: -15, power: 10 },
  { name: "Hi-vis vest", joke: "Allowed in anywhere", clumsy: -10, armor: 4, tag: "employee" },
  { name: "Sunglasses", joke: "Indoors", power: 7, clumsy: 10 },
  { name: "Gold tooth", joke: "A winning smile", good: -10, power: 6, hp: 5 },
  { name: "Heavy metal", joke: "Turned up to the top", chaos: 45, power: 5, good: -5 },
  { name: "Stage fright", joke: "Everyone is looking", power: -10, clumsy: 15, good: 10 },
  { name: "Glass jaw", joke: "All attack", hp: -30, power: 20 }
];

const LABELS = [["hp", "HP"], ["power", "damage"], ["good", "good-meter"], ["weight", "weight"], ["chaos", "chaos"], ["clumsy", "clumsy"]];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const signed = (n) => (n > 0 ? "+" : "") + n;

// off = names of buffs that are switched off
export function maybeBuff(card, chance, rnd, off = []) {
  if (rnd() * 100 >= chance) return;
  const allowed = BUFFS.filter((b) => !off.includes(b.name));
  if (!allowed.length) return;
  const buff = allowed[Math.floor(rnd() * allowed.length)];
  if (buff.womenOnly && !card.woman) return;
  if (buff.name === "Adoption" && card.name === "Jeffrey Epstein") return; // no

  card.buff = buff.name;
  card.hp = Math.max(1, card.hp + (buff.hp || 0));
  card.weight = Math.max(1, card.weight + (buff.weight || 0));
  card.power = Math.max(1, card.power + (buff.power || 0));
  card.good = clamp(card.good + (buff.good || 0), 0, Math.max(100, card.good)); // Rey Koranteng starts above 100
  card.chaos = clamp(card.chaos + (buff.chaos || 0), 0, 99);
  card.clumsy = clamp(card.clumsy + (buff.clumsy || 0), 0, 100);
  card.armor = buff.armor || 0;
  if (buff.tag) card[buff.tag] = true;
}

export function describeBuff(name) {
  const buff = BUFFS.find((b) => b.name === name);
  if (!buff) return "";
  const parts = LABELS.filter(([key]) => buff[key]).map(([key, label]) => `${signed(buff[key])} ${label}`);
  if (buff.tag) parts.push(buff.tag === "leader" ? "counts as head of state" : "counts as employee");
  if (buff.armor) parts.push(buff.armor > 0 ? `takes ${buff.armor} less damage` : `takes ${-buff.armor} more damage`);
  return `${buff.name}: ${parts.join(", ")}${buff.joke ? ` (${buff.joke})` : ""}`;
}
