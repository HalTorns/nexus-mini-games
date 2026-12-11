import "./styles/main.css";
import { isTerminal, MODULE_ID, type GameConfig } from "./domain";
import { playResult } from "./foundry/audio";
import { LibraryRepository } from "./foundry/library";
import { PreviewDriver, type SessionDriver } from "./services/preview-driver";
import { SessionService, type Mirror } from "./services/session-service";
import { EditorApp } from "./ui/editor-app";
import { localizeChat } from "./foundry/chat";
import { autoOpenMode, registerModuleSettings, terminalLabel } from "./foundry/settings";
import { initLanguage, registerLanguageSetting, t } from "./i18n";
import { registerFabSettings } from "./ui/fab-settings";
import {
  mountFloatingButton,
  refreshFloatingButton,
  registerButtonPosition,
  resetFloatingButton
} from "./ui/floating-button";
import { forgetInvite, hideInvite, showInvite } from "./ui/invite";
import { LibraryApp } from "./ui/library-app";
import { notifyError } from "./ui/dom";
import { SessionApp } from "./ui/session-app";

const library = new LibraryRepository();
const service = new SessionService();
const isGM = () => game.user?.isGM === true;

const publicDriver: SessionDriver = {
  preview: false,
  mirror: () => service.mirror,
  run: (intent) => service.run(intent)
};

let libraryApp: LibraryApp | null = null;
let sessionApp: SessionApp | null = null;
let previewApp: SessionApp | null = null;
const editors = new Map<string, EditorApp>();
let updateButton: ((active: boolean) => void) | null = null;
/** Sessions vues en cours de partie : le son final ne joue que pour elles, une fois. */
const seenLive = new Set<string>();
const played = new Set<string>();

const show = (app: {
  render: (o: { force: boolean }) => Promise<unknown>;
  bringToFront: () => void;
  rendered: boolean;
}) => {
  if (app.rendered) app.bringToFront();
  else void app.render({ force: true }).catch(notifyError);
};

function openSession(): void {
  if (!service.mirror.session) return;
  hideInvite();
  sessionApp ??= new SessionApp(publicDriver, () => service.dismissLost());
  show(sessionApp);
}

function closePreview(): void {
  if (previewApp?.rendered) void previewApp.forceClose();
}

const api = {
  openLibrary() {
    if (!isGM()) return;
    libraryApp ??= new LibraryApp({
      repo: library,
      edit: (id) => api.openEditor(id),
      preview: (config) => api.preview(config),
      launch: (config) => api.launch(config),
      openSession,
      sessionOpen: () => !!service.mirror.session && !service.mirror.lost,
      previewOpen: () => !!previewApp?.rendered
    });
    show(libraryApp);
  },
  openEditor(id: string | null) {
    if (!isGM()) return;
    for (const [key, open] of editors) if (!open.rendered) editors.delete(key);
    const config = id ? library.get(id) : null;
    const existing = id ? editors.get(id) : undefined;
    if (existing?.rendered) return existing.bringToFront();
    const editor = new EditorApp(library, config);
    editors.set(editor.configId, editor);
    show(editor);
  },
  preview(config: GameConfig) {
    if (!isGM()) return;
    if (service.mirror.session && !service.mirror.lost)
      return void ui.notifications?.warn(
        t("Mini-jeux : prévisualisation indisponible pendant une session publique.")
      );
    closePreview();
    try {
      const driver = new PreviewDriver(config, () => app.refresh());
      const app = new SessionApp(driver);
      app.addEventListener("close", () => {
        driver.dispose();
        if (previewApp === app) {
          previewApp = null;
        }
        libraryApp?.refresh();
      });
      previewApp = app;
      show(app);
    } catch (error) {
      notifyError(error);
    }
    libraryApp?.refresh();
  },
  async launch(config: GameConfig) {
    if (!isGM()) return;
    closePreview();
    await service.run({ kind: "launch", config });
  }
};

function onMirror(mirror: Mirror, previous: Mirror): void {
  const s = mirror.session;
  if (s) {
    if (!isTerminal(s.status)) seenLive.add(s.id);
    else if (s.status !== "cancelled" && seenLive.has(s.id) && !played.has(s.id)) {
      played.add(s.id);
      playResult(s.status === "success" ? "success" : "failed");
    }
    // Ouverture automatique chez tous (aucune contrainte de scène), ou invitation (réglage M2).
    if (!sessionApp?.rendered) {
      if (isGM() || autoOpenMode() === "open") openSession();
      else showInvite(s.id, `${terminalLabel(s.config)} · ${s.config.name}`, openSession);
    } else {
      sessionApp.refresh();
      if (previous.session?.id !== s.id) sessionApp.bringToFront();
    }
    if (!mirror.lost && isGM()) closePreview();
  } else {
    forgetInvite();
    if (sessionApp?.rendered) void sessionApp.forceClose();
  }
  updateButton?.(!!s && !mirror.lost);
  libraryApp?.refresh();
}

/** Entrée de secours dans les paramètres du module : ouvre le menu Mini-jeux. */
class LibraryMenu extends foundry.applications.api.ApplicationV2 {
  override render(): Promise<this> {
    api.openLibrary();
    return Promise.resolve(this);
  }
}

Hooks.once("i18nInit", initLanguage);

Hooks.once("init", () => {
  registerLanguageSetting();
  registerFabSettings(refreshFloatingButton, resetFloatingButton);
  registerModuleSettings();
  library.register();
  registerButtonPosition();
  game.settings?.registerMenu(MODULE_ID, "library", {
    name: t("Mini-jeux"),
    label: t("Ouvrir la bibliothèque"),
    hint: t("Menu Mini-jeux du MJ (aussi accessible par le bouton flottant)."),
    icon: "fa-solid fa-gamepad",
    type: LibraryMenu as never,
    restricted: true
  });
});

Hooks.once("ready", () => {
  service.subscribe(onMirror);
  service.start();
  library.subscribe(() => {
    libraryApp?.refresh();
  });
  if (isGM()) updateButton = mountFloatingButton(() => api.openLibrary());
  Hooks.on("renderChatMessageHTML", (message: ChatMessage.Implementation, html: HTMLElement) =>
    localizeChat(message, html)
  );
  Hooks.on("userConnected", (user: User, connected: boolean) => {
    if (user.id) service.onUserConnected(user.id, connected);
  });
  const mod = game.modules?.get(MODULE_ID) as { api?: unknown } | undefined;
  // API publique minimale (ouverture du menu) ; `service` et `library` servent à la recette.
  if (mod) mod.api = { open: () => api.openLibrary(), library, service };
});
