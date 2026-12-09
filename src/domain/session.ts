import { LIMITS } from "./constants";
import { validateConfig, type GameConfig } from "./config";
import type { Outcome } from "./engines/contract";
import { engineFor, type BoardByType } from "./engines/registry";
import { GenerationError, type RandomSource } from "./random";

export type SessionStatus =
  "inviting" | "running" | "paused" | "retrying" | "success" | "failed" | "cancelled";

export const TERMINAL_STATUSES: readonly SessionStatus[] = ["success", "failed", "cancelled"];
export const isTerminal = (status: SessionStatus) => TERMINAL_STATUSES.includes(status);

export const STATUS_LABELS: Record<SessionStatus, string> = {
  inviting: "En attente d'un participant",
  running: "En cours",
  paused: "En pause",
  retrying: "Tentative suivante…",
  success: "Réussite",
  failed: "Échec",
  cancelled: "Annulé"
};

export interface SessionClock {
  /** Échéance absolue sur l'horloge du serveur Foundry (jamais le temps de campagne). */
  deadlineMs: number | null;
  pausedRemainingMs: number | null;
  /** Fin de l'écran de transition entre deux tentatives. */
  retryAtMs: number | null;
}

export interface SessionResult {
  status: "success" | "failed" | "cancelled";
  reason: "engine" | "timeout" | "gm" | "disconnect" | "technical";
  optionalObjectives: string[];
  attemptsUsed: number;
}

export interface Session {
  id: string;
  preview: boolean;
  authorityUserId: string;
  participantUserId: string | null;
  revision: number;
  /** 0 avant inscription, puis 1..maxAttempts. */
  attempt: number;
  attemptId: string | null;
  status: SessionStatus;
  clock: SessionClock;
  result: SessionResult | null;
  /** Configuration figée au lancement : éditer la bibliothèque ne la modifie pas. */
  config: GameConfig;
  board: BoardByType[keyof BoardByType];
}

export type GmCommand =
  | "pause"
  | "resume"
  | "add-time"
  | "remove-time"
  | "force-success"
  | "force-failure"
  | "cancel"
  | "relaunch"
  | "close";

export const GM_COMMANDS: readonly GmCommand[] = [
  "pause",
  "resume",
  "add-time",
  "remove-time",
  "force-success",
  "force-failure",
  "cancel",
  "relaunch",
  "close"
];

export type Intent =
  | { kind: "launch"; config: GameConfig }
  | { kind: "join"; sessionId?: string }
  | { kind: "action"; attemptId: string; action: unknown }
  | { kind: "gm"; command: GmCommand; sessionId?: string };

export interface SessionContext {
  userId: string;
  isGM: boolean;
  /** Client qui arbitre (détient la session) ; par défaut l'émetteur. */
  authorityUserId?: string;
  now: number;
  rng: RandomSource;
  newId: () => string;
}

export type SessionEvent = "final" | "closed";

export interface Transition {
  ok: boolean;
  session: Session | null;
  error?: string;
  events: SessionEvent[];
  /** Session sortante annulée par une clôture ou une relance : son résultat est publié. */
  ended?: Session;
}

const fail = (session: Session | null, error: string): Transition => ({
  ok: false,
  session,
  error,
  events: []
});
const done = (session: Session | null, events: SessionEvent[] = []): Transition => ({
  ok: true,
  session,
  events
});
const bump = (session: Session, patch: Partial<Session>): Session => ({
  ...session,
  ...patch,
  revision: session.revision + 1
});

const durationMs = (config: GameConfig) =>
  config.timer.enabled ? config.timer.durationSec * 1000 : null;

const NO_CLOCK: SessionClock = { deadlineMs: null, pausedRemainingMs: null, retryAtMs: null };

/** Crée une session en invitation, avec le premier défi déjà généré. */
export function createSession(
  config: GameConfig,
  ctx: SessionContext,
  options: { preview?: boolean; revision?: number } = {}
): Session {
  const errors = validateConfig(config);
  if (errors.length) throw new GenerationError(errors.join(" "));
  const frozen = structuredClone(config);
  return {
    id: ctx.newId(),
    preview: options.preview === true,
    authorityUserId: ctx.authorityUserId ?? ctx.userId,
    participantUserId: null,
    revision: options.revision ?? 1,
    attempt: 0,
    attemptId: null,
    status: "inviting",
    clock: NO_CLOCK,
    result: null,
    config: frozen,
    board: engineFor(frozen.type).generate(frozen.params, ctx.rng) as Session["board"]
  };
}

