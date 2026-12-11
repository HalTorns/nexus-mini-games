import { MODULE_ID } from "../domain";
import { volumeFactor } from "./settings";

const SOUNDS = {
  success: `modules/${MODULE_ID}/assets/audio/success.wav`,
  failed: `modules/${MODULE_ID}/assets/audio/failure.wav`
} as const;

/** Joue localement le son du résultat final ; silencieux si l'audio est indisponible. */
export function playResult(kind: keyof typeof SOUNDS): void {
  try {
    const raw = game.settings?.get("core", "globalInterfaceVolume" as never) as unknown;
    const volume = (typeof raw === "number" ? raw : 0.5) * volumeFactor();
    if (volume <= 0) return;
    void foundry.audio.AudioHelper.play({ src: SOUNDS[kind], volume, loop: false }, false)?.catch(
      () => undefined
    );
  } catch {
    // Autoplay bloqué ou audio absent : l'interface reste fonctionnelle.
  }
}
