import {
  DIFFICULTY_LABELS,
  isTerminal,
  MODULE_ID,
  remainingMs,
  STATUS_LABELS,
  TYPE_ICONS,
  TYPE_LABELS,
  type BreachState,
  type CircuitState,
  type GameType,
  type GmCommand,
  type Session,
  type SignalState
} from "../domain";
import { resultMessage, userName } from "../foundry/chat";
import type { SessionDriver } from "../services/preview-driver";
import { serverNow } from "../services/session-service";
import { DomApplication } from "./dom-application";
import { button, confirmTwice, h, icon } from "./dom";
import { BreachView } from "./views/breach-view";
import { CircuitView } from "./views/circuit-view";
import { SignalView } from "./views/signal-view";
import type { GameView } from "./views/view";
import { terminalLabel } from "../foundry/settings";
import { t } from "../i18n";

const formatClock = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

const RESULT_ICONS = {
  success: "fa-solid fa-circle-check",
  failed: "fa-solid fa-circle-xmark",
  cancelled: "fa-solid fa-ban"
} as const;

interface GmButton {
  command: GmCommand;
  label: string;
  icon: string;
  confirm?: string;
  el?: HTMLButtonElement;
}

/**
 * Fenêtre de session, identique pour tous : invitation, plateau, résultat. Les spectateurs voient
 * le même plateau sans contrôle ; le MJ a en plus la barre de commandes. Fermeture ordinaire
 * impossible pendant une session publique (sauf autorité perdue) ; la prévisualisation se ferme
 * librement.
 */
export class SessionApp extends DomApplication {
  static override DEFAULT_OPTIONS = {
    classes: ["nexus-mini-games", "nmg-session"],
    window: { title: "Mini-jeu", icon: "fa-solid fa-terminal", resizable: true },
    position: { width: 760, height: 720 }
  };

