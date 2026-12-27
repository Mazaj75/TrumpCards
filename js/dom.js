// Small helpers for building the page.
import { play } from "./sound.js";

export const $ = (selector, root = document) => root.querySelector(selector);
export const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

// One of his names is always blacked out, picked again every time it is shown
function redact(text) {
  return text.split(/(Jeffrey Epstein)/i).flatMap((part) => {
    if (part.toLowerCase() !== "jeffrey epstein") return part;
    const [first, last] = part.split(" ");
    const bar = (word) => h("span.redacted", word);
    return Math.random() < 0.5 ? [bar(first), " " + last] : [first + " ", bar(last)];
  });
}

// h("div.box.red", { onclick }, child, "text")
export function h(tag, props, ...children) {
  if (props === null || typeof props !== "object" || props instanceof Node || Array.isArray(props)) {
    children.unshift(props);
    props = {};
  }
  const [name, ...classes] = tag.split(".");
  const el = document.createElement(name || "div");
  el.className = classes.join(" ");
  for (const [key, value] of Object.entries(props)) {
    if (key === "style") for (const [k, v] of Object.entries(value)) el.style.setProperty(k, v);
    else if (key in el) el[key] = value;
    else el.setAttribute(key, value);
  }
  for (const child of children.flat(9)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(...(typeof child === "string" ? redact(child) : [child]));
  }
  return el;
}

export function button(label, onclick, classes = "") {
  const el = h("button.btn", { type: "button", onclick: (e) => { play("click"); onclick(e); } }, label);
  if (classes) el.classList.add(...classes.split(" "));
  return el;
}

// ---- windows on top of the game

const open = [];
export const modalOpen = () => open.length > 0;

export function closeModal() {
  const top = open.pop();
  if (!top) return false;
  top.el.remove();
  top.onclose?.();
  top.focus?.focus?.();
  return true;
}

export function modal(title, body, { player = 1, buttons = [], wide = false, onclose } = {}) {
  const actions = buttons.length ? buttons : [button("CLOSE", closeModal, "dark")];
  const box = h("div.window", { role: "dialog", ariaModal: "true", ariaLabel: title, tabIndex: -1 },
    h("h2.p" + player, title), h("div.window-body", body), h("div.actions", actions));
  if (wide) box.classList.add("wide");
  const el = h("div.shade", { onclick: (e) => { if (e.target === el) closeModal(); } }, box);
  open.push({ el, onclose, focus: document.activeElement });
  document.body.append(el);
  box.focus();
  return box;
}

document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

// ---- choices

export function segmented(label, options, value, onchange) {
  const el = h("div.segmented", { role: "radiogroup", ariaLabel: label });
  const draw = () => el.replaceChildren(...options.map(([key, text, color = "red"]) => {
    const b = button(text, () => { value = key; draw(); onchange(key); }, key === value ? color : "off");
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", key === value);
    return b;
  }));
  draw();
  return el;
}

export function toggle(text, value, onchange) {
  const b = button("", () => { value = !value; draw(); onchange(value); });
  const draw = () => {
    b.textContent = `${text}: ${value ? "ON" : "OFF"}`;
    b.classList.toggle("blue", value);
    b.classList.toggle("off", !value);
    b.setAttribute("aria-pressed", value);
  };
  draw();
  return b;
}

export function stepper(label, value, { min, max, step = 1, unit = "" }, onchange) {
  const out = h("output", value + unit);
  const move = (by) => () => {
    value = Math.min(Math.max(min, max), Math.max(min, value + by));
    out.textContent = value + unit;
    onchange(value);
  };
  const less = button("−", move(-step));
  const more = button("+", move(step));
  less.ariaLabel = `Less: ${label}`;
  more.ariaLabel = `More: ${label}`;
  return h("div.stepper", h("span", label), less, out, more);
}
