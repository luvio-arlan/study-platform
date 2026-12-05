import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const { budgets: { maxBusinessFileLines } } = JSON.parse(readFileSync(resolve(root, "budget.json"), "utf8"));
if (!Number.isSafeInteger(maxBusinessFileLines) || maxBusinessFileLines < 1) {
  throw new Error("budget.json: maxBusinessFileLines must be a positive integer.");
}
const failures = [];
const codeExtension = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const testPath = /(?:^|\/)(?:__tests__|tests?)(?:\/)|\.(?:test|spec)\./;
const ignoredDirectories = new Set([".git", ".next", ".turbo", "node_modules", "coverage", "dist", "build", "out"]);

function fail(rule, location, why, fix) {
  failures.push(`[${rule}] ${location}: ${why}\n  Fix: ${fix}`);
}

function* sourceFiles(directory) {
  for (const entry of readdirSync(resolve(root, directory), { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`.replace(/^\.\//, "");
    if (entry.isDirectory() && !ignoredDirectories.has(entry.name)) {
      yield* sourceFiles(path);
    } else if (entry.isFile() && (codeExtension.test(entry.name) || [".css", ".mdx"].includes(extname(entry.name)))) {
      yield path;
    }
  }
}

function moduleSpecifier(node) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return node.moduleSpecifier;
  if (ts.isExternalModuleReference(node)) return node.expression;
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) return node.argument.literal;
  if (ts.isCallExpression(node) && (
    node.expression.kind === ts.SyntaxKind.ImportKeyword ||
    (ts.isIdentifier(node.expression) && node.expression.text === "require")
  )) return node.arguments[0];
}

function isForbiddenDomainImport(path, specifier) {
  if (/^(?:next|react|react-dom|@prisma\/client|prisma|@\/(?:server|components|app|utils))(?:\/|$)/.test(specifier)) return true;
  if (!specifier.startsWith(".")) return false;
  const target = relative(resolve(root, "src"), resolve(root, dirname(path), specifier));
  return ["server", "components", "app", "utils"].includes(target.split(sep)[0]);
}

const palette = "(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|mauve|olive|mist|taupe)";
const colorUtility = "(?:text|bg|border(?:-[xysetrbl])?|divide|outline|ring(?:-offset)?|inset-ring|shadow|inset-shadow|drop-shadow|decoration|accent|caret|fill|stroke|from|via|to)";
const rawColor = new RegExp([
  `(?<![\\w-])${colorUtility}-(?:${palette}-\\d+|white|black)(?![\\w-])`,
  "#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![\\w-])",
  "\\boklch\\(",
].join("|"), "i");

function checkSource(path) {
  const domain = path.startsWith("src/domain/");
  const server = path.startsWith("src/server/");
  const studyAdmin = /^src\/components\/(?:study|admin)\//.test(path);
  const app = path.startsWith("src/app/");
  const ui = studyAdmin || app;
  const business = domain || server || ui;
  const tests = codeExtension.test(path) && testPath.test(path);
  if (!business && !tests) return;

  const text = readFileSync(resolve(root, path), "utf8");
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const location = (offset) => `${path}:${source.getLineAndCharacterOfPosition(offset).line + 1}`;

  if (business) {
    const lines = source.getLineStarts().length - Number(text === "" || /[\r\n]$/.test(text));
    if (lines > maxBusinessFileLines) {
      fail("MAX_FILE_LINES", path, `This business file has ${lines} lines; oversized modules are harder to review and change.`,
        `Split it by responsibility so each business file is at most ${maxBusinessFileLines} lines.`);
    }
    const suppression = /@ts-(?:ignore|expect-error)\b/.exec(text);
    if (suppression) reportTypeEscape(location(suppression.index), suppression[0]);
  }

  function checkColor(value, offset) {
    const color = rawColor.exec(value);
    if (color) {
      fail("NO_RAW_PALETTE_IN_UI", location(offset + color.index), `Raw color ${JSON.stringify(color[0])} bypasses semantic theming.`,
        "Use an existing BoardUI semantic utility or a CSS token from src/styles.");
    }
  }

  if (ui && !codeExtension.test(path)) checkColor(text, 0);
  if (!codeExtension.test(path)) return;

  function visit(node) {
    if (domain) {
      const specifier = moduleSpecifier(node);
      if (specifier && ts.isStringLiteralLike(specifier) && isForbiddenDomainImport(path, specifier.text)) {
        fail("DOMAIN_ZERO_FRAMEWORK_IMPORTS", location(specifier.getStart(source)), `Dependency ${JSON.stringify(specifier.text)} couples the pure domain to a framework, Prisma, or the server.`,
          "Move the framework or database call to src/server or src/app, and pass plain data into src/domain.");
      }
    }
    if (business && ts.isAsExpression(node) && node.type.kind === ts.SyntaxKind.AnyKeyword) {
      reportTypeEscape(location(node.getStart(source)), "as any");
    }
    if (tests && ts.isCallExpression(node)) {
      const callee = node.expression;
      if ((ts.isPropertyAccessExpression(callee) && /^(?:skip|only|todo|skipIf)$/.test(callee.name.text)) ||
        (ts.isIdentifier(callee) && /^(?:xit|xdescribe)$/.test(callee.text))) {
        fail("NO_SKIPPED_TESTS", location(callee.getStart(source)), `${callee.getText(source)}() hides coverage from the full suite.`,
          "Remove the modifier and fix the test so it can run in pnpm test.");
      }
    }
    if (ui) {
      if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
        checkColor(node.getText(source), node.getStart(source));
        if (/(?<![\w-])dark:/.test(node.text)) {
          fail("NO_DARK_COLOR_OVERRIDE_IN_UI", location(node.getStart(source)), "Manual dark: overrides bypass BoardUI semantic theming.",
            "Remove the dark: variant and use a BoardUI semantic utility or a theme-aware token from src/styles.");
        }
      }
      if (ts.isIfStatement(node) && /^\(*loading\)*\|\|\(*!\(*data\)*$/.test(node.expression.getText(source).replace(/\s/g, ""))) {
        fail("NO_INFINITE_SKELETON_GUARD", location(node.getStart(source)), "Treating missing data as loading can leave the skeleton visible after a failed request.",
          "Guard loading separately and render an explicit error or empty state when data is missing.");
      }
    }
    if ((server || studyAdmin) && ts.isVariableStatement(node) && node.parent === source &&
      (node.declarationList.flags & ts.NodeFlags.Let)) {
      for (const declaration of node.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name) && declaration.name.text.startsWith("cached")) {
          fail("NO_STALE_MODULE_CACHE", location(declaration.getStart(source)), `Module-level ${declaration.name.text} can retain stale data across requests or sessions.`,
            "Fetch in the request or component that owns the data, or scope the cache to that request or session.");
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(source);
}

function reportTypeEscape(location, escape) {
  fail("NO_TYPE_ESCAPE_HATCHES", location, `${escape} bypasses TypeScript's checks.`,
    "Correct the type at its source, narrow unknown input with a type guard, or use a typed generic.");
}

function checkScaleHash() {
  const path = "src/domain/scales.ts";
  const file = resolve(root, path);
  const expected = "8645d2f27022709603cd47abb9facc8566a65328e089bb637977b0caec472bc6";
  const actual = existsSync(file) ? createHash("sha256").update(readFileSync(file)).digest("hex") : "file missing";
  if (actual !== expected) {
    fail("SCALE_VERBATIM_SHA256", path, `Expected ${expected}; found ${actual}. The questionnaire wording and instructions must be preserved byte for byte.`,
      "Restore the approved file. If the research team authorized changes, update the questionnaire tests and the pinned hash in scripts/arch-guard.mjs together.");
  }
}

function checkNoStoreHeader() {
  const path = "src/server/http.ts";
  const file = resolve(root, path);
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const headers = source.statements.filter(ts.isVariableStatement)
    .flatMap((statement) => [...statement.declarationList.declarations])
    .find(({ name }) => ts.isIdentifier(name) && name.text === "headers")?.initializer;
  const hasPolicy = headers && ts.isObjectLiteralExpression(headers) && headers.properties.some((property) =>
    ts.isPropertyAssignment(property) && ts.isStringLiteralLike(property.name) &&
    property.name.text.toLowerCase() === "cache-control" && ts.isStringLiteralLike(property.initializer) &&
    property.initializer.text === "no-store, no-cache, must-revalidate");
  const helpers = source.statements.filter(ts.isFunctionDeclaration);
  const appliesPolicy = ["jsonOk", "jsonError"].every((name) => {
    const helper = helpers.find((fn) => fn.name?.text === name);
    return helper?.body?.statements.some((statement) => {
      if (!ts.isReturnStatement(statement) || !statement.expression || !ts.isCallExpression(statement.expression)) return false;
      const { expression, arguments: [, options] } = statement.expression;
      return expression.getText(source) === "NextResponse.json" && options && ts.isObjectLiteralExpression(options) &&
        options.properties.some((property) => ts.isShorthandPropertyAssignment(property) && property.name.text === "headers");
    });
  });
  if (!hasPolicy || !appliesPolicy) {
    fail("API_NO_STORE_HEADER", path, "Shared JSON responses must prevent browsers and intermediaries from caching study data.",
      'Set the shared headers object to include "Cache-Control": "no-store, no-cache, must-revalidate" and pass it to NextResponse.json in jsonOk and jsonError.');
  }
}

function checkGateEntrypoints() {
  const hook = ".githooks/pre-push";
  const workflow = ".github/workflows/ci.yml";
  for (const [path, command] of [
    [hook, /^\s*(?:exec\s+)?pnpm check\s*$/m],
    [workflow, /^\s*-\s+run:\s+pnpm check\s*$/m],
  ]) {
    const file = resolve(root, path);
    if (!existsSync(file) || !command.test(readFileSync(file, "utf8")) ||
      (path === hook && !(statSync(file).mode & 0o111))) {
      fail("CI_AND_PREPUSH_HYGIENE", path, "The shared verification gate must block pushes locally and run in CI.",
        path === hook ? "Add an executable pre-push hook (chmod +x) with `exec pnpm check`." :
          "Add a GitHub Actions `- run: pnpm check` step after installation and Prisma client generation.");
    }
  }
}

for (const path of sourceFiles(".")) checkSource(path);
checkScaleHash();
checkNoStoreHeader();
checkGateEntrypoints();

if (failures.length) {
  console.error(failures.join("\n\n"));
  process.exitCode = 1;
}