function finish(
  session: Session,
  status: SessionResult["status"],
  reason: SessionResult["reason"]
): Transition {
  const optionalObjectives =
    status === "cancelled" ? [] : engineFor(session.config.type).optionalObjectives(session.board);
  return done(
    bump(session, {
      status,
      attemptId: null,
      clock: NO_CLOCK,
      result: { status, reason, optionalObjectives, attemptsUsed: session.attempt }
    }),
    ["final"]
  );
}

/** Échec d'une tentative : nouvelle tentative (nouveau défi) s'il en reste, sinon échec final. */
function attemptFailed(
  session: Session,
  reason: "engine" | "timeout",
  ctx: SessionContext
): Transition {
  if (session.attempt >= session.config.maxAttempts) return finish(session, "failed", reason);
  let board: Session["board"];
  try {
    board = engineFor(session.config.type).generate(
      session.config.params,
      ctx.rng
    ) as Session["board"];
  } catch {
    return finish(session, "cancelled", "technical");
  }
  return done(
    bump(session, {
      status: "retrying",
      attemptId: null,
      board,
      clock: { ...NO_CLOCK, retryAtMs: ctx.now + LIMITS.retryDelayMs }
    })
  );
}

function startAttempt(session: Session, ctx: SessionContext, patch: Partial<Session> = {}) {
  const ms = durationMs(session.config);
  return bump(session, {
    ...patch,
    status: "running",
    attempt: session.attempt + 1,
    attemptId: ctx.newId(),
    clock: { ...NO_CLOCK, deadlineMs: ms === null ? null : ctx.now + ms }
  });
}

const expired = (session: Session, now: number) =>
  session.clock.deadlineMs !== null && now >= session.clock.deadlineMs;

/** Applique une intention. Pure : l'autorité appelle cette fonction dans une file sérialisée. */
export function applyIntent(
  session: Session | null,
  intent: Intent,
  ctx: SessionContext
): Transition {
  if (
    (intent.kind === "join" || intent.kind === "gm") &&
    intent.sessionId !== undefined &&
    intent.sessionId !== session?.id
  )
    return fail(session, "Session périmée.");
  switch (intent.kind) {
    case "launch": {
      if (!ctx.isGM) return fail(session, "Réservé au MJ.");
      if (session) return fail(session, "Une session est déjà ouverte : clore ou relancer.");
      try {
        return done(createSession(intent.config, ctx));
      } catch (error) {
        return fail(session, error instanceof Error ? error.message : "Lancement impossible.");
      }
    }
    case "join": {
      if (!session || session.status !== "inviting") return fail(session, "Inscription fermée.");
      if (ctx.isGM && !session.preview) return fail(session, "Le MJ observe la session.");
      return done(startAttempt(session, ctx, { participantUserId: ctx.userId }));
    }
    case "action": {
      if (!session) return fail(session, "Aucune session.");
      if (session.participantUserId !== ctx.userId)
        return fail(session, "Seul le participant peut jouer.");
      if (session.status !== "running") return fail(session, "La partie n'accepte pas d'action.");
      if (intent.attemptId !== session.attemptId) return fail(session, "Tentative périmée.");
      // L'expiration est prioritaire selon l'horloge de l'autorité.
      if (expired(session, ctx.now)) {
        const t = attemptFailed(session, "timeout", ctx);
        return { ...t, ok: false, error: "Temps écoulé." };
      }
      const engine = engineFor(session.config.type);
      const action = engine.parseAction(intent.action);
      if (!action) return fail(session, "Action invalide.");
      const step = engine.applyAction(session.board, action);
      if (step.rejected) return fail(session, "Action refusée.");
      const next = bump(session, { board: step.state as Session["board"] });
      return resolveOutcome(next, step.outcome, ctx);
    }
    case "gm":
      if (!ctx.isGM) return fail(session, "Réservé au MJ.");
      return gmCommand(session, intent.command, ctx);
  }
}

function resolveOutcome(session: Session, outcome: Outcome, ctx: SessionContext): Transition {
  if (outcome === "success") return finish(session, "success", "engine");
  if (outcome === "failure") return attemptFailed(session, "engine", ctx);
  return done(session);
}

