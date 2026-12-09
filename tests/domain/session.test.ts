import { describe, expect, it } from "vitest";
import {
  applyIntent,
  disconnect,
  newConfig,
  remainingMs,
  seeded,
  tick,
  type GameConfig,
  type Intent,
  type Session,
  type SessionContext,
  type SignalState
} from "../../src/domain";

let ids = 0;
const rng = seeded(7);
const ctx = (userId: string, isGM: boolean, now = 0): SessionContext => ({
  userId,
  isGM,
  now,
  rng,
  newId: () => `id${++ids}`
});
const GM = (now = 0) => ctx("gm", true, now);
const P1 = (now = 0) => ctx("p1", false, now);
const P2 = (now = 0) => ctx("p2", false, now);

const signal = (patch: Partial<GameConfig> = {}): GameConfig =>
  ({ ...newConfig("cfg1", "signal-sync"), name: "Test", ...patch }) as GameConfig;

function step(session: Session | null, intent: Intent, c: SessionContext) {
  const t = applyIntent(session, intent, c);
  return t;
}
function launched(config = signal()) {
  const t = step(null, { kind: "launch", config }, GM());
  expect(t.ok).toBe(true);
  return t.session!;
}
function joined(config = signal(), now = 0) {
  const t = step(launched(config), { kind: "join" }, P1(now));
  expect(t.ok).toBe(true);
  return t.session!;
}
const win = (s: Session, c: SessionContext) => {
  const board = s.board as SignalState;
  const act = (cur: Session, action: unknown) =>
    step(cur, { kind: "action", attemptId: cur.attemptId!, action }, c);
  const synced = act(s, { type: "set-wave", wave: board.target });
  return synced.ok ? act(synced.session!, { type: "submit" }) : synced;
};

