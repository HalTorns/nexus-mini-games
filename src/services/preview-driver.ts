import {
  applyIntent,
  createSession,
  tick,
  type GameConfig,
  type Intent,
  type Session,
  type SessionContext,
  type Transition
} from "../domain";
import { cryptoRandom, serverNow, type Mirror } from "./session-service";
import { t, tr } from "../i18n";

/** Interface commune aux fenêtres de session : publique (autorité MJ) ou prévisualisation locale. */
export interface SessionDriver {
  readonly preview: boolean;
  mirror(): Mirror;
  run(intent: Intent): Promise<boolean>;
}

/**
 * Prévisualisation privée du MJ : mêmes moteurs et même interface, sans socket, sans invitation,
 * sans chat et sans son chez les autres. Le MJ est directement participant.
 */
export class PreviewDriver implements SessionDriver {
  readonly preview = true;
  #session: Session;
  #timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    config: GameConfig,
    private readonly onChange: () => void
  ) {
    this.#session = this.#autoJoin(createSession(config, this.#ctx(), { preview: true }));
    this.#timer = setInterval(() => {
      const t = tick(this.#session, this.#ctx());
      if (t) this.#apply(t);
    }, 100);
  }

  #ctx(): SessionContext {
    return {
      userId: game.user!.id,
      isGM: true,
      now: serverNow(),
      rng: cryptoRandom,
      newId: () => foundry.utils.randomID()
    };
  }

  #autoJoin(session: Session): Session {
    if (session.status !== "inviting") return session;
    return applyIntent(session, { kind: "join" }, this.#ctx()).session ?? session;
  }

  #apply(t: Transition) {
    if (t.session) this.#session = this.#autoJoin(t.session);
    this.onChange();
  }

  mirror(): Mirror {
    return { session: this.#session, lost: false };
  }

  run(intent: Intent): Promise<boolean> {
    if (intent.kind === "gm" && intent.command === "close") return Promise.resolve(true);
    const res = applyIntent(this.#session, intent, this.#ctx());
    this.#apply(res);
    if (!res.ok && res.error)
      ui.notifications?.warn(t("Prévisualisation : {error}", { error: tr(res.error) }));
    return Promise.resolve(res.ok);
  }

  dispose(): void {
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = null;
  }
}
