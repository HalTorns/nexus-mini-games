import {
  applyIntent,
  disconnect,
  envelope,
  isTerminal,
  MODULE_ID,
  parseIntent,
  parseMessage,
  tick,
  ValidationError,
  type Intent,
  type Message,
  type RandomSource,
  type Session,
  type SessionContext,
  type Transition
} from "../domain";
import { postResult } from "../foundry/chat";
import { N_, t, tr } from "../i18n";

const CHANNEL = `module.${MODULE_ID}`;
const TIMEOUT_MS = 8_000;
const TICK_MS = 100;
const DEDUP_MAX = 500;
/** Débit maximal d'intentions par utilisateur (les sliders sont coalescés côté client). */
const RATE_PER_SEC = 40;

export interface Reply {
  ok: boolean;
  error?: string;
}

/** Vue locale de la session publique, telle que diffusée par l'autorité. */
export interface Mirror {
  session: Session | null;
  /** Autorité perdue (déconnexion du MJ, rechargement) : la fenêtre peut être fermée. */
  lost: boolean;
}

type Listener = (mirror: Mirror, previous: Mirror) => void;

export const serverNow = (): number => game.time?.serverTime ?? Date.now();

export const cryptoRandom: RandomSource = {
  next() {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return buffer[0]! / 2 ** 32;
  }
};

const newId = () => foundry.utils.randomID();

/**
 * Transport et autorité de la session publique.
 *
 * L'autorité est le client MJ qui détient la session (le MJ actif de Foundry au lancement). Elle
 * seule applique les intentions, dans une file sérialisée, puis diffuse des snapshots complets
 * versionnés. L'expéditeur d'un message socket est attesté par le serveur Foundry (dernier argument
 * du gestionnaire, mesuré au P0 de Ship Command) : on n'utilise jamais un userId déclaré par le
 * client. Aucune reprise après rechargement : l'état n'existe qu'en mémoire.
 */
export class SessionService {
  #mirror: Mirror = { session: null, lost: false };
  /** Session détenue par ce client s'il en est l'autorité. */
  #owned: Session | null = null;
  #queue: Promise<unknown> = Promise.resolve();
  readonly #seen: string[] = [];
  readonly #rate = new Map<string, { at: number; count: number }>();
  readonly #pending = new Map<string, (reply: Reply) => void>();
  readonly #listeners = new Set<Listener>();
  readonly #posted = new Set<string>();
  #timer: ReturnType<typeof setInterval> | null = null;