describe("Session", () => {
  it("lancement réservé au MJ et verrou d'une seule session", () => {
    expect(step(null, { kind: "launch", config: signal() }, P1()).ok).toBe(false);
    const s = launched();
    expect(s.status).toBe("inviting");
    expect(s.attempt).toBe(0);
    expect(step(s, { kind: "launch", config: signal() }, GM()).ok).toBe(false);
  });

  it("configuration invalide refusée au lancement", () => {
    const t = step(null, { kind: "launch", config: signal({ name: " " }) }, GM());
    expect(t.ok).toBe(false);
    expect(t.session).toBeNull();
  });

  it("premier inscrit accepté, le second est refusé ; démarrage immédiat", () => {
    const s = joined(signal({ timer: { enabled: true, durationSec: 30 } }), 1000);
    expect(s.status).toBe("running");
    expect(s.participantUserId).toBe("p1");
    expect(s.attempt).toBe(1);
    expect(s.clock.deadlineMs).toBe(31000);
    expect(step(s, { kind: "join" }, P2()).ok).toBe(false);
    expect(step(launched(), { kind: "join" }, GM()).ok).toBe(false);
  });

  it("actions : seul le participant, tentative courante, partie en cours", () => {
    const s = joined();
    const action = { type: "set-wave", wave: { frequency: 10, amplitude: 10, phase: 0 } };
    expect(step(s, { kind: "action", attemptId: s.attemptId!, action }, P2()).ok).toBe(false);
    expect(step(s, { kind: "action", attemptId: "old", action }, P1()).ok).toBe(false);
    expect(
      step(s, { kind: "action", attemptId: s.attemptId!, action: { type: "nope" } }, P1()).ok
    ).toBe(false);
    const paused = step(s, { kind: "gm", command: "pause" }, GM()).session!;
    expect(step(paused, { kind: "action", attemptId: s.attemptId!, action }, P1()).ok).toBe(false);
    const ok = step(s, { kind: "action", attemptId: s.attemptId!, action }, P1());
    expect(ok.ok).toBe(true);
    expect(ok.session!.revision).toBe(s.revision + 1);
  });

  it("réussite naturelle : résultat final, un seul événement", () => {
    const s = joined();
    const synced = step(
      s,
      {
        kind: "action",
        attemptId: s.attemptId!,
        action: { type: "set-wave", wave: (s.board as SignalState).target }
      },
      P1()
    );
    expect(synced.session!.status).toBe("running");
    const t = win(s, P1());
    expect(t.session!.status).toBe("success");
    expect(t.session!.result).toMatchObject({
      status: "success",
      reason: "engine",
      attemptsUsed: 1
    });
    expect(t.events).toEqual(["final"]);
    expect(win(t.session!, P1()).ok).toBe(false);
  });

  it("expiration : nouvelle tentative, nouveau défi, délai réinitialisé", () => {
    const config = signal({ timer: { enabled: true, durationSec: 10 }, maxAttempts: 2 });
    const s = joined(config, 0);
    const board = s.board;
    expect(tick(s, GM(9999))).toBeNull();
    const retry = tick(s, GM(10000))!.session!;
    expect(retry.status).toBe("retrying");
    expect(retry.attemptId).toBeNull();
    expect(retry.board).not.toEqual(board);
    expect(retry.result).toBeNull();
    const next = tick(retry, GM(11500))!.session!;
    expect(next.status).toBe("running");
    expect(next.attempt).toBe(2);
    expect(next.participantUserId).toBe("p1");
    expect(next.clock.deadlineMs).toBe(21500);
    const end = tick(next, GM(21500))!;
    expect(end.session!.status).toBe("failed");
    expect(end.session!.result).toMatchObject({ reason: "timeout", attemptsUsed: 2 });
    expect(end.events).toEqual(["final"]);
  });

  it("action à l'échéance : l'expiration est prioritaire", () => {
    const s = joined(signal({ timer: { enabled: true, durationSec: 10 } }), 0);
    const t = win(s, P1(10000));
    expect(t.ok).toBe(false);
    expect(t.session!.status).toBe("failed");
  });

  it("sans chronomètre : aucun timeout, ±temps refusés", () => {
    const s = joined();
    expect(tick(s, GM(10 ** 9))).toBeNull();
    expect(remainingMs(s, 0)).toBeNull();
    expect(step(s, { kind: "gm", command: "add-time" }, GM()).ok).toBe(false);
  });

  it("pause fige le temps, reprise conserve le restant, ±10 s", () => {
    const s = joined(signal({ timer: { enabled: true, durationSec: 30 } }), 0);
    const paused = step(s, { kind: "gm", command: "pause" }, GM(5000)).session!;
    expect(remainingMs(paused, 999999)).toBe(25000);
    expect(tick(paused, GM(999999))).toBeNull();
    const more = step(paused, { kind: "gm", command: "add-time" }, GM()).session!;
    expect(more.clock.pausedRemainingMs).toBe(35000);
    const resumed = step(more, { kind: "gm", command: "resume" }, GM(100000)).session!;
    expect(resumed.clock.deadlineMs).toBe(135000);
    expect(resumed.board).toEqual(s.board);
    const less = step(resumed, { kind: "gm", command: "remove-time" }, GM(100000)).session!;
    expect(less.clock.deadlineMs).toBe(125000);
  });

  it("retirer du temps jusqu'à zéro applique l'échec de tentative", () => {
    const s = joined(signal({ timer: { enabled: true, durationSec: 15 } }), 0);
    const t = step(s, { kind: "gm", command: "remove-time" }, GM(6000));
    expect(t.session!.status).toBe("failed");
  });

  it("forcer réussite / échec : résultat final direct, tentatives restantes ignorées", () => {
    const s = joined(signal({ maxAttempts: 5 }));
    expect(step(s, { kind: "gm", command: "force-success" }, GM()).session!.result).toMatchObject({
      status: "success",
      reason: "gm"
    });
    expect(step(s, { kind: "gm", command: "force-failure" }, GM()).session!.result).toMatchObject({
      status: "failed",
      reason: "gm"
    });
    expect(step(s, { kind: "gm", command: "force-success" }, P1()).ok).toBe(false);
  });

  it("annulation distincte de l'échec, clôture distincte de l'annulation", () => {
    const s = joined();
    const cancelled = step(s, { kind: "gm", command: "cancel" }, GM()).session!;
    expect(cancelled.status).toBe("cancelled");
    expect(step(cancelled, { kind: "gm", command: "cancel" }, GM()).ok).toBe(false);
    const closed = step(cancelled, { kind: "gm", command: "close" }, GM());
    expect(closed.session).toBeNull();
    expect(closed.events).toEqual(["closed"]);
  });

  it("relance : nouvelle session, nouvelle invitation, ancienne invalidée", () => {
    const s = joined(signal({ maxAttempts: 3 }));
    const r = step(s, { kind: "gm", command: "relaunch" }, GM()).session!;
    expect(r.id).not.toBe(s.id);
    expect(r.status).toBe("inviting");
    expect(r.participantUserId).toBeNull();
    expect(r.attempt).toBe(0);
    expect(r.revision).toBeGreaterThan(s.revision);
    expect(step(r, { kind: "action", attemptId: s.attemptId!, action: {} }, P1()).ok).toBe(false);
    expect(step(r, { kind: "join" }, P2()).session!.participantUserId).toBe("p2");
  });

  it("déconnexion du participant = annulation ; spectateur sans effet ; après résultat rien", () => {
    const s = joined();
    expect(disconnect(s, "p2")).toBeNull();
    const t = disconnect(s, "p1")!;
    expect(t.session!.result).toMatchObject({ status: "cancelled", reason: "disconnect" });
    expect(disconnect(t.session!, "p1")).toBeNull();
  });

  it("la configuration est figée dans la session", () => {
    const config = signal();
    const s = launched(config);
    config.name = "Modifié";
    expect(s.config.name).toBe("Test");
  });

  it("autorité : la session reste à l'arbitre, même lancée par un second MJ", () => {
    const t = step(
      null,
      { kind: "launch", config: signal() },
      { ...GM(), userId: "gm2", authorityUserId: "gm" }
    );
    expect(t.session!.authorityUserId).toBe("gm");
  });

  it("une intention visant une autre session est refusée", () => {
    const s = launched();
    expect(step(s, { kind: "join", sessionId: "autre" }, P1()).ok).toBe(false);
    expect(step(s, { kind: "gm", command: "close", sessionId: "autre" }, GM()).ok).toBe(false);
    expect(step(s, { kind: "join", sessionId: s.id }, P1()).ok).toBe(true);
  });

  it("échéance passée : la pause applique l'échec au lieu de figer à zéro", () => {
    const s = joined(signal({ timer: { enabled: true, durationSec: 5 } }));
    const t = step(s, { kind: "gm", command: "pause" }, GM(6000));
    expect(t.ok).toBe(false);
    expect(t.session!.status).not.toBe("paused");
  });

  it("clore ou relancer une partie en cours publie une annulation", () => {
    const s = joined();
    const closed = step(s, { kind: "gm", command: "close" }, GM());
    expect(closed.session).toBeNull();
    expect(closed.ended?.result?.status).toBe("cancelled");
    const relaunched = step(s, { kind: "gm", command: "relaunch" }, GM());
    expect(relaunched.ended?.id).toBe(s.id);
    expect(relaunched.ended?.status).toBe("cancelled");
    const final = step(s, { kind: "gm", command: "force-success" }, GM()).session!;
    expect(step(final, { kind: "gm", command: "close" }, GM()).ended).toBeUndefined();
  });
});
