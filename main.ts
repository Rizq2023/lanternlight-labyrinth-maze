// Lanternlight Labyrinth hand-in.
// Copies game/ plus screenshots/ into the output folder, then asks the
// vendored make.fun library to build dossier.json from what landed there.
// Deterministic on purpose: no clock, no dice, no environment reads beyond
// MAKEFUN_OUTPUT_DIR, so two grader runs produce identical bytes.
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const destination = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// Gate limits mirrored locally, so a refusal here matches a refusal there.
const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stageFolder(name: string): void {
  const source = join(here, name);
  if (existsSync(source)) cpSync(source, join(destination, name), { recursive: true });
}

function listSizes(dir: string, label: string, sink: string[]): void {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, item.name);
    const shownPath = label ? `${label}/${item.name}` : item.name;
    if (item.isDirectory()) listSizes(fullPath, shownPath, sink);
    else if (item.isFile()) sink.push(`${shownPath}: ${statSync(fullPath).size} bytes`);
  }
}

function tally(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, item.name);
    if (item.isDirectory()) {
      const inner = tally(fullPath);
      files += inner.files;
      bytes += inner.bytes;
    } else if (item.isFile()) {
      files += 1;
      bytes += statSync(fullPath).size;
    }
  }
  return { files, bytes };
}

function reportHandIn(expectedBytes: number): void {
  const raw = readFileSync(join(destination, 'dossier.json'), 'utf8');
  // Read-back guard: the file on disk must be the dossier we just built,
  // byte for byte in length, with no stray whitespace-only text inside.
  const rawBytes = Buffer.byteLength(raw, 'utf8');
  if (rawBytes !== expectedBytes) {
    throw new Error(`dossier.json read back as ${rawBytes} bytes, expected ${expectedBytes}`);
  }
  if (raw.trim().length === 0) throw new Error('dossier.json is whitespace only');
  const parsed = JSON.parse(raw) as {
    cover?: string;
    text?: string;
  };
  if (!parsed.text || parsed.text.trim().length === 0) {
    throw new Error('dossier.json carries no usable text');
  }
  const coverName = typeof parsed.cover === 'string' ? parsed.cover.trim() : '';
  if (coverName && !existsSync(join(destination, 'screenshots', coverName))) {
    throw new Error(`dossier cover ${coverName} is missing from screenshots/`);
  }
  const game = tally(join(destination, 'game'));
  const shots = readdirSync(join(destination, 'screenshots')).filter((n) => !n.startsWith('.'));
  console.log(`hand-in: ${game.files} game files (${game.bytes} bytes), ${shots.length} screenshots: ${shots.join(', ')}`);
  console.log(`cover: ${parsed.cover ?? '(none)'}; dossier text ${parsed.text.length} chars`);
}

mkdirSync(destination, { recursive: true });
stageFolder('game');
stageFolder('screenshots');

try {
  const dossier = buildDossier(destination, limits);
  writeFileSync(join(destination, 'dossier.json'), dossier);
  console.log(`dossier written: ${dossier.length} bytes`);
  reportHandIn(dossier.length);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`dossier refused: ${err.message}`);
  const lines: string[] = [];
  listSizes(join(destination, 'game'), 'game', lines);
  listSizes(join(destination, 'screenshots'), 'screenshots', lines);
  for (const line of lines) console.error(`  ${line}`);
  process.exitCode = 1;
}
