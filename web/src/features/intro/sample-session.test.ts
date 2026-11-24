import { describe, expect, it } from "vitest";

import { createSampleSession, describeMatch, finishSampleGame, pickNextFour } from "@/features/intro/sample-session";

describe("intro page sample session", () => {
  it("finishing a game sends the court to the end of the line", () => {
    const before = createSampleSession();
    const after = finishSampleGame(before);

    expect(after.court.map((player) => player.name)).toEqual(["Enzo", "Faye", "Gus", "Hana"]);
    expect(after.line.slice(-4)).toEqual(before.court);
    expect(new Set([...after.court, ...after.line]).size).toBe(12);
  });

  it("the first in line always plays and nobody is lost or doubled", () => {
    let session = createSampleSession();
    for (let game = 0; game < 40; game++) {
      const head = session.line[0];
      session = finishSampleGame(session);
      expect(session.court).toContain(head);
      expect(session.court).toHaveLength(4);
      expect(new Set([...session.court, ...session.line]).size).toBe(12);
    }
  });

  it("mixes the partners instead of repeating the first foursome", () => {
    let session = createSampleSession();
    for (let game = 0; game < 3; game++) session = finishSampleGame(session);
    expect(describeMatch(session.court)).not.toBe("Ana + Ben vs Carlo + Dina");
  });

  it("shows the same next match that will be played", () => {
    const session = createSampleSession();
    expect(finishSampleGame(session).court).toEqual(pickNextFour(session));
  });
});
