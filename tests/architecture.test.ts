import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { describe, it } from "node:test";

const root = resolve(import.meta.dirname, "..");
const core = join(root, "src", "core");
const coreFiles = readdirSync(core, { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".ts"))
  .map((f) => join(core, f));
const withoutComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");

/** Every module a file names: import, export from, import type, import() and import("...") types. */
function imports(code: string): string[] {
  return [...withoutComments(code).matchAll(/\b(?:from|import)\s*\(?\s*(["'`])([^"'`]+)\1/g)].map((m) => m[2]!);
}

const outsideCore = (file: string, name: string) => !name.startsWith(".") || !resolve(dirname(file), name).startsWith(core + sep);

/** Names that only exist in a browser or that change between runs. */
const FORBIDDEN = /\b(window|document|navigator|localStorage|requestAnimationFrame|setTimeout|setInterval|HTMLElement|KeyboardEvent|Bluetooth|performance|Date|process|fetch)\b|Math\.random/;

describe("R11 portable core", () => {
  it("GIVEN the check itself WHEN it sees a forbidden import THEN it finds it", () => {
    const file = join(core, "game.ts");
    const code = `import a from "../main.ts";\nimport type { B } from '../adapters/b.ts';\nexport * from "node:fs";\nconst c = import("vite");\nimport "./level.ts";\n// from "x"`;
    assert.deepEqual(imports(code).filter((name) => outsideCore(file, name)), ["../main.ts", "../adapters/b.ts", "node:fs", "vite"]);
  });

  it("GIVEN src/core WHEN its imports are read THEN none leaves src/core", () => {
    assert.ok(coreFiles.length >= 4, "the core files were found");
    for (const file of coreFiles) {
      for (const name of imports(readFileSync(file, "utf8"))) assert.ok(!outsideCore(file, name), `${relative(root, file)} imports ${name}`);
    }
  });

  it("R12 GIVEN src/core WHEN its code is read THEN it names no browser object, clock or random number", () => {
    for (const file of coreFiles) assert.doesNotMatch(withoutComments(readFileSync(file, "utf8")), FORBIDDEN, relative(root, file));
  });

  it("GIVEN core's own tsconfig WHEN read THEN it has no DOM types, covers all core files and is part of the typecheck", () => {
    const tsc = join(root, "node_modules", "typescript", "bin", "tsc");
    const config = "tsconfig.core.json";
    assert.ok(existsSync(join(root, config)));
    const shown = JSON.parse(execFileSync(process.execPath, [tsc, "-p", config, "--showConfig"], { cwd: root, encoding: "utf8" })) as {
      compilerOptions: { lib?: string[]; types?: string[] };
      files: string[];
    };
    assert.ok(shown.compilerOptions.lib?.length, "without lib, DOM types come in by default");
    assert.ok(!shown.compilerOptions.lib.some((l) => /dom|webworker/i.test(l)), "no DOM");
    assert.deepEqual(shown.compilerOptions.types, [], "no types from packages");
    assert.deepEqual(shown.files.map((f) => resolve(root, f)).sort(), [...coreFiles].sort());
    const { scripts } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { scripts: Record<string, string> };
    assert.ok(scripts.typecheck?.includes(config), "npm run typecheck compiles core on its own");
    execFileSync(process.execPath, [tsc, "-p", config, "--noEmit"], { cwd: root, stdio: "pipe" });
  });

  it("R17 GIVEN the game, its page and the README WHEN read THEN only neutral names are used, because the repository is public", () => {
    const sources = readdirSync(join(root, "src"), { recursive: true, encoding: "utf8" }).filter((f) => /\.\w+$/.test(f)).map((f) => join(root, "src", f));
    assert.ok(sources.length > 8, "the source files were found");
    for (const file of [...sources, join(root, "index.html"), join(root, "README.md"), join(root, "package.json")]) {
      assert.doesNotMatch(readFileSync(file, "utf8"), /bunny|donkey|\bkong\b|\bdk\b|bowser|elmer|fudd|koopa|goomba|looney|warner|\bmario\b/i, relative(root, file));
    }
  });

  it("GIVEN the input adapters WHEN their imports are read THEN they use core, the texts and the figures only, never another adapter's players or the page", () => {
    const adapters = join(root, "src", "adapters", "browser");
    for (const f of readdirSync(adapters)) {
      for (const name of imports(readFileSync(join(adapters, f), "utf8"))) {
        assert.match(name, /^(\.\.\/\.\.\/core\/|\.\/(switch2Protocol|texts|figures|dragon)\.ts$)/, `${f} imports ${name}`);
      }
    }
  });
});
