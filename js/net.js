// Connection between two devices. They find each other through the free PeerJS server and then talk directly.
// Both run the same game from the same random seed, so only choices are sent. Host = player 1, guest = player 2.
import { CARDS } from "./cards.js";
import { BUFFS, maybeBuff } from "./buffs.js";
import { Battle, foreignAidFrom } from "./battle.js";
import { Game, dealCard } from "./game.js";

const PREFIX = "trumpcards-game-";
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // nothing that looks alike
const GIVE_UP = 90000;  // how long to try to get a lost connection back
const SILENCE = 12000;  // no sign of life for this long means the connection is lost

// Different rules on the two devices would tear the game apart
const VERSION = fingerprint([JSON.stringify(CARDS), JSON.stringify(BUFFS), maybeBuff, Battle, foreignAidFrom, Game, dealCard].join("\n"));

function fingerprint(text) {
  let a = 5381, b = 52711;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a, 33) ^ text.charCodeAt(i);
    b = Math.imul(b, 31) ^ text.charCodeAt(i);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const randomText = (length) => [...crypto.getRandomValues(new Uint8Array(length))].map((n) => LETTERS[n % LETTERS.length]).join("");
export const cleanCode = (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
export const cleanName = (name, fallback) => (typeof name === "string" && name.trim().slice(0, 14)) || fallback;

let library;
function loadPeer() {
  library ||= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "js/peerjs.min.js";
    script.onload = () => resolve(window.Peer);
    script.onerror = () => { library = null; reject(new Error("offline")); };
    document.head.append(script);
  });
  return library;
}

// For testing with your own PeerJS server: localStorage.peerserver = '{"host":"localhost","port":9000}'
function serverOptions() {
  try { return JSON.parse(localStorage.getItem("peerserver")) || {}; } catch { return {}; }
}

// on.ready(name)     the other player is here
// on.status(text)    trouble with the connection, or "" when it is fine again
// on.end(reason)     "left", "lost", "version", "full", "nocode", "failed"
export class Connection {
  constructor(name, on) {
    this.name = name;
    this.on = on;
    this.sent = [];      // everything that was sent, so it can be repeated after a lost connection
    this.received = 0;
    this.inbox = [];
    this.reader = null;
    this.token = randomText(16);
    this.guest = "";     // token of the player who joined
    this.started = false;
    this.closed = false;
    this.timer = setInterval(() => this.check(), 3000);
    this.onVisible = () => { if (!document.hidden) this.check(); };
    document.addEventListener("visibilitychange", this.onVisible);
  }

  async host() {
    this.hosting = true;
    this.code = randomText(5);
    await this.open(PREFIX + this.code);
    return this.code;
  }

  async join(code) {
    this.code = code;
    this.lostAt = Date.now();
    await this.open();
    this.connect();
  }

  // Signs in to the server that introduces the two devices
  async open(id) {
    const Peer = await loadPeer();
    if (this.closed) return;
    await new Promise((resolve, reject) => {
      const peer = this.peer = id ? new Peer(id, serverOptions()) : new Peer(serverOptions());
      const timeout = setTimeout(() => reject(new Error("failed")), 15000);
      peer.on("open", () => { clearTimeout(timeout); resolve(); });
      peer.on("connection", (link) => this.attach(link));
      peer.on("error", (e) => {
        clearTimeout(timeout);
        reject(e);
        if (e.type === "peer-unavailable" && !this.started) this.finish("nocode");
      });
    });
  }

  connect() {
    if (this.closed || this.hosting || !this.peer || this.peer.destroyed || this.peer.disconnected) return;
    this.tried = Date.now();
    this.attach(this.peer.connect(PREFIX + this.code, { reliable: true, serialization: "json" }));
  }

  attach(link) {
    if (!link) return;
    link.on("open", () => {
      if (!this.hosting) link.send({ hello: this.token, version: VERSION, received: this.received, name: this.name });
    });
    link.on("data", (data) => this.receive(link, data));
    link.on("close", () => this.lose(link));
    link.on("error", () => this.lose(link));
  }

  receive(link, data) {
    if (this.closed || !data || typeof data !== "object") return;
    if (data.hello !== undefined && this.hosting) {
      if (data.version !== VERSION) { link.send({ refuse: "version" }); return; }
      if (this.guest && this.guest !== data.hello) { link.send({ refuse: "full" }); return; }
      this.guest = data.hello;
      link.send({ welcome: true, received: this.received, name: this.name });
      this.use(link, data);
      return;
    }
    if (data.welcome && !this.hosting) { this.use(link, data); return; }
    if (data.refuse && !this.hosting && !this.started) { this.finish(data.refuse === "full" ? "full" : "version"); return; }
    if (link !== this.link) return;
    this.heard = Date.now();
    if (data.bye) { this.finish("left"); return; }
    if (data.n !== this.received + 1) return; // a sign of life, or something that already came
    this.received++;
    this.inbox.push(data.message);
    this.deliver();
  }

  // The link works: repeat whatever the other side has missed
  use(link, { received, name }) {
    const old = this.link;
    this.link = link;
    if (old && old !== link) old.close();
    this.heard = Date.now();
    this.lostAt = 0;
    for (let i = Number(received) || 0; i < this.sent.length; i++) link.send({ n: i + 1, message: this.sent[i] });
    if (this.started) { this.on.status(""); return; }
    this.started = true;
    this.on.ready(name);
  }

  lose(link) {
    if (this.closed || link !== this.link) return;
    this.link = null;
    this.lostAt = Date.now();
    this.on.status("Connection lost. Trying to get it back...");
    link.close();
    this.connect();
  }

  // Runs every few seconds
  check() {
    if (this.closed) return;
    if (this.link) {
      if (this.link.open) this.link.send({ alive: true });
      // After sleeping in the background give the other side a moment to answer first
      const slept = Date.now() - (this.checked || Date.now()) > 8000;
      if (slept) this.heard = Math.max(this.heard, Date.now() - SILENCE + 5000);
      if (Date.now() - this.heard > SILENCE) this.lose(this.link);
    }
    this.checked = Date.now();
    if (this.peer && this.peer.disconnected && !this.peer.destroyed) this.peer.reconnect();
    if (this.peer && this.peer.destroyed && !this.reopening) {
      this.reopening = true;
      this.open(this.hosting ? PREFIX + this.code : undefined).catch(() => {}).finally(() => { this.reopening = false; });
    }
    if (!this.lostAt) return;
    if (Date.now() - this.lostAt > (this.started ? GIVE_UP : 25000)) this.finish(this.started ? "lost" : "failed");
    else if (this.started && Date.now() - (this.tried || 0) > 6000) this.connect();
  }

  send(message) {
    this.sent.push(message);
    if (this.link && this.link.open) this.link.send({ n: this.sent.length, message });
  }

  // The next choice of the other player
  next() {
    return new Promise((resolve) => { this.reader = resolve; this.deliver(); });
  }

  deliver() {
    if (!this.reader || !this.inbox.length) return;
    const reader = this.reader;
    this.reader = null;
    reader(this.inbox.shift());
  }

  finish(reason) {
    if (this.closed) return;
    this.close();
    this.on.end(reason);
  }

  leave() {
    if (this.closed) return;
    if (this.link && this.link.open) this.link.send({ bye: true });
    this.close();
  }

  close() {
    this.closed = true;
    clearInterval(this.timer);
    document.removeEventListener("visibilitychange", this.onVisible);
    const peer = this.peer;
    setTimeout(() => peer?.destroy(), 500); // let the goodbye through
  }
}
