import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TEXTS } from "../src/adapters/browser/texts.ts";

const LANGUAGES = ["fr", "en", "es"] as const;

/** Every text with its name. Texts that are made from a number or a name get "1" for each of them. */
function flatten(value: unknown, name = ""): [string, string][] {
  if (typeof value === "string") return [[name, value]];
  if (typeof value === "function") return [[name, String(value(...Array.from({ length: value.length }, () => 1)))]];
  assert.ok(value && typeof value === "object", `${name} is missing`);
  return Object.entries(value).flatMap(([key, inner]) => flatten(inner, name ? `${name}.${key}` : key));
}
const all = Object.fromEntries(LANGUAGES.map((language) => [language, new Map(flatten(TEXTS[language]))])) as Record<(typeof LANGUAGES)[number], Map<string, string>>;

/** Names, keys and signs that are the same in every language. */
const withoutNames = (text: string) => text.replace(/Joy-Con( 2)?|Pro Controller( 2)?|Switch 2|Nintendo|Chrome|Bluetooth|\b[A-Z]\b|[^\p{L}' ]/gu, "").trim();

describe("R21 texts", () => {
  it("GIVEN the three languages WHEN compared THEN there are only these, with the same texts, and none is empty", () => {
    assert.deepEqual(Object.keys(TEXTS).sort(), ["en", "es", "fr"]);
    const names = [...all.en.keys()].sort();
    assert.ok(names.length > 30);
    for (const language of LANGUAGES) {
      assert.deepEqual([...all[language].keys()].sort(), names, language);
      for (const [name, text] of all[language]) {
        assert.ok(text.trim().length > 0, `${language} ${name} is empty`);
        assert.doesNotMatch(text, /undefined|\[object|TODO/, `${language} ${name}`);
      }
    }
  });

  it("GIVEN French and Spanish WHEN compared with English THEN no text is the same, except names and keys, and words that are right in both", () => {
    // The same word in both languages.
    const sameWord: Record<string, string[]> = { fr: ["SUPER!", "SUPER !", "Super"], es: ["¡SÚPER!", "SUPER"] };
    for (const language of ["fr", "es"] as const) {
      for (const [name, text] of all[language]) {
        if (withoutNames(text) === "" || sameWord[language]!.includes(text)) continue;
        assert.notEqual(text, all.en.get(name), `${language} ${name} is still English`);
      }
    }
  });

  it("GIVEN French and Spanish WHEN read THEN they have no English words", () => {
    const english = /(?<!\p{L})(the|and|you|your|with|press|hold|player|players|key|right|left|stick|move|jump|gather|punch|power|controller|connected|connect|pick|picked|list|game|over|level|again|friend|lives|needs|out|paused|sideways|get|try|play|button|lights|restart|choose|confirm|screen|back)(?!\p{L})/iu;
    for (const language of ["fr", "es"] as const) {
      for (const [name, text] of all[language]) assert.doesNotMatch(withoutNames(text), english, `${language} ${name}: ${text}`);
    }
  });

  it("GIVEN French and Spanish WHEN compared THEN they are not copies of each other", () => {
    const same = [...all.fr].filter(([name, text]) => withoutNames(text) !== "" && text === all.es.get(name));
    assert.deepEqual(same.filter(([, text]) => !/^super/i.test(text)), []);
  });

  it("B11 GIVEN the goal is to beat the two bosses WHEN all texts are read THEN none talks about a flag any more, and one tells to beat them", () => {
    for (const [language, flag, beat] of [
      ["fr", /drapeau/i, /\b(bats|battez|battre|vaincs|vaincre|gagne\p{L}* contre)/iu],
      ["en", /\bflag/i, /\b(beat|defeat)/i],
      ["es", /bandera/i, /(vence|derrota|gana\p{L}* a)/iu],
    ] as const) {
      const texts = [...all[language].values()];
      assert.deepEqual(texts.filter((text) => flag.test(text)), [], language);
      assert.ok(texts.some((text) => beat.test(text)), `${language}: no text tells to beat the bosses`);
    }
  });

  it("D9 GIVEN the old dragon WHEN all texts are read THEN his name is there in each language, and the end of the game tells about all three villains", () => {
    for (const [language, name, villains] of [
      ["fr", "Le vieux dragon", /\b(trois|3)\b/i],
      ["en", "The old dragon", /\b(three|3)\b/i],
      ["es", "El viejo dragón", /\b(tres|3)\b/i],
    ] as const) {
      assert.ok([...all[language].values()].includes(name), name);
      assert.match(TEXTS[language].gameWonStory, villains);
    }
  });

  it("GIVEN texts with a number or a name WHEN made THEN both are in the text", () => {
    for (const [language, word] of [["fr", /niveau/i], ["en", /level/i], ["es", /nivel/i]] as const) {
      const texts = TEXTS[language];
      assert.match(texts.level(2), word);
      assert.match(texts.level(2), /2/);
      for (const player of [1, 2]) {
        assert.match(texts.connected(player, "WXYZ"), new RegExp(`${player}.*WXYZ|WXYZ.*${player}`));
        assert.match(texts.disconnected(player), new RegExp(String(player)));
      }
    }
  });
});
