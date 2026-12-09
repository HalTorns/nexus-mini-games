// Recette multiclient de Nexus Mini Games : 1 MJ (Gamemaster) + 2 joueurs (Joueur1, Joueur2).
// Prérequis : serveur de test sur http://localhost:30001, monde « Mini Games - Test » lancé,
// utilisateurs et module activés (tools/setup-world.mjs puis tools/setup-users.mjs).
// Usage : node tools/recette.mjs  → captures dans docs/img/recette-*.png
import { mkdirSync } from "node:fs";
import { login, open } from "./p0/fvtt.mjs";

const IMG = "docs/img";
mkdirSync(IMG, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "OK " : "KO "} ${name}${detail ? ` — ${detail}` : ""}`);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Attente bornée d'une condition (évite les délais fixes sensibles à la charge de la machine).
const until = async (fn, ms = 8000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await wait(150);
  }
  return false;
};

const browser = await open();
const gm = await login(browser, "Gamemaster");
const p1 = await login(browser, "Joueur1");
const p2 = await login(browser, "Joueur2");
const all = [gm, p1, p2];

const api = (page, fn, arg) =>
  page.evaluate(
    ([source, a]) => {
      const mod = game.modules.get("nexus-mini-games").api;
      return new Function("mod", "a", `return (${source})(mod, a);`)(mod, a);
    },
    [fn.toString(), arg]
  );
const mirror = (page) =>
  api(page, (mod) => {
    const m = mod.service.mirror;
    return { lost: m.lost, session: m.session && JSON.parse(JSON.stringify(m.session)) };
  });
const shot = (page, name) =>
  page.screenshot({ path: `${IMG}/recette-${name}.png` }).catch(() => undefined);
const sessionOpen = (page) => page.evaluate(() => !!document.querySelector("#nmg-session"));

// --- Remise à zéro : clôture éventuelle et bibliothèque de test --------------------------------
await api(gm, async (mod) => {
  if (mod.service.mirror.session) await mod.service.run({ kind: "gm", command: "close" });
});
const base = {
  schemaVersion: 1,
  terminalName: "",
  difficulty: "normal",
  timer: { enabled: false },
  maxAttempts: 1,
  successMessage: "Le réacteur repart.",
  failureMessage: "Court-circuit !"
};
const configs = {
  circuit: {
    ...base,
    id: "recetteCircuit",
    name: "Recette circuit",
    type: "circuit-routing",
    params: { rows: 5, cols: 5, sourceCount: 1, destinationCount: 2, lockedCount: 2 }
  },
  breach: {
    ...base,
    id: "recetteBreach",
    name: "Recette breach",
    type: "data-breach",
    params: { rows: 5, cols: 5, sequenceLength: 4, bufferSize: 6, optionalObjectiveCount: 1 }
  },
  signal: {
    ...base,
    id: "recetteSignal",
    name: "Recette signal",
    type: "signal-sync",
    params: { requiredAccuracyPct: 95 }
  },
  timer: {
    ...base,
    id: "recetteTimer",
    name: "Recette chrono",
    type: "signal-sync",
    timer: { enabled: true, durationSec: 5 },
    maxAttempts: 2,
    params: { requiredAccuracyPct: 99 }
  }
};
for (const c of Object.values(configs)) await api(gm, (mod, cfg) => mod.library.save(cfg), c);
check(
  "Bibliothèque : 4 configurations enregistrées",
  (await api(gm, (mod) => mod.library.library.games.length)) >= 4
);
check(
  "Joueur : écriture de la bibliothèque refusée",
  await api(
    p1,
    (mod, cfg) =>
      mod.library.save(cfg).then(
        () => false,
        () => true
      ),
    { ...configs.circuit, id: "pirate" }
  )
);

// --- Bouton et menu ------------------------------------------------------------------------
check("Bouton flottant MJ présent", await gm.evaluate(() => !!document.querySelector(".nmg-fab")));
check(
  "Pas de bouton chez les joueurs",
  !(await p1.evaluate(() => !!document.querySelector(".nmg-fab")))
);
await gm.click(".nmg-fab");
await gm.waitForSelector("#nmg-library");
await shot(gm, "01-bibliotheque");

// --- Prévisualisation : rien chez les joueurs ----------------------------------------------
await gm.evaluate(() => {
  const row = [...document.querySelectorAll(".nmg-library__row")].find((r) =>
    r.textContent.includes("Recette circuit")
  );
  row.querySelector('[data-action="preview"]').click();
});
await gm.waitForSelector("#nmg-preview .nmg-tile");
await wait(800);
check("Prévisualisation ouverte chez le MJ", true);
check(
  "Prévisualisation invisible chez les joueurs",
  !(await sessionOpen(p1)) && !(await sessionOpen(p2))
);
await shot(gm, "02-preview-circuit");
await gm.click('#nmg-preview [data-action="preview-close"]');

// --- Circuit : invitation, course à l'inscription, synchronisation -------------------------
const chatBefore = await gm.evaluate(() => game.messages.size);
await api(gm, (mod, cfg) => mod.service.run({ kind: "launch", config: cfg }), configs.circuit);
await Promise.all(all.map((p) => p.waitForSelector("#nmg-session", { timeout: 10000 })));
check("Invitation ouverte chez les 3 clients", true);
await shot(p1, "03-invitation-joueur");
check(
  "Second lancement refusé pendant une session",
  !(await api(gm, (mod, cfg) => mod.service.run({ kind: "launch", config: cfg }), configs.breach))
);
// Course : les deux joueurs cliquent en même temps.
await Promise.all(
  [p1, p2].map((p) => p.click('#nmg-session [data-action="join"]').catch(() => undefined))
);
await wait(1200);
const [m0, m1, m2] = await Promise.all(all.map(mirror));
const participant = m0.session.participantUserId;
const names = await gm.evaluate((id) => game.users.get(id)?.name, participant);
check(
  "Un seul participant après inscriptions simultanées",
  !!participant &&
    m1.session.participantUserId === participant &&
    m2.session.participantUserId === participant,
  names
);
const player = names === "Joueur1" ? p1 : p2;
const spectator = names === "Joueur1" ? p2 : p1;
check("Démarrage immédiat (statut running)", m0.session.status === "running");

// Rotation d'une pièce libre par le participant, réplication chez tous.
const free = m0.session.board.tiles.findIndex((t) => !t.locked);
const cols = m0.session.board.cols;
await player.click(
  `#nmg-session .nmg-tile[data-row="${Math.floor(free / cols)}"][data-col="${free % cols}"]`
);
await wait(600);
const after = await Promise.all(all.map(mirror));
check(
  "Rotation répliquée à l'identique (MJ, participant, spectateur)",
  after.every(
    (m) =>
      m.session.board.tiles[free].rotation === (m0.session.board.tiles[free].rotation + 1) % 4 &&
      m.session.revision === after[0].session.revision
  )
);
// Spectateur : clic sans effet, action forgée refusée.
const rev = after[0].session.revision;
await spectator
  .click(
    `#nmg-session .nmg-tile[data-row="${Math.floor(free / cols)}"][data-col="${free % cols}"]`,
    { force: true }
  )
  .catch(() => undefined);
