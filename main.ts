// When the Mountain Calls — the hand-in program.
//
// The grader runs this file (Node 22+, standard library only) to stage the
// finished game for judging. It copies the static game under game/ and the
// renders under screenshots/ into the output folder, then asks the vendored
// make.fun library to write dossier.json there — the summary the gate and
// the judge read. Nothing here is the game itself; the game is the plain
// static files in game/, played offline in a desktop browser.
//
// Try it outside the grader with an output folder of your own:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// With MAKEFUN_OUTPUT_DIR unset it writes to /output, the grader's folder.
// To play instead, run `node serve.ts` and open http://localhost:8080.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
} from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// The repository's own folder, and the folder the staged entry goes to.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const destDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The limits the scorer enforces (its reference gate): the text budget sets
// how much source the dossier may carry, and the rest refuse an entry the
// scorer would refuse outright — too many screenshots, one too big, too many
// files or bytes under game/, or a path under game/ too long.
const limits: DossierCaps = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

// Stage the game and its screenshots, then ask the library for the dossier.
fs.mkdirSync(destDir, { recursive: true });
fs.cpSync(path.join(repoRoot, 'game'), path.join(destDir, 'game'), { recursive: true });
fs.mkdirSync(path.join(destDir, 'screenshots'), { recursive: true });
if (fs.existsSync(path.join(repoRoot, 'screenshots'))) {
  fs.cpSync(path.join(repoRoot, 'screenshots'), path.join(destDir, 'screenshots'), { recursive: true });
}

try {
  fs.writeFileSync(path.join(destDir, 'dossier.json'), buildDossier(destDir, limits));
} catch (problem) {
  if (!(problem instanceof DossierError)) throw problem;
  // buildDossier stops at the first problem it meets; list every one instead,
  // each with the path and the cap it is over, so one local run shows all of
  // them. The grader keeps a run's output, so read this locally before sending.
  console.error(describeFailure(destDir, 'game', limits, problem));
  process.exitCode = 1;
}

// ---- refusal reporting: the same checks buildDossier applies, listed in full ----

type TreeKind = 'game' | 'app';

interface StagedFile {
  rel: string;
  bytes: number;
}

/** A count or a byte size with thousands separators, for the report. */
function fmt(value: number): string {
  return value.toLocaleString('en-US');
}

/** True when path names a folder; a missing or unreadable path is not one. */
function isFolder(p: string): boolean {
  try {
    return fs.lstatSync(p).isDirectory();
  } catch {
    return false;
  }
}

/**
 * One directory's entries, or an empty list with a note when it cannot be
 * read at all.
 */
function listEntries(dir: string, label: string, problems: string[]) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    problems.push(`dossier: ${label} cannot be read`);
    return [];
  }
}

/**
 * Every refusal buildDossier would make of the staged entry in `dir`, one
 * line each: a cap (`dossier cap:`) naming the path over it and what was
 * measured, or another rule a file breaks (`dossier:`). `kind` is the tree
 * the kit hands in, game or app. Only directory listings and each
 * screenshot's first 8 bytes are read.
 */
