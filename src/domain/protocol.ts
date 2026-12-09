import { PROTOCOL_VERSION } from "./constants";
import { isId, isRecord, parseConfig, ValidationError } from "./config";
import { GM_COMMANDS, type GmCommand, type Intent, type Session } from "./session";

/** Taille maximale d'un message reçu (JSON), pour rejeter les charges abusives. */
export const MAX_MESSAGE_BYTES = 32_000;

export type Message =
  | { type: "intent"; messageId: string; intent: Intent }
  | { type: "reply"; messageId: string; ok: boolean; error?: string }
  | { type: "snapshot"; session: Session | null }
  | { type: "closed"; sessionId: string }
  | { type: "sync" };

export interface Envelope {
  protocolVersion: typeof PROTOCOL_VERSION;
  message: Message;
}

export const envelope = (message: Message): Envelope => ({
  protocolVersion: PROTOCOL_VERSION,
  message
});

export function parseIntent(raw: unknown): Intent {
  if (!isRecord(raw)) throw new ValidationError("intention");
  switch (raw.kind) {
    case "launch":
      return { kind: "launch", config: parseConfig(raw.config) };
    case "join":
      return { kind: "join", ...sessionRef(raw.sessionId) };
    case "action":
      if (!isId(raw.attemptId)) throw new ValidationError("tentative");
      return { kind: "action", attemptId: raw.attemptId, action: raw.action };
    case "gm":
      if (!GM_COMMANDS.includes(raw.command as GmCommand)) throw new ValidationError("commande");
      return { kind: "gm", command: raw.command as GmCommand, ...sessionRef(raw.sessionId) };
    default:
      throw new ValidationError("intention");
  }
}

/** Session visée (facultative) : une intention retardée ne s'applique pas à la session suivante. */
function sessionRef(v: unknown): { sessionId?: string } {
  if (v === undefined) return {};
  if (!isId(v)) throw new ValidationError("session");
  return { sessionId: v };
}

/** Contrôle de forme d'un message reçu par le socket. Renvoie null si invalide. */
export function parseMessage(raw: unknown): Message | null {
  if (!isRecord(raw) || raw.protocolVersion !== PROTOCOL_VERSION) return null;
  const m = raw.message;
  if (!isRecord(m)) return null;
  try {
    if (JSON.stringify(m).length > MAX_MESSAGE_BYTES) return null;
  } catch {
    return null;
  }
  try {
    switch (m.type) {
      case "intent":
        if (!isId(m.messageId)) return null;
        return { type: "intent", messageId: m.messageId, intent: parseIntent(m.intent) };
      case "reply":
        if (!isId(m.messageId)) return null;
        return {
          type: "reply",
          messageId: m.messageId,
          ok: m.ok === true,
          error: typeof m.error === "string" ? m.error.slice(0, 200) : undefined
        };
      case "closed":
        return isId(m.sessionId) ? { type: "closed", sessionId: m.sessionId } : null;
      case "snapshot":
        if (m.session === null) return { type: "snapshot", session: null };
        if (!isSessionShape(m.session)) return null;
        return { type: "snapshot", session: m.session };
      case "sync":
        return { type: "sync" };
      default:
        return null;
    }
  } catch {
    return null;
  }
}

/** Les snapshots ne viennent que de l'autorité (expéditeur vérifié) : contrôle de forme minimal. */
function isSessionShape(v: unknown): v is Session {
  if (!isRecord(v)) return false;
  return (
    isId(v.id) &&
    typeof v.revision === "number" &&
    typeof v.status === "string" &&
    isRecord(v.config) &&
    isRecord(v.clock) &&
    v.board !== undefined
  );
}