const forged = await api(
  spectator,
  (mod, a) =>
    mod.service.send({
      kind: "action",
      attemptId: a.attemptId,
      action: { type: "rotate", row: 0, col: 0 }
    }),
  after[0].session
);
await wait(400);
check(
  "Action d'un spectateur refusée",
  !forged.ok && (await mirror(gm)).session.revision === rev,
  forged.error
);
const forgedGm = await api(player, (mod) =>
  mod.service.send({ kind: "gm", command: "force-success" })
);
check("Commande MJ forgée par un joueur refusée", !forgedGm.ok, forgedGm.error);
check(
  "Fenêtre non fermable (Échap / close) côté joueur",
  await player.evaluate(async () => {
    const app = foundry.applications.instances.get("nmg-session");
    await app.close();
    return app.rendered;
  })
);
await shot(spectator, "04-circuit-spectateur");
await shot(gm, "05-circuit-mj");

// Pause / reprise
await api(gm, (mod) => mod.service.run({ kind: "gm", command: "pause" }));
await wait(300);
const paused = await api(
  player,
  (mod, a) =>
    mod.service.send({
      kind: "action",
      attemptId: a.attemptId,
      action: { type: "rotate", row: 0, col: 0 }
    }),
  after[0].session
);
check("Pause : actions refusées", !paused.ok, paused.error);
await api(gm, (mod) => mod.service.run({ kind: "gm", command: "resume" }));

