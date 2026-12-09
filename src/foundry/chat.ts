import {
  DEFAULT_FAILURE_MESSAGE,
  DEFAULT_SUCCESS_MESSAGE,
  DIFFICULTY_LABELS,
  MODULE_ID,
  TYPE_LABELS,
  type Difficulty,
  type GameType,
  type Session
} from "../domain";
import { t } from "../i18n";
import { chatMode, terminalLabel, worldFailureMessage, worldSuccessMessage } from "./settings";

export function escapeHTML(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!
  );
}

export const userName = (id: string | null) => (id && game.users?.get(id)?.name) || t("Personne");

type Status = "success" | "failed" | "cancelled";

/** Message saisi (jeu ou réglage monde) ; vide : texte du module, traduit pour le lecteur. */
function narrative(status: Status, success: string, failure: string): string {
  if (status === "cancelled") return t("Session annulée.");
  const custom = status === "success" ? success : failure;
  return (
    custom.trim() || t(status === "success" ? DEFAULT_SUCCESS_MESSAGE : DEFAULT_FAILURE_MESSAGE)
  );
}

/** Message du jeu, sinon message par défaut du monde (lu maintenant). */
const frozen = (custom: string, worldDefault: () => string) => custom.trim() || worldDefault();

/** Message narratif du résultat (repli localisé si le MJ n'en a pas saisi). */
export function resultMessage(session: Session): string {
  const r = session.result;
  if (!r) return "";
  return narrative(
    r.status,
    frozen(session.config.successMessage, worldSuccessMessage),
    frozen(session.config.failureMessage, worldFailureMessage)
  );
}

const STATUS = { success: "Réussite", failed: "Échec", cancelled: "Annulé" } as const;
const ICONS = {
  success: "fa-solid fa-circle-check",
  failed: "fa-solid fa-circle-xmark",
  cancelled: "fa-solid fa-ban"
} as const;

/** Données du message de chat (drapeau) : le contenu est reconstruit dans la langue de chaque lecteur. */
export interface ChatData {
  status: Status;
  type: GameType;
  difficulty: Difficulty;
  name: string;
  terminal: string;
  participant: string;
  attemptsUsed: number;
  maxAttempts: number;
  successMessage: string;
  failureMessage: string;
  optionalObjectives: string[];
}

export function chatHtml(d: ChatData): string {
  const lines = [
    `<p class="nmg-chat__meta">${escapeHTML(t(TYPE_LABELS[d.type]))} · ${escapeHTML(t(DIFFICULTY_LABELS[d.difficulty]))}</p>`,
    `<p><strong>${escapeHTML(t("Participant :"))}</strong> ${escapeHTML(d.participant)}</p>`,
    `<p><strong>${escapeHTML(t("Tentatives :"))}</strong> ${Number(d.attemptsUsed)} / ${Number(d.maxAttempts)}</p>`,
    `<p class="nmg-chat__message">${escapeHTML(narrative(d.status, d.successMessage, d.failureMessage))}</p>`
  ];
  if (d.optionalObjectives.length)
    lines.push(
      `<p><strong>${escapeHTML(t("Objectifs secondaires :"))}</strong> ${d.optionalObjectives.map(escapeHTML).join(", ")}</p>`
    );
  return `<div class="nmg-chat nmg-chat--${d.status}">
  <header><i class="${ICONS[d.status]}" aria-hidden="true"></i> <span>${escapeHTML(t(STATUS[d.status]))}</span></header>
  <h3>${escapeHTML(d.name)} <small>${escapeHTML(d.terminal)}</small></h3>
  ${lines.join("\n  ")}
</div>`;
}

/** Un seul message par session terminale, créé par l'autorité ; texte échappé. Réglage « Résultat dans le chat ». */
export async function postResult(session: Session): Promise<void> {
  const r = session.result;
  if (!r || session.preview) return;
  const mode = chatMode();
  if (mode === "none") return;
  const c = session.config;
  const data: ChatData = {
    status: r.status,
    type: c.type,
    difficulty: c.difficulty,
    name: c.name,
    terminal: c.terminalName.trim(),
    participant: session.participantUserId
      ? (game.users?.get(session.participantUserId)?.name ?? "")
      : "",
    attemptsUsed: r.attemptsUsed,
    maxAttempts: c.maxAttempts,
    // Figés à la publication : changer le réglage du monde ne réécrit pas les anciens messages.
    successMessage: frozen(c.successMessage, worldSuccessMessage),
    failureMessage: frozen(c.failureMessage, worldFailureMessage),
    optionalObjectives: r.optionalObjectives
  };
  const whisper = mode === "gm" ? (game.users?.filter((u) => u.isGM).map((u) => u.id!) ?? []) : [];
  await ChatMessage.create({
    content: chatHtml(withLabels(data, c.type)),
    speaker: { alias: terminalLabel(c) },
    whisper,
    flags: { [MODULE_ID]: { chat: data } }
  } as never);
}

/** Libellés traduits pour ce lecteur (terminal par défaut, participant inconnu). */
function withLabels(d: ChatData, type: GameType): ChatData {
  return {
    ...d,
    terminal: terminalLabel({ terminalName: d.terminal, type } as never),
    participant: d.participant || t("Personne")
  };
}

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const isText = (v: unknown): v is string => typeof v === "string";

/** Drapeau lu d'un message : un joueur peut en créer un, donc tout est vérifié avant usage. */
export function parseChatData(raw: unknown): ChatData | null {
  if (typeof raw !== "object" || raw === null) return null;
  const d = raw as Record<string, unknown>;
  if (
    !Object.hasOwn(STATUS, d.status as string) ||
    !Object.hasOwn(TYPE_LABELS, d.type as string) ||
    !Object.hasOwn(DIFFICULTY_LABELS, d.difficulty as string) ||
    ![d.name, d.terminal, d.participant, d.successMessage, d.failureMessage].every(isText) ||
    !isCount(d.attemptsUsed) ||
    !isCount(d.maxAttempts) ||
    !Array.isArray(d.optionalObjectives) ||
    !d.optionalObjectives.every(isText)
  )
    return null;
  return d as unknown as ChatData;
}

/** Hook renderChatMessageHTML : réécrit le résultat dans la langue du lecteur (auteur MJ seulement). */
export function localizeChat(message: ChatMessage.Implementation, html: HTMLElement) {
  if (!message.author?.isGM) return;
  const flag = (message.flags as Record<string, { chat?: unknown } | undefined>)[MODULE_ID];
  const box = html.querySelector(".nmg-chat");
  const d = parseChatData(flag?.chat);
  if (!box || !d) return;
  box.outerHTML = chatHtml(withLabels(d, d.type));
}
