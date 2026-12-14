/**
 * Phase 15 static scan: screens and components take every colour from the tokens
 * (`tokens.color.*`, live for light / dark), never a raw value. A hex literal, a named
 * colour (`'white'`, `'black'`) or an `rgb()` / `rgba()` / `hsl()` call anywhere in
 * `src/**` outside `src/theme` (where the palette is defined) and the tests fails this test.
 */
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(__dirname, '../..');
const SKIP_DIRS = new Set(['__tests__', 'test', 'theme', 'node_modules']);

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) sourceFiles(full, out);
    } else if (/\.(tsx|ts)$/.test(entry.name) && !entry.name.endsWith('.d.ts') && !/\.test\.tsx?$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/** Drops comments so documentation may mention a colour; string contents are kept. */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const RULES: { name: string; pattern: RegExp }[] = [
  { name: 'hex colour', pattern: /(['"`])[^'"`\n]*#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b[^'"`\n]*\1/ },
  { name: 'named colour', pattern: /(['"`])(?:white|black|red|green|blue|gray|grey|yellow|orange|purple)\1/i },
  { name: 'rgb/hsl colour', pattern: /\b(?:rgba?|hsla?)\s*\(/ },
];

function violations(file: string): string[] {
  const lines = withoutComments(fs.readFileSync(file, 'utf8')).split('\n');
  const found: string[] = [];
  lines.forEach((line, index) => {
    for (const rule of RULES) {
      if (rule.pattern.test(line)) found.push(`${path.relative(SRC, file)}:${index + 1} ${rule.name}: ${line.trim()}`);
    }
  });
  return found;
}

describe('no raw colours outside the theme', () => {
  const files = sourceFiles(SRC);

  it('scans the app sources', () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.some((file) => file.endsWith(path.join('components', 'ui', 'Button.tsx')))).toBe(true);
  });

  it('finds no hex literals, named colours or rgb()/hsl() calls', () => {
    expect(files.flatMap(violations)).toEqual([]);
  });

  it('catches each kind of raw colour', () => {
    const tmp = path.join(SRC, 'theme', '__tests__', '.raw-colour-sample.tsx');
    fs.writeFileSync(tmp, "const a = '#fff';\nconst b = { color: 'white' };\nconst c = 'rgba(0, 0, 0, 0.5)';\n// '#123456' in a comment is fine\n");
    try {
      expect(violations(tmp).map((line) => line.split(' ')[1])).toEqual(['hex', 'named', 'rgb/hsl']);
    } finally {
      fs.unlinkSync(tmp);
    }
  });
});
