import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const PROJECT = path.join(REPO, "apps/marketing");

type SymbolRename = {
  from: string;
  to: string;
  renameUnlinkedIn: readonly string[];
};

const SYMBOL_RENAMES: readonly SymbolRename[] = [
  {
    from: "reserveCredits",
    to: "holdCredits",
    renameUnlinkedIn: [
      "app/api/agent/chat/route.test.ts",
      "app/api/agent/chat/route.models.test.ts",
    ],
  },
  {
    from: "reserveCents",
    to: "holdCents",
    renameUnlinkedIn: ["lib/credit-reservation.test.ts"],
  },
  { from: "planCreditReservation", to: "planHold", renameUnlinkedIn: [] },
  { from: "CreditReservationPlan", to: "HoldPlan", renameUnlinkedIn: [] },
  { from: "CreditReserveStore", to: "HoldStore", renameUnlinkedIn: [] },
  {
    from: "refundToPurchased",
    to: "returnToPurchased",
    renameUnlinkedIn: [],
  },
  {
    from: "refundToSubscription",
    to: "returnToSubscription",
    renameUnlinkedIn: [],
  },
  { from: "HoldOutcome", to: "TurnOutcome", renameUnlinkedIn: [] },
  { from: "EXTRA_CREDITS", to: "PURCHASED_CREDITS", renameUnlinkedIn: [] },
  { from: "extraCredits", to: "purchasedCredits", renameUnlinkedIn: [] },
  {
    from: "extraCreditsCheckoutEvent",
    to: "purchasedCreditsCheckoutEvent",
    renameUnlinkedIn: [],
  },
];

const FILE_MOVES: readonly (readonly [string, string])[] = [
  ["lib/credit-reservation.ts", "lib/credit-hold.ts"],
  ["lib/credit-reservation.test.ts", "lib/credit-hold.test.ts"],
  ["lib/credit-reservation.db.test.ts", "lib/credit-hold.db.test.ts"],
  ["lib/turn-hold.ts", "lib/turn-billing.ts"],
  ["lib/turn-hold.db.test.ts", "lib/turn-billing.db.test.ts"],
];

const TEXT_REPLACEMENTS: readonly (readonly [RegExp, string])[] = [
  [/\breserveCredits\b/g, "holdCredits"],
  [/\bplanCreditReservation\b/g, "planHold"],
  [/\bCreditReservationPlan\b/g, "HoldPlan"],
  [/\bCreditReserveStore\b/g, "HoldStore"],
  [/\brefundToPurchased\b/g, "returnToPurchased"],
  [/\brefundToSubscription\b/g, "returnToSubscription"],
  [/\bHoldOutcome\b/g, "TurnOutcome"],
  [/\bEXTRA_CREDITS\b/g, "PURCHASED_CREDITS"],
  [/\bextraCreditsCheckoutEvent\b/g, "purchasedCreditsCheckoutEvent"],
  [/\bcredit-reservation\b/g, "credit-hold"],
  [/\bturn-hold\b/g, "turn-billing"],
];

const STRING_FIXUPS: readonly {
  file: string;
  from: string;
  to: string;
}[] = [
  {
    file: "apps/marketing/lib/turn-billing.db.test.ts",
    from: "$reserveCents-Credit",
    to: "$holdCents-Credit",
  },
  {
    file: "apps/marketing/lib/turn-billing.db.test.ts",
    from: "{ reserveCents: 100, chargedCents: 38 },\n    { reserveCents: 30, chargedCents: 30 },",
    to: "{ holdCents: 100, chargedCents: 38 },\n    { holdCents: 30, chargedCents: 30 },",
  },
  {
    file: "apps/marketing/lib/turn-billing.db.test.ts",
    from: "async ({ reserveCents: holdCents, chargedCents })",
    to: "async ({ holdCents, chargedCents })",
  },
];

