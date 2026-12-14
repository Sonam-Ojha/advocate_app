/**
 * Phase 15 (D1) codemod: wraps module-level `StyleSheet.create(...)` in `themedStyles(() => ...)`
 * so the styles are built per colour scheme, adds the import, and reports every remaining
 * module-level read of a colour token (those must be moved into a function by hand).
 *
 *   node scripts/theme-codemod.mjs          # convert + report
 *   node scripts/theme-codemod.mjs --check  # report only (exit 1 when something is left)
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = path.resolve(import.meta.dirname, '../src');
const check = process.argv.includes('--check');
const IMPORT = "import { themedStyles } from '@/theme/themedStyles';";

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'test') continue;
      walk(full, out);
    } else if (/\.(tsx?|mts)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(full);
  }
  return out;
}

const isFunctionLike = (node) =>
  ts.isFunctionDeclaration(node) ||
  ts.isFunctionExpression(node) ||
  ts.isArrowFunction(node) ||
  ts.isMethodDeclaration(node) ||
  ts.isGetAccessorDeclaration(node) ||
  ts.isSetAccessorDeclaration(node) ||
  ts.isConstructorDeclaration(node);

function atModuleScope(node) {
  for (let p = node.parent; p; p = p.parent) if (isFunctionLike(p)) return false;
  return true;
}

function isStyleSheetCreate(node) {
  return (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.expression.getText() === 'StyleSheet' &&
    node.expression.name.text === 'create'
  );
}

/** Names bound to `tokens.color` in this file (e.g. `const c = tokens.color`). */
function colorAliases(sf) {
  const names = new Set();
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.initializer && node.initializer.getText(sf) === 'tokens.color' && ts.isIdentifier(node.name)) {
      names.add(node.name.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return names;
}

function colourReadsAtModuleScope(sf) {
  const aliases = colorAliases(sf);
  const found = [];
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const target = node.expression.getText(sf);
      if ((aliases.has(target) || target === 'tokens.color') && atModuleScope(node)) {
        const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
        found.push(`${line + 1}: ${node.getText(sf)}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

let converted = 0;
let sheets = 0;
const leftovers = [];

for (const file of walk(root)) {
  if (file.split(path.sep).join('/').endsWith('theme/themedStyles.ts')) continue;
  let text = fs.readFileSync(file, 'utf8');
  let sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

  if (!check) {
    const edits = [];
    for (const statement of sf.statements) {
      if (!ts.isVariableStatement(statement)) continue;
      for (const decl of statement.declarationList.declarations) {
        if (decl.initializer && isStyleSheetCreate(decl.initializer)) edits.push(decl.initializer);
      }
    }
    if (edits.length > 0) {
      for (const call of edits.sort((a, b) => b.getStart(sf) - a.getStart(sf))) {
        const start = call.getStart(sf);
        const end = call.getEnd();
        text = `${text.slice(0, start)}themedStyles(() => ${text.slice(start, end)})${text.slice(end)}`;
      }
      if (!text.includes(IMPORT)) {
        const lastImport = [...sf.statements].filter(ts.isImportDeclaration).pop();
        const at = lastImport ? lastImport.getEnd() : 0;
        text = `${text.slice(0, at)}\n${IMPORT}${text.slice(at)}`;
      }
      fs.writeFileSync(file, text);
      converted += 1;
      sheets += edits.length;
      sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    }
  }

  const reads = colourReadsAtModuleScope(sf);
  if (reads.length > 0) leftovers.push({ file: path.relative(root, file), reads });
}

if (!check) console.log(`Converted ${sheets} style sheets in ${converted} files.`);
for (const { file, reads } of leftovers) console.log(`${file}\n  ${reads.join('\n  ')}`);
console.log(leftovers.length === 0 ? 'No module-level colour reads left.' : `${leftovers.length} files still read colours at module level.`);
if (check && leftovers.length > 0) process.exit(1);
