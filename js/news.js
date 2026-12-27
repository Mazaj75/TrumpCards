// The fake news ticker. {A} and {B} become card names.
import { h, pickOne } from "./dom.js";
import { activeCards } from "./prefs.js";

const HEADLINES = [
  "{A} loses argument with a mirror, mirror declines to comment",
  "Poll: 52% say yes, 61% say no, 9% ate the survey",
  "{B} fires weatherman over rain, rain continues",
  "Pig enters the building, immediately most qualified person in the room",
  "{A} challenges staircase to a debate, staircase does not back down",
  "Correction: yesterday's correction was also wrong",
  "Tariffs imposed on Mondays, Tuesdays expected to retaliate",
  "{B} endorses {A}, asks who {A} is",
  "Stock market rises on news that it fell",
  "Secret documents found in bathroom, bathroom granted security clearance",
  "{A} builds wall, forgets door, now lives there",
  "Nation's top expert admits he just liked the lanyard",
  "{B} calls emergency meeting about who ate the yogurt",
  "Apple declared cabinet member after longest period without a scandal: 4 hours",
  "Golf course declares independence, recognized by three ducks",
  "{A} sues own shadow for following too closely",
  "Local man reads entire article, now under observation",
  "{B} wins staring contest against portrait, demands trophy",
  "Katy Perry back from space, describes it as \"mostly up\"",
  "Fact checker checks into hotel, cannot confirm hotel",
  "{A} declares Tuesday illegal, Wednesday nervous",
  "Breaking: nothing happened. Panel of nine experts to discuss until midnight",
  "{B} unveils healthcare plan, it is a drawing of a horse",
  "Man with 14 flags on car reveals he is, in fact, lost",
  "{A} and {B} agree to disagree, cannot agree on what about",
  "Chuck Norris files taxes, government owes him an apology",
  "Speech scheduled for 5 minutes enters third day",
  "{B} claims to know more about cards than the cards do",
  "This headline was written by an intern. Please send food",
  "Economy turned off and on again, now asks for a password"
];

export function newsTicker(a, b) {
  const pool = [...HEADLINES];
  const lines = [];
  while (lines.length < 7) {
    const [line] = pool.splice(Math.floor(Math.random() * pool.length), 1);
    lines.push(line.replaceAll("{A}", a || pickOne(activeCards()).name).replaceAll("{B}", b || pickOne(activeCards()).name));
  }
  const text = lines.join("   +++   ");
  return h("div.news", { ariaHidden: "true" }, h("b", "FAKE NEWS"),
    h("div", h("span", { style: { "animation-duration": text.length / 9 + "s" } }, text)));
}