  get mirror(): Mirror {
    return this.#mirror;
  }

  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  start(): void {
    game.socket?.on(CHANNEL, this.#receive);
    this.#timer ??= setInterval(this.#tick, TICK_MS);
    // Arrivée en cours de session : demander l'état à tous ; seul le détenteur répond.
    this.#emit({ type: "sync" });
  }

  stop(): void {
    game.socket?.off(CHANNEL, this.#receive);
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = null;
  }

  /** Destinataire des intentions : l'autorité de la session connue, sinon le MJ actif. */
  #authorityId(): string | null {
    const owner = this.#mirror.session?.authorityUserId;
    if (owner && !this.#mirror.lost && game.users?.get(owner)?.active) return owner;
    return game.users?.activeGM?.id ?? null;
  }

  /** Envoie une intention à l'autorité. Ne lève jamais : renvoie une réponse. */
  send(intent: Intent): Promise<Reply> {
    const authority = this.#authorityId();
    if (!authority) return Promise.resolve({ ok: false, error: N_("Aucun MJ connecté.") });
    const messageId = newId();
    if (authority === game.user?.id) return this.#enqueue(intent, authority, messageId);
    return new Promise((resolve) => {
      const timer = setTimeout(
        () => finish({ ok: false, error: N_("Le MJ ne répond pas.") }),
        TIMEOUT_MS
      );
      const finish = (reply: Reply) => {
        clearTimeout(timer);
        this.#pending.delete(messageId);
        resolve(reply);
      };
      this.#pending.set(messageId, finish);
      this.#emit({ type: "intent", messageId, intent }, [authority]);
    });
  }

  /** Commande d'intention sans attente de réponse visible (actions de jeu fréquentes). */
  async run(intent: Intent): Promise<boolean> {
    const reply = await this.send(intent);
    if (!reply.ok && reply.error) ui.notifications?.warn(`${t("Mini-jeux")} : ${tr(reply.error)}`);
    return reply.ok;
  }

  #emit(message: Message, recipients?: string[]): void {
    try {
      game.socket?.emit(CHANNEL, envelope(message), recipients ? { recipients } : {});
    } catch (error) {
      console.warn(`${MODULE_ID} | envoi impossible`, error);
    }
  }

  readonly #receive = (...args: unknown[]): void => {
    const senderId = args.at(-1);
    if (typeof senderId !== "string" || !game.users?.get(senderId)) return;
    const message = parseMessage(args[0]);
    if (!message) return;
    // Seul un MJ peut publier un état ou une clôture : un joueur ne peut pas se poser en arbitre.
    const fromGM = game.users.get(senderId)?.isGM === true;
    switch (message.type) {
      case "reply":
        this.#pending.get(message.messageId)?.({ ok: message.ok, error: message.error });
        return;
      case "snapshot":
        if (!fromGM) return;
        return this.#acceptSnapshot(message.session, senderId);
      case "closed":
        if (
          fromGM &&
          this.#mirror.session?.id === message.sessionId &&
          senderId === this.#mirror.session.authorityUserId
        )
          this.#setMirror({ session: null, lost: false });
        return;
      case "sync":
        if (this.#limited(senderId)) return;
        if (this.#owned) this.#emit({ type: "snapshot", session: this.#owned }, [senderId]);
        else if (game.users?.activeGM?.isSelf)
          this.#emit({ type: "snapshot", session: null }, [senderId]);
        return;
      case "intent":
        if (!this.#isAuthority()) return;
        if (this.#limited(senderId)) {
          this.#emit(
            {
              type: "reply",
              messageId: message.messageId,
              ok: false,
              error: N_("Trop de requêtes.")
            },
            [senderId]
          );
          return;
        }
        void this.#enqueue(message.intent, senderId, message.messageId).then((reply) =>
          this.#emit({ type: "reply", messageId: message.messageId, ...reply }, [senderId])
        );
    }
  };

  /** Détenteur de la session, sinon le MJ actif (lancement ou refus motivé). */
  #isAuthority(): boolean {
    if (this.#owned) return this.#owned.authorityUserId === game.user?.id;
    return game.users?.activeGM?.isSelf === true;
  }

  #acceptSnapshot(session: Session | null, senderId: string): void {
    const current = this.#mirror.session;
    if (session === null) {
      // L'autorité n'a plus de session (rechargement) : la fenêtre locale devient récupérable.
      if (current && current.authorityUserId === senderId && !this.#mirror.lost)
        this.#setMirror({ session: current, lost: true });
      return;
    }
    if (session.authorityUserId !== senderId) return;
    if (
      current &&
      !this.#mirror.lost &&
      current.authorityUserId === senderId &&
      session.revision <= current.revision
    )
      return;
    this.#setMirror({ session, lost: false });
  }

  #setMirror(mirror: Mirror): void {
    const previous = this.#mirror;
    this.#mirror = mirror;
    for (const listener of this.#listeners) listener(mirror, previous);
  }

  #enqueue(raw: Intent, senderId: string, messageId: string): Promise<Reply> {
    const result = this.#queue.then(() => this.#handle(raw, senderId, messageId));
    this.#queue = result.catch(() => undefined);
    return result.catch((error: unknown) => ({
      ok: false,
      error: error instanceof Error ? error.message : N_("Erreur technique.")
    }));
  }