// Réussite forcée, chat, clôture
await api(gm, (mod) => mod.service.run({ kind: "gm", command: "force-success" }));
await wait(800);
const done = await Promise.all(all.map(mirror));
check(
  "Résultat identique chez tous",
  done.every((m) => m.session.status === "success")
);
check("Un seul message de chat", (await gm.evaluate(() => game.messages.size)) === chatBefore + 1);
await shot(player, "06-resultat-joueur");
await api(gm, (mod) => mod.service.run({ kind: "gm", command: "close" }));
check(
  "Clôture : fenêtres fermées chez tous",
  await until(async () => !(await Promise.all(all.map(sessionOpen))).some(Boolean))
);

// --- Data Breach : alternance, undo, validation ------------------------------------------
await api(gm, (mod, cfg) => mod.service.run({ kind: "launch", config: cfg }), configs.breach);
await p1.waitForSelector('#nmg-session [data-action="join"]');
await p1.click('#nmg-session [data-action="join"]');
await wait(800);
let b = (await mirror(p1)).session;
await p1.click("#nmg-session .nmg-breach__cell.is-selectable");
await wait(400);
b = (await mirror(p2)).session;
check(
  "Data Breach : sélection en première ligne répliquée",
  b.board.path.length === 1 && b.board.path[0].row === 0
);
await p1.click('#nmg-session [data-action="undo"]');
await wait(400);
check("Data Breach : undo répliqué", (await mirror(gm)).session.board.path.length === 0);
await p1.click("#nmg-session .nmg-breach__cell.is-selectable");
await wait(300);
await p1.click("#nmg-session .nmg-breach__cell.is-selectable");
await wait(300);
await shot(p2, "07-breach-spectateur");
// Valider sans le principal : confirmation en deux clics puis échec.
await p1.click('#nmg-session [data-action="submit"]');
await p1.click('#nmg-session [data-action="submit"]');
await wait(800);
const br = (await mirror(gm)).session;
check(
  "Data Breach : validation → résultat final",
  ["success", "failed"].includes(br.status),
  br.status
);
await api(gm, (mod) => mod.service.run({ kind: "gm", command: "close" }));
await wait(500);

