// Settings and results, kept in the browser between visits.
import { CARDS } from "./cards.js";

const DEFAULTS = {
  mode: "quick", opponent: 0, // 0 = friend, 1 = easy computer, 2 = hard computer
  name1: "", name2: "",
  quickHand: 6, team: 3, deck: 9, offer: 4, rerolls: 2,
  buffsOn: true, buffs: 60, // chance in %
  buffsOff: [], // names of buffs that are switched off
  mana: true, sound: true, fast: false, auto: false, showAbilities: false,
  fired: [], // names of cards that are switched off
  won: 0, lost: 0
};

let saved = {};
try { saved = JSON.parse(localStorage.getItem("trumpcards")) || {}; } catch { /* storage can be blocked */ }

export const prefs = { ...DEFAULTS, ...saved };

export function save(changes) {
  Object.assign(prefs, changes);
  try { localStorage.setItem("trumpcards", JSON.stringify(prefs)); } catch { /* plays fine without saving */ }
}

// The online game: { me, names, rules, net }, or null
export const session = { online: null };

export const activeCards = () => CARDS.filter((c) => !prefs.fired.includes(c.name));
export const isComputer = (player) => !session.online && player === 2 && prefs.opponent !== 0;
export const isRemote = (player) => !!session.online && player !== session.online.me;
export const manaOn = () => session.online?.rules ? session.online.rules.mana : prefs.mana;

export function playerName(player) {
  if (session.online) return session.online.names[player];
  if (isComputer(player)) return prefs.opponent === 1 ? "Easy PC" : "Hard PC";
  return prefs["name" + player].trim() || "Player " + player;
}

export function gameOptions() {
  return { mode: prefs.mode, hand: prefs.mode === "quick" ? prefs.quickHand : prefs.team, deck: prefs.deck, offer: prefs.offer, rerolls: prefs.rerolls };
}

// Everything that decides how a game is played. Online both players use the host's.
export function ruleset() {
  return { ...gameOptions(), mana: prefs.mana, fired: prefs.fired, buffs: prefs.buffsOn ? prefs.buffs : 0, buffsOff: prefs.buffsOff };
}