function gmCommand(session: Session | null, command: GmCommand, ctx: SessionContext): Transition {
  if (!session) return fail(session, "Aucune session.");
  const s = session;
  const terminal = isTerminal(s.status);
  const step = LIMITS.timeStepSec * 1000;
  // L'échéance passée l'emporte sur une commande qui modifierait la tentative.
  if (
    (command === "pause" || command === "add-time" || command === "remove-time") &&
    s.status === "running" &&
    expired(s, ctx.now)
  )
    return { ...attemptFailed(s, "timeout", ctx), ok: false, error: "Temps écoulé." };
  switch (command) {
    case "pause": {
      if (s.status !== "running") return fail(s, "Rien à mettre en pause.");
      const remaining =
        s.clock.deadlineMs === null ? null : Math.max(0, s.clock.deadlineMs - ctx.now);
      return done(
        bump(s, {
          status: "paused",
          clock: { ...NO_CLOCK, pausedRemainingMs: remaining }
        })
      );
    }
    case "resume": {
      if (s.status !== "paused") return fail(s, "La partie n'est pas en pause.");
      const remaining = s.clock.pausedRemainingMs;
      return done(
        bump(s, {
          status: "running",
          clock: { ...NO_CLOCK, deadlineMs: remaining === null ? null : ctx.now + remaining }
        })
      );
    }
    case "add-time":
    case "remove-time": {
      if (!s.config.timer.enabled) return fail(s, "Pas de chronomètre.");
      const delta = command === "add-time" ? step : -step;
      if (s.status === "running" && s.clock.deadlineMs !== null) {
        const deadlineMs = s.clock.deadlineMs + delta;
        const next = bump(s, { clock: { ...s.clock, deadlineMs } });
        return deadlineMs <= ctx.now ? attemptFailed(next, "timeout", ctx) : done(next);
      }
      if (s.status === "paused" && s.clock.pausedRemainingMs !== null) {
        const pausedRemainingMs = Math.max(0, s.clock.pausedRemainingMs + delta);
        const next = bump(s, { clock: { ...s.clock, pausedRemainingMs } });
        return pausedRemainingMs === 0 ? attemptFailed(next, "timeout", ctx) : done(next);
      }
      return fail(s, "Aucun chronomètre en cours.");
    }
    case "force-success":
    case "force-failure":
      if (!["running", "paused", "retrying"].includes(s.status))
        return fail(s, "Aucune partie en cours.");
      return finish(s, command === "force-success" ? "success" : "failed", "gm");
    case "cancel":
      if (terminal) return fail(s, "La session est déjà terminée.");
      return finish(s, "cancelled", "gm");
    case "relaunch":
      try {
        // Nouvelle session (nouvel identifiant) : l'ancienne ne reçoit plus d'action.
        const next = createSession(s.config, ctx, { preview: s.preview, revision: s.revision + 1 });
        return {
          ...done(next),
          ended: terminal ? undefined : finish(s, "cancelled", "gm").session!
        };
      } catch (error) {
        return fail(s, error instanceof Error ? error.message : "Relance impossible.");
      }
    case "close":
      // Clore une partie non terminée équivaut à annuler puis fermer (§3.3).
      return {
        ...done(null, ["closed"]),
        ended: terminal ? undefined : finish(s, "cancelled", "gm").session!
      };
  }
}

/** Échéances gérées par l'autorité : expiration du chrono et fin de la transition. */
export function tick(session: Session | null, ctx: SessionContext): Transition | null {
  if (!session) return null;
  if (session.status === "running" && expired(session, ctx.now))
    return attemptFailed(session, "timeout", ctx);
  if (
    session.status === "retrying" &&
    session.clock.retryAtMs !== null &&
    ctx.now >= session.clock.retryAtMs
  )
    return done(startAttempt(session, ctx));
  return null;
}

/** Déconnexion d'un utilisateur : seul le départ du participant pendant la partie annule. */
export function disconnect(session: Session | null, userId: string): Transition | null {
  if (!session || session.participantUserId !== userId) return null;
  if (!["running", "paused", "retrying"].includes(session.status)) return null;
  return finish(session, "cancelled", "disconnect");
}

/** Temps restant affiché, borné à zéro. */
export function remainingMs(session: Session, now: number): number | null {
  if (session.status === "paused") return session.clock.pausedRemainingMs;
  if (session.status !== "running" || session.clock.deadlineMs === null) return null;
  return Math.max(0, session.clock.deadlineMs - now);
}
