// How a card looks, and the window that explains it.
import { h, modal } from "./dom.js";
import { describeBuff } from "./buffs.js";
import { prefs } from "./prefs.js";

const TAGS = [["chinese", "Chinese"], ["leader", "head of state"], ["ceo", "CEO"], ["employee", "employee"], ["woman", "woman"]];

const shortAbility = (text) => {
  const short = text.includes(":") ? text.slice(0, text.indexOf(":")) : text;
  return short.length > 40 ? short.slice(0, 37) + "..." : short;
};

// The biggest font size (in % of card width) at which the text still fits on one line
const fit = (text, max, letter) => Math.min(max, 88 / (text.length * letter)) + "cqw";

// Some cards have a few stats blacked out, picked again every time the card is shown
function pickRedacted(card, keys) {
  const left = [...keys];
  const picked = [];
  while (picked.length < (card.redactedStats || 0)) picked.push(...left.splice(Math.floor(Math.random() * left.length), 1));
  return picked;
}
const number = (value, redacted) => redacted ? h("span.redacted.number", String(value)) : String(value);

// player: 0 = neutral, 1 = red, 2 = blue
export function cardEl(card, player = 0, onclick = null) {
  const el = h(onclick ? "button.card" : "div.card");
  el.classList.add("p" + player);
  if (onclick) {
    el.type = "button";
    el.onclick = onclick;
    el.ariaLabel = card.redactedStats ? card.name : `${card.name}, ${card.hp} HP, ${card.power} damage`;
  }
  const redacted = pickRedacted(card, ["hp", "power", "weight", "good"]);
  const stat = (label, key) => h("span.stat", h("b." + key, number(Math.max(0, card[key]), redacted.includes(key))), label);
  const ability = shortAbility(card.ability);
  el.append(
    h("span.card-name", { style: { "font-size": fit(card.name, 14, 0.46) } }, h("span", card.name)),
    h("span.card-photo", h("img", { src: `img/cards/${card.img}.webp`, alt: "", draggable: false }),
      card.buff && h("span.card-buff", "+ " + card.buff)),
    h("span.card-stats", stat("HP", "hp"), stat("Damage", "power"), stat("Weight", "weight"), stat("Good-meter", "good")),
    h("span.card-ability", { style: { "font-size": ability.length > 22 ? "6.6cqw" : "8.4cqw" } }, ability)
  );
  el.card = card;
  return el;
}

export function updateCard(el) {
  for (const key of ["hp", "power"]) {
    const stat = el.querySelector("." + key);
    (stat.firstElementChild || stat).textContent = Math.max(0, el.card[key]);
  }
}

export const cardBack = (player, i) => h("div.card.back", h("img", { src: `img/back-${player}-${i % 3}.webp`, alt: "Hidden card", draggable: false }));

export function showCard(card, player = 1, buttons) {
  const line = [["HP", Math.max(0, card.hp)], ["Damage", card.power], ["Weight", card.weight], ["Good-meter", card.good], ["Chaos", card.chaos], ["Clumsy", card.clumsy]];
  if (prefs.mana && card.mana !== undefined) line.push(["Mana", card.mana]);
  const redacted = pickRedacted(card, line.map(([label]) => label));
  const has = (tag) => card[tag] || card.tags.includes(tag);
  const counts = [has("american") ? "American" : "non-American", ...TAGS.filter(([tag]) => has(tag)).map(([, text]) => text)];
  modal(card.name, [
    h("ul.numbers", line.map(([k, v]) => h("li", h("b", number(v, redacted.includes(k))), k))),
    // Some cards have the same text for both, so it is shown once
    !card.ability.endsWith(card.explain) && [h("h3", "Ability"), h("p.muted", card.ability)],
    h("h3", "What it does"), h("p.big", card.explain),
    h("p.muted", "Counts as: " + counts.join(", ")),
    card.buff && h("p.muted", "Buff: " + describeBuff(card.buff))
  ], { player: player || 1, buttons });
}