const SKIPPED_DIRECTORIES = new Set([
  "node_modules",
  ".git",
  ".next",
  ".cloudflare",
  ".vinext",
  "dist",
  "golden",
  "__golden__",
]);
const TEXT_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".md",
  ".mjs",
  ".json",
  ".yml",
  ".yaml",
  ".sh",
  ".example",
]);
const SKIPPED_TEXT_FILES = new Set(["pnpm-lock.yaml"]);

const PREFERENCES: ts.UserPreferences = {
  providePrefixAndSuffixTextForRename: true,
};

type Edit = { start: number; end: number; text: string };

function createService({
  fileNames,
  options,
  texts,
}: {
  fileNames: string[];
  options: ts.CompilerOptions;
  texts: Map<string, string>;
}) {
  const versions = new Map<string, number>();
  const readText = (fileName: string) =>
    texts.get(fileName) ?? ts.sys.readFile(fileName);
  const host: ts.LanguageServiceHost = {
    getScriptFileNames: () => fileNames,
    getScriptVersion: (fileName) => String(versions.get(fileName) ?? 0),
    getScriptSnapshot: (fileName) => {
      const text = readText(fileName);
      return text === undefined
        ? undefined
        : ts.ScriptSnapshot.fromString(text);
    },
    getCurrentDirectory: () => PROJECT,
    getCompilationSettings: () => options,
    getDefaultLibFileName: (compilerOptions) =>
      ts.getDefaultLibFilePath(compilerOptions),
    fileExists: (fileName) =>
      texts.has(fileName) || ts.sys.fileExists(fileName),
    readFile: readText,
    readDirectory: (...args) => ts.sys.readDirectory(...args),
    directoryExists: (directory) => ts.sys.directoryExists(directory),
    getDirectories: (directory) => ts.sys.getDirectories(directory),
  };
  const service = ts.createLanguageService(host, ts.createDocumentRegistry());
  const setText = ({ fileName, text }: { fileName: string; text: string }) => {
    texts.set(fileName, text);
    versions.set(fileName, (versions.get(fileName) ?? 0) + 1);
  };
  return { service, readText, setText };
}

function loadProject() {
  const configPath = path.join(PROJECT, "tsconfig.json");
  const config = ts.readConfigFile(configPath, (file) => ts.sys.readFile(file));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, PROJECT);
  return { fileNames: parsed.fileNames, options: parsed.options };
}

function isProjectSource(fileName: string): boolean {
  return (
    fileName.startsWith(PROJECT + path.sep) &&
    !fileName.includes(`${path.sep}node_modules${path.sep}`) &&
    !fileName.includes(`${path.sep}.next${path.sep}`) &&
    !fileName.endsWith(".d.ts")
  );
}

function relativeToProject(fileName: string): string {
  return path.relative(PROJECT, fileName).split(path.sep).join("/");
}

function applyEdits({ text, edits }: { text: string; edits: Edit[] }): string {
  return [...edits]
    .sort((a, b) => b.start - a.start)
    .reduce(
      (current, edit) =>
        current.slice(0, edit.start) + edit.text + current.slice(edit.end),
      text,
    );
}

function collectIdentifiers({
  sourceFile,
  name,
}: {
  sourceFile: ts.SourceFile;
  name: string;
}): ts.Identifier[] {
  const found: ts.Identifier[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node) && node.text === name) found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

function isPropertyAssignmentKey(node: ts.Identifier): boolean {
  return ts.isPropertyAssignment(node.parent) && node.parent.name === node;
}