// --- Signal Sync : sliders, réussite ------------------------------------------------------
await api(gm, (mod, cfg) => mod.service.run({ kind: "launch", config: cfg }), configs.signal);
await p2.waitForSelector('#nmg-session [data-action="join"]');
await p2.click('#nmg-session [data-action="join"]');
await wait(800);
const sig = (await mirror(p2)).session;
const input = "#nmg-session .nmg-signal__slider input";
// Balayage rapide du slider d'amplitude : beaucoup d'événements, valeur finale conservée.
await p2.evaluate((sel) => {
  const el = document.querySelectorAll(sel)[1];
  for (let v = 10; v <= 80; v++) {
    el.value = String(v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  el.value = "42";
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}, input);
check(
  "Signal : valeur finale du slider répliquée",
  await until(async () => (await mirror(p1)).session.board.player.amplitude === 42)
);
await shot(p1, "08-signal-spectateur");
// Réglage exact de la cible (les données de la courbe sont publiques, limite documentée).
await p2.evaluate(
  ([sel, t]) => {
    const els = document.querySelectorAll(sel);
    [t.frequency, t.amplitude, t.phase].forEach((v, i) => {
      els[i].value = String(v);
      els[i].dispatchEvent(new Event("change", { bubbles: true }));
    });
  },
  [input, sig.board.target]
);
const submit = "#nmg-session .nmg-signal__submit";
check(
  "Signal : au seuil, la partie continue et « Valider » apparaît",
  (await until(() => p2.isVisible(submit))) && (await mirror(gm)).session.status === "running"
);
check(
  "Signal : spectateur en attente de validation",
  await p1.isVisible("#nmg-session .nmg-signal__waiting")
);
await p2.screenshot({ path: `${IMG}/retouche-signal-valider.png` });
await p2.click(submit);
check(
  "Signal : réussite après validation",
  await until(async () => (await mirror(gm)).session.status === "success")
);
await shot(p2, "09-signal-reussite");
await api(gm, (mod) => mod.service.run({ kind: "gm", command: "close" }));
await wait(500);

// --- Chronomètre : expiration, nouvelle tentative, échec final ---------------------------
await api(gm, (mod, cfg) => mod.service.run({ kind: "launch", config: cfg }), configs.timer);
await p1.waitForSelector('#nmg-session [data-action="join"]');
await p1.click('#nmg-session [data-action="join"]');
const p1Id = await p1.evaluate(() => game.user.id);
let t;
check(
  "Chrono : tentative suivante après expiration",
  await until(async () => {
    t = (await mirror(p2)).session;
    return t.status === "retrying" || (t.status === "running" && t.attempt === 2);
  }, 10000),
  `${t.status} ${t.attempt}`
);
check(
  "Chrono : tentative 2 démarrée, même participant",
  await until(async () => {
    t = (await mirror(gm)).session;
    return t.attempt === 2 && t.status === "running" && t.participantUserId === p1Id;
  }, 6000)
);
await api(gm, (mod) => mod.service.run({ kind: "gm", command: "add-time" }));
await wait(300);
const remain =
  (await mirror(p2)).session.clock.deadlineMs - (await gm.evaluate(() => game.time.serverTime));
check("Chrono : +10 s partagé", remain > 10000, `${Math.round(remain)} ms`);
await api(gm, (mod) => mod.service.run({ kind: "gm", command: "remove-time" }));
await api(gm, (mod) => mod.service.run({ kind: "gm", command: "remove-time" }));
await wait(500);
t = (await mirror(gm)).session;
check("Chrono : retirer jusqu'à zéro → échec final", t.status === "failed", t.status);
await api(gm, (mod) => mod.service.run({ kind: "gm", command: "relaunch" }));
await wait(600);
t = (await mirror(p1)).session;
check(
  "Relance : nouvelle invitation, aucun participant réservé",
  t.status === "inviting" && !t.participantUserId
);

// --- Déconnexion du participant ----------------------------------------------------------
await p1.click('#nmg-session [data-action="join"]');
await wait(800);
await p1.context().close();
await wait(2500);
t = (await mirror(gm)).session;
check(
  "Déconnexion du participant → annulation",
  t.status === "cancelled" && t.result?.reason === "disconnect"
);
await api(gm, (mod) => mod.service.run({ kind: "gm", command: "close" }));

// --- Arrivée en cours de session ----------------------------------------------------------
await api(gm, (mod, cfg) => mod.service.run({ kind: "launch", config: cfg }), configs.circuit);
await wait(500);
const late = await login(browser, "Joueur1");
await late.waitForSelector("#nmg-session", { timeout: 10000 }).catch(() => undefined);
check("Joueur arrivé en cours d'invitation : fenêtre ouverte", await sessionOpen(late));

// --- Relecture 0.1 : snapshot forgé par un joueur, clôture d'une partie en cours ---------
await late.waitForSelector('#nmg-session [data-action="join"]');
await late.click('#nmg-session [data-action="join"]');
await until(async () => (await mirror(gm)).session?.status === "running");
const forgedId = await p2.evaluate(() => {
  const s = structuredClone(game.modules.get("nexus-mini-games").api.service.mirror.session);
  Object.assign(s, { authorityUserId: game.user.id, status: "success", revision: s.revision + 99 });
  game.socket.emit("module.nexus-mini-games", {
    protocolVersion: 1,
    message: { type: "snapshot", session: s }
  });
  return s.id;
});
await wait(800);
check(
  "Snapshot forgé par un joueur ignoré",
  (await mirror(gm)).session.status === "running" &&
    (await mirror(late)).session.status === "running" &&
    (await mirror(late)).session.id === forgedId
);
const chatBeforeClose = await gm.evaluate(() => game.messages.size);
await api(gm, (mod) => mod.service.run({ kind: "gm", command: "close" }));
check(
  "Clôture d'une partie en cours : un message « annulé »",
  await until(async () => (await gm.evaluate(() => game.messages.size)) === chatBeforeClose + 1)
);
await wait(500);

const ko = results.filter((r) => !r.ok);
console.log(`\n${results.length - ko.length}/${results.length} vérifications OK`);
await browser.close();
process.exit(ko.length ? 1 : 0);
