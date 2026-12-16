import { describe, expect, it } from "vitest";
import { classifyGame } from "../../src/lib/exclusions";

describe("deterministic game exclusions", () => {
  it("requires a title and verified activity before qualifying", () => {
    expect(classifyGame({ currentCcu: 100 }).decision).toBe("INSUFFICIENT_DATA");
    expect(classifyGame({ title: "Good Game" }).decision).toBe("INSUFFICIENT_DATA");
    expect(classifyGame({ title: "Good Game", currentCcu: 100 }).decision).toBe("QUALIFIED");
  });

  it.each(["18+ hangout", "Skibidi battle", "Labubu Tycoon", "The Hood RP", "Modded Adventure", "Unofficial Clone"])("excludes a blocked title: %s", (title) => {
    expect(classifyGame({ title, currentCcu: 800 }).decision).toBe("EXCLUDED");
  });

  it("routes ambiguous themes to manual review", () => {
    expect(classifyGame({ title: "Life World", description: "Roleplay in a new town", currentCcu: 120 }).decision).toBe("NEEDS_REVIEW");
  });
});