  #allowClose = false;
  #els!: {
    terminal: HTMLElement;
    name: HTMLElement;
    participant: HTMLElement;
    attempt: HTMLElement;
    status: HTMLElement;
    clock: HTMLElement;
    role: HTMLElement;
    invite: HTMLElement;
    stage: HTMLElement;
    overlay: HTMLElement;
    result: HTMLElement;
    gm: HTMLElement;
    lost: HTMLElement;
  };
  #view: GameView<unknown> | null = null;
  #viewKey = "";
  #clockTimer: ReturnType<typeof setInterval> | null = null;
  #gmButtons: GmButton[] = [];

  constructor(
    readonly driver: SessionDriver,
    private readonly onDismiss: () => void = () => undefined
  ) {
    super({ id: driver.preview ? "nmg-preview" : "nmg-session" } as never);
  }

  get session(): Session | null {
    return this.driver.mirror().session;
  }

  override get title(): string {
    const s = this.session;
    const name = s ? `${terminalLabel(s.config)} · ${s.config.name}` : t("Mini-jeu");
    return this.driver.preview ? `${t("Prévisualisation")} · ${name}` : name;
  }

  /** Fermeture autorisée par la clôture MJ, l'autorité perdue ou la prévisualisation. */
  async forceClose(): Promise<void> {
    this.#allowClose = true;
    await this.close();
  }

  #closable(): boolean {
    return this.#allowClose || this.driver.preview || this.driver.mirror().lost || !this.session;
  }

  override close(options?: Parameters<DomApplication["close"]>[0]) {
    if (!this.#closable()) return Promise.resolve(this);
    return super.close(options);
  }

  protected build(content: HTMLElement): void {
    const field = (label: string) => {
      const value = h("span", { class: "nmg-head__value" });
      return {
        value,
        el: h(
          "div",
          { class: "nmg-head__item" },
          h("span", { class: "nmg-head__label", text: label }),
          value
        )
      };
    };
    const terminal = field(t("Terminal"));
    const name = field(t("Défi"));
    const participant = field(t("Participant"));
    const attempt = field(t("Tentative"));
    const status = field(t("Statut"));
    const clock = h("div", { class: "nmg-clock", role: "timer", "aria-live": "off" });
    const role = h("p", { class: "nmg-role" });
    const invite = h("section", { class: "nmg-invite" });
    const stage = h("section", { class: "nmg-stage" });
    const overlay = h("div", { class: "nmg-overlay", role: "status" });
    const result = h("section", { class: "nmg-result", role: "status" });
    const gm = h("footer", { class: "nmg-gm" });
    const lost = h("section", { class: "nmg-lost", role: "alert" });
    stage.append(overlay);
    content.append(
      h(
        "div",
        { class: "nmg-shell" },
        h(
          "header",
          { class: "nmg-head" },
          terminal.el,
          name.el,
          participant.el,
          attempt.el,
          status.el,
          clock
        ),
        role,
        lost,
        invite,
        result,
        stage,
        gm
      )
    );
    this.#els = {
      terminal: terminal.value,
      name: name.value,
      participant: participant.value,
      attempt: attempt.value,
      status: status.value,
      clock,
      role,
      invite,
      stage,
      overlay,
      result,
      gm,
      lost
    };
    this.#buildGmBar();
    this.#clockTimer = setInterval(() => this.#updateClock(), 200);
  }

  #buildGmBar(): void {
    const gm = this.#els.gm;
    gm.replaceChildren();
    this.#gmButtons = [];
    if (this.driver.preview) {
      const again = button("preview-new", t("Nouveau défi"), "fa-solid fa-shuffle");
      again.addEventListener(
        "click",
        () => void this.driver.run({ kind: "gm", command: "relaunch", sessionId: this.session?.id })
      );
      const close = button("preview-close", t("Fermer"), "fa-solid fa-xmark");
      close.addEventListener("click", () => void this.forceClose());
      gm.append(
        h("span", { class: "nmg-gm__label", text: t("Prévisualisation locale") }),
        again,
        close
      );
      return;
    }
    if (!game.user?.isGM) return;
    const step = 10;
    this.#gmButtons = [
      { command: "pause", label: t("Pause"), icon: "fa-solid fa-pause" },
      { command: "resume", label: t("Reprendre"), icon: "fa-solid fa-play" },
      { command: "remove-time", label: `−${step} s`, icon: "fa-solid fa-minus" },
      { command: "add-time", label: `+${step} s`, icon: "fa-solid fa-plus" },
      {
        command: "force-success",
        label: t("Forcer réussite"),
        icon: "fa-solid fa-circle-check",
        confirm: t("Confirmer la réussite")
      },
      {
        command: "force-failure",
        label: t("Forcer échec"),
        icon: "fa-solid fa-circle-xmark",
        confirm: t("Confirmer l'échec")
      },
      {
        command: "cancel",
        label: t("Annuler"),
        icon: "fa-solid fa-ban",
        confirm: t("Confirmer l'annulation")
      },
      {
        command: "relaunch",
        label: t("Relancer"),
        icon: "fa-solid fa-rotate",
        confirm: t("Confirmer la relance")
      },
      { command: "close", label: t("Clore la session"), icon: "fa-solid fa-door-closed" }
    ];
    for (const b of this.#gmButtons) {
      b.el = button(b.command, b.label, b.icon, { "aria-label": b.label });
      b.el.addEventListener("click", (event) => {
        const target = event.currentTarget as HTMLButtonElement;
        const confirm =
          b.command === "close" && !this.#terminal() ? t("Annuler et fermer ?") : b.confirm;
        if (confirm && !confirmTwice(target, confirm)) return;
        void this.driver.run({ kind: "gm", command: b.command, sessionId: this.session?.id });
      });
      gm.append(b.el);
    }
  }

  #terminal(): boolean {
    const s = this.session;
    return !!s && isTerminal(s.status);
  }

  #isParticipant(s: Session): boolean {
    return s.participantUserId === game.user?.id;
  }

  #mountView(s: Session): void {
    const key = `${s.id}:${s.config.type}`;
    if (key === this.#viewKey && this.#view) return;
    this.#view?.destroy();
    this.#viewKey = key;
    const api = {
      act: (action: unknown) => {
        const current = this.session;
        if (!current?.attemptId) return Promise.resolve(false);
        return this.driver.run({ kind: "action", attemptId: current.attemptId, action });
      }
    };
    const views: Record<GameType, () => GameView<unknown>> = {
      "circuit-routing": () => new CircuitView(api) as GameView<unknown>,
      "data-breach": () => new BreachView(api) as GameView<unknown>,
      "signal-sync": () => new SignalView(api) as GameView<unknown>
    };
    this.#view = views[s.config.type]();
    const holder = h("div", { class: "nmg-board" });
    this.#els.stage.prepend(holder);
    this.#els.stage.querySelectorAll(".nmg-board").forEach((el) => el !== holder && el.remove());
    this.#view.mount(holder);
  }

  protected update(): void {
    const mirror = this.driver.mirror();
    const s = mirror.session;
    const root = this.element;
    root.classList.toggle("nmg-locked", !this.#closable());
    const els = this.#els;
    if (!s) return;
    const c = s.config;
    els.terminal.textContent = terminalLabel(c);
    els.name.textContent = c.name;
    els.participant.textContent = s.participantUserId ? userName(s.participantUserId) : "—";
    els.attempt.textContent = s.attempt ? `${s.attempt}/${c.maxAttempts}` : `0/${c.maxAttempts}`;
    els.status.textContent = t(STATUS_LABELS[s.status]);
    els.status.dataset.status = s.status;
    const titleEl = root.querySelector(".window-title");
    if (titleEl) titleEl.textContent = this.title;

    const participant = this.#isParticipant(s);
    els.role.textContent = this.driver.preview
      ? t("Prévisualisation : vous seul voyez ce défi.")
      : participant
        ? t("Vous participez")
        : s.status === "inviting"
          ? t("Invitation ouverte")
          : t("Spectateur");
    els.role.dataset.role = participant ? "participant" : "spectator";

    // Autorité perdue : fenêtre récupérable.
    els.lost.hidden = !mirror.lost;
    if (mirror.lost && !els.lost.childElementCount) {
      const close = button("lost-close", t("Fermer"), "fa-solid fa-xmark");
      close.addEventListener("click", () => {
        this.onDismiss();
        void this.forceClose();
      });
      els.lost.append(
        icon("fa-solid fa-plug-circle-xmark"),
        h("p", { text: t("Liaison avec le MJ perdue : la session est interrompue.") }),
        close
      );
    } else if (!mirror.lost) els.lost.replaceChildren();

    // Invitation
    const inviting = s.status === "inviting";
    els.invite.hidden = !inviting;
    if (inviting) this.#renderInvite(s);

    // Plateau
    const showBoard = !inviting;
    els.stage.hidden = !showBoard;
    if (showBoard) {
      this.#mountView(s);
      const interactive = participant && s.status === "running" && !mirror.lost;
      this.#view?.update(s.board as CircuitState & BreachState & SignalState, interactive);
      els.overlay.hidden = !(s.status === "paused" || s.status === "retrying");
      els.overlay.textContent = s.status === "paused" ? t("Pause") : t("Tentative suivante…");
    }

    // Résultat
    els.result.hidden = !s.result;
    if (s.result) this.#renderResult(s);

    // Barre MJ
    const terminal = isTerminal(s.status);
    const live = ["running", "paused", "retrying"].includes(s.status);
    for (const b of this.#gmButtons) {
      if (!b.el) continue;
      const enabled: Record<GmCommand, boolean> = {
        pause: s.status === "running",
        resume: s.status === "paused",
        "add-time": c.timer.enabled && (s.status === "running" || s.status === "paused"),
        "remove-time": c.timer.enabled && (s.status === "running" || s.status === "paused"),
        "force-success": live,
        "force-failure": live,
        cancel: !terminal,
        relaunch: true,
        close: true
      };
      b.el.disabled = mirror.lost || !enabled[b.command];
      b.el.hidden =
        (b.command === "pause" && s.status === "paused") ||
        (b.command === "resume" && s.status !== "paused");
    }
    this.#updateClock();
  }

  #renderInvite(s: Session): void {
    const c = s.config;
    const join = button("join", t("Participer"), "fa-solid fa-right-to-bracket", {
      class: "nmg-primary"
    });
    join.addEventListener("click", async () => {
      join.disabled = true;
      const ok = await this.driver.run({ kind: "join", sessionId: this.session?.id });
      if (!ok) join.disabled = false;
    });
    const rows: [string, string][] = [
      [t("Type"), t(TYPE_LABELS[c.type])],
      [t("Difficulté"), t(DIFFICULTY_LABELS[c.difficulty])],
      [t("Durée"), c.timer.enabled ? `${c.timer.durationSec} s` : t("Sans limite")],
      [t("Tentatives"), String(c.maxAttempts)]
    ];
    this.#els.invite.replaceChildren(
      illustration(c.type),
      h("h2", { text: c.name }),
      h("p", { class: "nmg-muted", text: terminalLabel(c) }),
      h(
        "dl",
        { class: "nmg-invite__facts" },
        ...rows.flatMap(([k, v]) => [h("dt", { text: k }), h("dd", { text: v })])
      ),
      game.user?.isGM
        ? h("p", { class: "nmg-muted", text: t("En attente de l'inscription d'un joueur…") })
        : h(
            "div",
            { class: "nmg-invite__actions" },
            join,
            h("p", {
              class: "nmg-muted",
              text: t("Premier inscrit, premier participant. Le défi démarre immédiatement.")
            })
          )
    );
  }

  #renderResult(s: Session): void {
    const r = s.result!;
    const label = { success: t("Réussite"), failed: t("Échec"), cancelled: t("Annulé") }[r.status];
    const extra =
      r.reason === "gm" && r.status !== "cancelled"
        ? t(" (décision du MJ)")
        : r.reason === "disconnect"
          ? t(" (participant déconnecté)")
          : r.reason === "timeout"
            ? t(" (temps écoulé)")
            : "";
    this.#els.result.dataset.status = r.status;
    const parts: (HTMLElement | null)[] = [
      h(
        "div",
        { class: "nmg-result__head" },
        icon(RESULT_ICONS[r.status]),
        h("strong", { text: label + extra })
      ),
      h("p", { class: "nmg-result__message", text: resultMessage(s) }),
      h("p", {
        class: "nmg-muted",
        text: `${userName(s.participantUserId)} · ${t("tentatives {used}/{max}", { used: r.attemptsUsed, max: s.config.maxAttempts })}`
      }),
      r.optionalObjectives.length
        ? h("p", {
            class: "nmg-result__extra",
            text: t("Objectifs secondaires : {list}", { list: r.optionalObjectives.join(", ") })
          })
        : null,
      !game.user?.isGM && !this.driver.preview
        ? h("p", { class: "nmg-muted", text: t("Le MJ fermera la session.") })
        : null
    ];
    this.#els.result.replaceChildren(...parts.filter((p): p is HTMLElement => p !== null));
  }

  #updateClock(): void {
    const s = this.session;
    const clock = this.#els?.clock;
    if (!s || !clock) return;
    if (!s.config.timer.enabled) {
      clock.hidden = true;
      return;
    }
    clock.hidden = false;
    const ms = remainingMs(s, serverNow());
    const shown =
      ms ??
      (s.status === "inviting" || s.status === "retrying" ? s.config.timer.durationSec * 1000 : 0);
    clock.textContent = formatClock(shown);
    clock.classList.toggle("is-low", ms !== null && ms <= 10_000 && s.status === "running");
    clock.classList.toggle("is-paused", s.status === "paused");
  }

  protected override teardown(): void {
    if (this.#clockTimer) clearInterval(this.#clockTimer);
    this.#clockTimer = null;
    this.#view?.destroy();
    this.#view = null;
    this.#viewKey = "";
    this.#allowClose = false;
  }
}

/** Illustration du type de jeu ; repli sur l'icône si l'image manque. */
function illustration(type: GameType): HTMLElement {
  const fallback = h("div", { class: "nmg-invite__icon" }, icon(TYPE_ICONS[type]));
  const img = h("img", {
    class: "nmg-invite__art",
    src: `modules/${MODULE_ID}/assets/illustrations/${type}.webp`,
    alt: ""
  });
  img.addEventListener("error", () => img.replaceWith(fallback), { once: true });
  return img;
}