function scanForRefusals(dir: string, kind: TreeKind, limits: DossierCaps): string[] {
  const problems: string[] = [];
  const capFor = (key: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined =>
    (limits as unknown as Record<string, number | undefined>)[`${kind}_${key}`];

  // The staged game tree, walked the way buildDossier walks it: every file,
  // folder and link counts as an entry, and the files' sizes are summed.
  const treeRoot = path.join(dir, kind);
  const entryCap = capFor('max_files') ?? Number.POSITIVE_INFINITY;
  const bytesCap = capFor('max_bytes') ?? Number.POSITIVE_INFINITY;
  const pathCap = capFor('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  const files: StagedFile[] = [];
  const folders: string[] = [];
  const overlong: string[] = [];
  // How many entries sit below the tree's root, grouped by top-level folder:
  // where an over-the-cap count comes from.
  const belowRoot = new Map<string, number>();
  let entries = 0;

  const walk = (rel: string): void => {
    const shown = rel === '' ? `${kind}/` : `${kind}/${rel}/`;
    const abs = rel === '' ? treeRoot : path.join(treeRoot, rel);
    for (const entry of listEntries(abs, shown, problems)) {
      const relPath = rel === '' ? entry.name : `${rel}/${entry.name}`;
      const pathBytes = Buffer.byteLength(relPath);
      if (pathBytes > pathCap) {
        overlong.push(`dossier cap: ${kind}/${relPath} runs to ${fmt(pathBytes)} bytes as a path (limit ${fmt(pathCap)})`);
      }
      entries += 1;
      const top = relPath.split('/')[0] ?? '';
      if (rel !== '') belowRoot.set(top, (belowRoot.get(top) ?? 0) + 1);
      const stats = fs.lstatSync(path.join(treeRoot, relPath));
      if (stats.isDirectory()) {
        folders.push(relPath);
        walk(relPath);
      } else if (stats.isFile()) {
        files.push({ rel: relPath, bytes: stats.size });
      } else {
        problems.push(`dossier: ${kind}/${relPath} is a link or special file; ${kind}/ takes plain files and folders only`);
      }
    }
  };

  if (!isFolder(treeRoot)) {
    problems.push(`dossier: ${kind}/ is missing or is not a folder (it holds the static game files, index.html at its root)`);
  } else {
    walk('');
    for (const line of overlong.slice(0, 5)) problems.push(line);
    if (overlong.length > 5) {
      problems.push(`dossier cap: ... and ${fmt(overlong.length - 5)} further paths under ${kind}/ run past ${fmt(pathCap)} bytes`);
    }
    if (entries > entryCap) {
      const fullest = [...belowRoot.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([top, count]) => `${kind}/${top}/ (${fmt(count)})`);
      problems.push(
        `dossier cap: ${kind}/ holds ${fmt(entries)} files and folders (limit ${fmt(entryCap)})` +
          (fullest.length > 0 ? `; the fullest are ${fullest.join(', ')}` : ''),
      );
    }
    const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);
    if (totalBytes > bytesCap) {
      const biggest = [...files]
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 3)
        .map((f) => `${kind}/${f.rel} (${fmt(f.bytes)} bytes)`);
      problems.push(
        `dossier cap: the files under ${kind}/ add up to ${fmt(totalBytes)} bytes (limit ${fmt(bytesCap)}); the largest are ${biggest.join(', ')}`,
      );
    }
    const indexFile = files.find((f) => f.rel === 'index.html');
    if (folders.includes('index.html')) {
      problems.push(`dossier: ${kind}/index.html is a folder, not the page`);
    } else if (indexFile === undefined) {
      problems.push(`dossier: ${kind}/index.html is missing (the page a browser opens, at the root of ${kind}/)`);
    } else if (indexFile.bytes > INDEX_HTML_MAX_BYTES) {
      problems.push(`dossier cap: ${kind}/index.html is ${fmt(indexFile.bytes)} bytes (limit ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  // screenshots/: its plain files whose names do not start with '.', in name
  // order, as buildDossier reads them.
  const shotsDir = path.join(dir, 'screenshots');
  const shotCap = Math.min(limits.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const shotBytesCap = Math.min(limits.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isFolder(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or is not a folder (it holds the PNG or JPEG screenshots; the first by name is the cover)');
  } else {
    const shots = listEntries(shotsDir, 'screenshots/', problems)
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) {
      problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    }
    if (shots.length > shotCap) {
      problems.push(`dossier cap: screenshots/ holds ${fmt(shots.length)} files (limit ${fmt(shotCap)}): ${shots.join(', ')}`);
    }
    const pngHead = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const shotPath = path.join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`dossier: screenshots/${name}: a name uses letters, digits and . _ -, 1 to 128 characters, never starting with . or -`);
      }
      const size = fs.lstatSync(shotPath).size;
      if (size > shotBytesCap) {
        problems.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (limit ${fmt(shotBytesCap)})`);
      }
      const head = Buffer.alloc(8);
      const fd = fs.openSync(shotPath, 'r');
      try {
        fs.readSync(fd, head, 0, 8, 0);
      } finally {
        fs.closeSync(fd);
      }
      const looksPng = head.equals(pngHead);
      const looksJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!looksPng && !looksJpeg) {
        problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds images only; keep a file such as shots.json beside it)`);
      }
    }
  }
  return problems;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal scanForRefusals finds, then buildDossier's own words. */
function describeFailure(dir: string, kind: TreeKind, limits: DossierCaps, err: Error): string {
  let problems: string[] = [];
  try {
    problems = scanForRefusals(dir, kind, limits);
  } catch {
    // A file that went away mid-scan: buildDossier's own words below still name what it refused.
  }
  if (problems.length === 0) return `main.ts: dossier.json was not written: ${err.message}`;
  const count = problems.length === 1 ? '1 reason' : `${problems.length} reasons`;
  return [
    `main.ts: dossier.json was not written: buildDossier refuses this entry (${count}):`,
    ...problems.map((line) => `  ${line}`),
    `(buildDossier stopped at the first one it met: ${err.message})`,
  ].join('\n');
}