function simplifyRedundantForms({
  sourceFile,
  names,
}: {
  sourceFile: ts.SourceFile;
  names: ReadonlySet<string>;
}): Edit[] {
  const edits: Edit[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isBindingElement(node) &&
      node.propertyName &&
      ts.isIdentifier(node.propertyName) &&
      ts.isIdentifier(node.name) &&
      node.propertyName.text === node.name.text &&
      names.has(node.name.text)
    ) {
      edits.push({
        start: node.propertyName.getStart(sourceFile),
        end: node.name.getStart(sourceFile),
        text: "",
      });
    }
    if (
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      ts.isIdentifier(node.initializer) &&
      node.name.text === node.initializer.text &&
      names.has(node.name.text)
    ) {
      edits.push({
        start: node.getStart(sourceFile),
        end: node.getEnd(),
        text: node.name.text,
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return edits;
}

type Report = { kept: string[]; unresolved: string[] };

function renameSymbol({
  rename,
  project,
  report,
}: {
  rename: SymbolRename;
  project: ReturnType<typeof createService>;
  report: Report;
}): number {
  const { service, readText, setText } = project;
  let renamedGroups = 0;
  for (;;) {
    const program = service.getProgram();
    if (!program) throw new Error("no program");
    let changed = false;
    report.kept = [];
    report.unresolved = [];
    for (const sourceFile of program.getSourceFiles()) {
      if (!isProjectSource(sourceFile.fileName)) continue;
      const relative = relativeToProject(sourceFile.fileName);
      for (const id of collectIdentifiers({
        sourceFile,
        name: rename.from,
      })) {
        const position = id.getStart(sourceFile);
        const { line } = sourceFile.getLineAndCharacterOfPosition(position);
        const where = `${relative}:${line + 1}`;
        const locations = service.findRenameLocations(
          sourceFile.fileName,
          position,
          false,
          false,
          PREFERENCES,
        );
        if (!locations || locations.length === 0) {
          report.unresolved.push(where);
          continue;
        }
        if (locations.length === 1 && isPropertyAssignmentKey(id)) {
          if (rename.renameUnlinkedIn.includes(relative)) {
            const text = readText(sourceFile.fileName) ?? "";
            setText({
              fileName: sourceFile.fileName,
              text: applyEdits({
                text,
                edits: [{ start: position, end: id.getEnd(), text: rename.to }],
              }),
            });
            changed = true;
            break;
          }
          report.kept.push(where);
          continue;
        }
        const byFile = new Map<string, Edit[]>();
        for (const location of locations) {
          const edits = byFile.get(location.fileName) ?? [];
          edits.push({
            start: location.textSpan.start,
            end: location.textSpan.start + location.textSpan.length,
            text:
              (location.prefixText ?? "") +
              rename.to +
              (location.suffixText ?? ""),
          });
          byFile.set(location.fileName, edits);
        }
        for (const [fileName, edits] of byFile) {
          setText({
            fileName,
            text: applyEdits({ text: readText(fileName) ?? "", edits }),
          });
        }
        renamedGroups++;
        changed = true;
        break;
      }
      if (changed) break;
    }
    if (!changed) return renamedGroups;
    simplifyAll({ project, names: new Set([rename.to]) });
  }
}

function simplifyAll({
  project,
  names,
}: {
  project: ReturnType<typeof createService>;
  names: ReadonlySet<string>;
}) {
  const program = project.service.getProgram();
  if (!program) throw new Error("no program");
  for (const sourceFile of program.getSourceFiles()) {
    if (!isProjectSource(sourceFile.fileName)) continue;
    const edits = simplifyRedundantForms({ sourceFile, names });
    if (edits.length === 0) continue;
    project.setText({
      fileName: sourceFile.fileName,
      text: applyEdits({ text: sourceFile.text, edits }),
    });
  }
}

function runSymbolRenames(): Map<string, string> {
  const { fileNames, options } = loadProject();
  const texts = new Map<string, string>();
  const project = createService({ fileNames, options, texts });
  for (const rename of SYMBOL_RENAMES) {
    const report: Report = { kept: [], unresolved: [] };
    const groups = renameSymbol({ rename, project, report });
    console.log(`${rename.from} -> ${rename.to}: ${groups} symbol group(s)`);
    for (const where of report.kept) {
      console.log(`  kept (key not linked to a declaration): ${where}`);
    }
    for (const where of report.unresolved) {
      console.log(`  kept (no rename target, e.g. a log field read): ${where}`);
    }
  }
  return texts;
}

function runFileMoves() {
  const { fileNames, options } = loadProject();
  for (const [from, to] of FILE_MOVES) {
    const oldPath = path.join(PROJECT, from);
    const newPath = path.join(PROJECT, to);
    if (!fs.existsSync(oldPath)) {
      console.log(`move skipped, already done: ${from}`);
      continue;
    }
    const texts = new Map<string, string>();
    const project = createService({ fileNames, options, texts });
    const changes = project.service.getEditsForFileRename(
      oldPath,
      newPath,
      {},
      PREFERENCES,
    );
    for (const change of changes) {
      const text = fs.readFileSync(change.fileName, "utf8");
      fs.writeFileSync(
        change.fileName,
        applyEdits({
          text,
          edits: change.textChanges.map((textChange) => ({
            start: textChange.span.start,
            end: textChange.span.start + textChange.span.length,
            text: textChange.newText,
          })),
        }),
      );
    }
    fs.renameSync(oldPath, newPath);
    const index = fileNames.indexOf(oldPath);
    if (index >= 0) fileNames[index] = newPath;
    console.log(`moved ${from} -> ${to} (${changes.length} file(s) edited)`);
  }
}

function listTextFiles(): string[] {
  const output = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    {
      cwd: REPO,
      encoding: "utf8",
    },
  );
  return output
    .split("\0")
    .filter((relative) => relative !== "")
    .filter((relative) => {
      const segments = relative.split("/");
      if (segments.some((segment) => SKIPPED_DIRECTORIES.has(segment))) {
        return false;
      }
      const base = segments[segments.length - 1] ?? "";
      if (SKIPPED_TEXT_FILES.has(base)) return false;
      if (relative.startsWith("scripts/codemods/")) return false;
      return TEXT_EXTENSIONS.has(path.extname(base)) || base.startsWith(".env");
    })
    .filter((relative) => fs.existsSync(path.join(REPO, relative)));
}

function runTextPass(): string[] {
  const changed: string[] = [];
  for (const relative of listTextFiles()) {
    const fullPath = path.join(REPO, relative);
    const before = fs.readFileSync(fullPath, "utf8");
    let after = before;
    for (const [pattern, replacement] of TEXT_REPLACEMENTS) {
      after = after.replace(pattern, replacement);
    }
    for (const fixup of STRING_FIXUPS) {
      if (fixup.file !== relative) continue;
      if (!after.includes(fixup.from)) {
        console.log(`fixup not matched in ${relative}: ${fixup.from}`);
      }
      after = after.split(fixup.from).join(fixup.to);
    }
    if (after !== before) {
      fs.writeFileSync(fullPath, after);
      changed.push(relative);
    }
  }
  return changed;
}

function main() {
  const texts = runSymbolRenames();
  for (const [fileName, text] of texts) fs.writeFileSync(fileName, text);
  console.log(`symbol renames wrote ${texts.size} file(s)`);
  runFileMoves();
  const textChanged = runTextPass();
  console.log(`text pass changed ${textChanged.length} file(s):`);
  for (const relative of textChanged) console.log(`  ${relative}`);
  const touched = execFileSync("git", ["status", "--porcelain", "-z"], {
    cwd: REPO,
    encoding: "utf8",
  })
    .split("\0")
    .filter((entry) => entry !== "")
    .flatMap((entry) => entry.slice(3).split(" -> "))
    .filter((relative) => /\.(ts|tsx|json)$/.test(relative))
    .filter((relative) => fs.existsSync(path.join(REPO, relative)))
    .filter((relative) => !relative.includes("golden"));
  if (touched.length > 0) {
    execFileSync("pnpm", ["exec", "oxfmt", ...touched], {
      cwd: REPO,
      stdio: "inherit",
    });
  }
}

main();
