import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TILE, parseLevel } from "../src/core/level.ts";

const at = (tx: number, ty: number) => ({ x: tx * TILE, y: ty * TILE });

describe("Level text", () => {
  it("GIVEN a level text WHEN parsed THEN every sign ends up where it was drawn", () => {
    const level = parseLevel("P*o F\n.e.ot\n#####");
    assert.equal(level.width, 5);
    assert.equal(level.height, 3);
    assert.deepEqual(level.start, at(0, 0));
    assert.deepEqual(level.flag, at(4, 0));
    assert.deepEqual([...level.fruits], [{ ...at(1, 0), special: true }, { ...at(2, 0), special: false }, { ...at(3, 1), special: false }]);
    assert.deepEqual([...level.enemies], [at(1, 1)]);
    assert.deepEqual([...level.flyingTurtles], [at(4, 1)]);
    assert.equal(level.solid(0, 2), true);
    assert.equal(level.solid(4, 2), true);
    for (let tx = 0; tx < 5; tx++) assert.equal(level.solid(tx, 0), false, `column ${tx} of the top row is not ground`);
  });

  it("GIVEN blank lines around the level WHEN parsed THEN they are dropped and do not move anything", () => {
    const level = parseLevel("\n  \n\nP.F\n###\n\n   \n");
    assert.equal(level.height, 2);
    assert.deepEqual(level.start, at(0, 0));
  });

  it("GIVEN a blank line inside the level WHEN parsed THEN it is kept as empty space", () => {
    const level = parseLevel("P.F\n\n###");
    assert.equal(level.height, 3);
    assert.equal(level.solid(1, 1), false);
    assert.equal(level.solid(1, 2), true);
  });

  it("GIVEN lines of different length WHEN parsed THEN short ones are filled with empty space", () => {
    const level = parseLevel("P\n###F\n##");
    assert.equal(level.width, 4);
    assert.equal(level.solid(3, 0), false);
    assert.equal(level.solid(2, 2), false);
    assert.equal(level.solid(1, 2), true);
  });

  it("GIVEN Windows line endings WHEN parsed THEN they are not unknown signs", () => {
    const level = parseLevel("P.F\r\n###\r\n");
    assert.equal(level.width, 3);
    assert.equal(level.height, 2);
  });

  it("GIVEN a position outside the level WHEN asked THEN left and right are walls, above and below are open", () => {
    const level = parseLevel("P.F\n###");
    assert.equal(level.solid(-1, 0), true);
    assert.equal(level.solid(3, 0), true);
    assert.equal(level.solid(1, -1), false);
    assert.equal(level.solid(1, 2), false);
  });

  it("GIVEN an unknown sign WHEN parsed THEN the error names the sign, its line and its column", () => {
    assert.throws(
      () => parseLevel("P.F\n#?#"),
      (e: Error) => e.message.includes("?") && /line\D*2/i.test(e.message) && /col\w*\D*2/i.test(e.message),
    );
  });

  for (const [what, text, sign] of [
    ["no start", "..F\n###", "P"],
    ["no flag", "P..\n###", "F"],
    ["two starts", "P.PF\n####", "P"],
    ["two flags", "PF.F\n####", "F"],
  ] as const) {
    it(`GIVEN ${what} WHEN parsed THEN the error says which sign is wrong`, () => {
      assert.throws(
        () => parseLevel(text),
        (e: Error) => new RegExp(`\\b${sign}\\b`).test(e.message) || new RegExp(sign === "P" ? "start" : "flag", "i").test(e.message),
      );
    });
  }

  for (const [sign, kind] of [["H", "hunter"], ["T", "turtleBoss"], ["D", "oldDragon"]] as const) {
    it(`B1 GIVEN the sign ${sign} WHEN parsed THEN the level ends with that boss and has no flag`, () => {
      const level = parseLevel(`P..${sign}\n####`);
      assert.deepEqual(level.boss, { kind, ...at(3, 0) });
      assert.equal(level.flag, undefined);
      assert.deepEqual([...level.enemies, ...level.flyingTurtles], []);
    });
  }

  it("B1 GIVEN a level with a flag WHEN parsed THEN it has no boss", () => {
    assert.equal(parseLevel("P.F\n###").boss, undefined);
  });

  for (const ends of ["...", "F.H", "F.T", "H.T", "H.H", "T.T", "FHT", "F.D", "D.D"]) {
    it(`B1 GIVEN a level that ends with "${ends}" WHEN parsed THEN the error names the four signs, of which it needs exactly one`, () => {
      assert.throws(
        () => parseLevel(`P.${ends}\n#####`),
        (e: Error) => ["F", "H", "T", "D"].every((sign) => new RegExp(`\\b${sign}\\b`).test(e.message)) && /\b(one|1)\b/i.test(e.message),
      );
    });
  }

  for (const [what, text] of [["empty text", ""], ["only blank lines", "\n   \n\n"]] as const) {
    it(`GIVEN ${what} WHEN parsed THEN the error says the level is empty`, () => {
      assert.throws(() => parseLevel(text), /empty/i);
    });
  }
});
