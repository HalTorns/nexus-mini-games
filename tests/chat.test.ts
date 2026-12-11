import { describe, expect, it } from "vitest";
import { parseChatData } from "../src/foundry/chat";

const valid = {
  status: "success",
  type: "data-breach",
  difficulty: "normal",
  name: "Porte",
  terminal: "",
  participant: "Joueur1",
  attemptsUsed: 1,
  maxAttempts: 3,
  successMessage: "",
  failureMessage: "",
  optionalObjectives: []
};

describe("drapeau du message de chat", () => {
  it("accepte un résultat bien formé", () => {
    expect(parseChatData(valid)).not.toBeNull();
  });

  it("refuse un drapeau forgé (HTML dans un compteur, clés inconnues)", () => {
    expect(parseChatData({ ...valid, attemptsUsed: "<img src=x onerror=alert(1)>" })).toBeNull();
    expect(parseChatData({ ...valid, status: "<b>" })).toBeNull();
    expect(parseChatData({ ...valid, difficulty: "__proto__" })).toBeNull();
    expect(parseChatData({ ...valid, optionalObjectives: [1] })).toBeNull();
    expect(parseChatData(null)).toBeNull();
  });
});