  #limited(userId: string): boolean {
    const now = Date.now();
    const entry = this.#rate.get(userId);
    if (!entry || now - entry.at >= 1000) {
      this.#rate.set(userId, { at: now, count: 1 });
      return false;
    }
    entry.count++;
    return entry.count > RATE_PER_SEC;
  }

  #context(userId: string, isGM: boolean): SessionContext {
    return {
      userId,
      isGM,
      authorityUserId: game.user!.id,
      now: serverNow(),
      rng: cryptoRandom,
      newId
    };
  }

  async #handle(raw: Intent, senderId: string, messageId: string): Promise<Reply> {
    const sender = game.users?.get(senderId);
    if (!sender?.active) return { ok: false, error: N_("Émetteur inconnu.") };
    const key = `${senderId}:${messageId}`;
    if (this.#seen.includes(key)) return { ok: false, error: N_("Requête déjà traitée.") };
    this.#seen.push(key);
    if (this.#seen.length > DEDUP_MAX) this.#seen.shift();
    let intent: Intent;
    try {
      intent = parseIntent(raw);
    } catch (error) {
      return {
        ok: false,
        error:
          error instanceof ValidationError
            ? `${N_("Requête invalide")} (${error.message}).`
            : N_("Requête invalide.")
      };
    }
    if (intent.kind === "launch" && !this.#owned && !game.users?.activeGM?.isSelf)
      return { ok: false, error: N_("Le MJ actif a changé : réessayez.") };
    const transition = applyIntent(
      this.#owned,
      intent,
      this.#context(senderId, sender.isGM === true)
    );
    await this.#commit(transition);
    return transition.ok ? { ok: true } : { ok: false, error: transition.error };
  }

  /** Adopte le nouvel état, diffuse et publie le résultat une seule fois par session. */
  async #commit(transition: Transition): Promise<void> {
    const before = this.#owned;
    const after = transition.session;
    if (after === before) return;
    this.#owned = after;
    if (after) {
      this.#emit({ type: "snapshot", session: after });
      this.#setMirror({ session: after, lost: false });
    } else {
      if (before) this.#emit({ type: "closed", sessionId: before.id });
      this.#setMirror({ session: null, lost: false });
    }
    const final = transition.ended ?? (transition.events.includes("final") ? after : null);
    if (final && !this.#posted.has(final.id)) {
      this.#posted.add(final.id);
      // Hors file : un chat lent ne retarde pas les intentions suivantes (inscriptions).
      void postResult(final).catch((error: unknown) =>
        console.error(`${MODULE_ID} | message de résultat`, error)
      );
    }
  }

  readonly #tick = (): void => {
    if (!this.#owned) return;
    const owned = this.#owned;
    void (this.#queue = this.#queue.then(async () => {
      if (this.#owned !== owned) return;
      const transition = tick(owned, this.#context(game.user!.id, true));
      if (transition) await this.#commit(transition);
    }));
  };

  /** Connexions : départ du participant (annulation) ou de l'autorité (fenêtre récupérable). */
  onUserConnected(userId: string, connected: boolean): void {
    if (connected) return;
    if (this.#owned) {
      const sessionId = this.#owned.id;
      void (this.#queue = this.#queue.then(async () => {
        if (this.#owned?.id !== sessionId) return;
        const transition = disconnect(this.#owned, userId);
        if (transition) await this.#commit(transition);
      }));
    }
    const session = this.#mirror.session;
    if (session && session.authorityUserId === userId && !this.#mirror.lost)
      this.#setMirror({ session, lost: true });
  }

  /** Fermeture locale de secours, possible seulement quand l'autorité est perdue. */
  dismissLost(): void {
    if (this.#mirror.lost) this.#setMirror({ session: null, lost: false });
  }

  get isActiveSession(): boolean {
    const s = this.#mirror.session;
    return !!s && !this.#mirror.lost;
  }

  get isRunning(): boolean {
    const s = this.#mirror.session;
    return !!s && !this.#mirror.lost && !isTerminal(s.status);
  }
}
