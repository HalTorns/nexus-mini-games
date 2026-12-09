import {
  DIFFICULTY_LABELS,
  DEFAULT_FAILURE_MESSAGE,
  DEFAULT_SUCCESS_MESSAGE,
  terminalName,
  TYPE_LABELS,
  type Session
} from "../domain";

export function escapeHTML(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!
  );
}

export const userName = (id: string | null) => (id && game.users?.get(id)?.name) || "Personne";

/** Message narratif du résultat (repli localisé si le MJ n'en a pas saisi). */
export function resultMessage(session: Session): string {
  const r = session.result;
  if (!r) return "";
  if (r.status === "cancelled") return "Session annulée.";
  const custom =
    r.status === "success" ? session.config.successMessage : session.config.failureMessage;
  return (
    custom.trim() || (r.status === "success" ? DEFAULT_SUCCESS_MESSAGE : DEFAULT_FAILURE_MESSAGE)
  );
}

const STATUS = { success: "Réussite", failed: "Échec", cancelled: "Annulé" } as const;
const ICONS = {
  success: "fa-solid fa-circle-check",
  failed: "fa-solid fa-circle-xmark",
  cancelled: "fa-solid fa-ban"
} as const;

/** Un seul message public par session terminale, créé par l'autorité ; texte échappé. */
export async function postResult(session: Session): Promise<void> {
  const r = session.result;
  if (!r || session.preview) return;
  const c = session.config;
  const lines = [
    `<p class="nmg-chat__meta">${escapeHTML(TYPE_LABELS[c.type])} · ${escapeHTML(DIFFICULTY_LABELS[c.difficulty])}</p>`,
    `<p><strong>Participant :</strong> ${escapeHTML(userName(session.participantUserId))}</p>`,
    `<p><strong>Tentatives :</strong> ${r.attemptsUsed} / ${c.maxAttempts}</p>`,
    `<p class="nmg-chat__message">${escapeHTML(resultMessage(session))}</p>`
  ];
  if (r.optionalObjectives.length)
    lines.push(
      `<p><strong>Objectifs secondaires :</strong> ${r.optionalObjectives.map(escapeHTML).join(", ")}</p>`
    );
  const content = `<div class="nmg-chat nmg-chat--${r.status}">
  <header><i class="${ICONS[r.status]}" aria-hidden="true"></i> <span>${STATUS[r.status]}</span></header>
  <h3>${escapeHTML(c.name)} <small>${escapeHTML(terminalName(c))}</small></h3>
  ${lines.join("\n  ")}
</div>`;
  await ChatMessage.create({ content, speaker: { alias: terminalName(c) } } as never);
}
