// EMBERDEEP hand-in program (Node 22, standard library only).
//
// The game itself is the static site under game/ plus the screenshots under
// screenshots/. This program copies both into the output directory
// (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and writes
// dossier.json there using the kit's vendored buildDossier, so the judge
// reads exactly the files that were handed in.
//
// Run locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync,
  rmSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the sealed scorer applies; text_max_bytes is the only one that
// shapes dossier bytes, the rest refuse an entry the scorer would refuse.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Empty the output directory's contents. The directory itself is never
 *  removed, renamed or chmodded: the grader owns it. */
function clearContents(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

/** Copy a tree file by file, forcing 0755 on folders and 0644 on files.
 *  The repository may be mounted read-only, and copied modes would
 *  otherwise leak that into the output. */
function copyTree(from: string, to: string): number {
  mkdirSync(to, { recursive: true });
  chmodSync(to, 0o755);
  let copied = 0;
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) {
      copied += copyTree(src, dst);
    } else if (entry.isFile()) {
      copyFileSync(src, dst);
      chmodSync(dst, 0o644);
      copied += 1;
    }
  }
  return copied;
}

/** Fail loudly before copying if the entry is incomplete: a missing
 *  index.html or the wrong number of screenshots would only be refused
 *  later by the dossier builder with a less obvious message. */
function preflight(): string[] {
  const problems: string[] = [];
  if (!existsSync(join(repoRoot, 'game', 'index.html'))) {
    problems.push('game/index.html is missing');
  }
  const shotsDir = join(repoRoot, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => !name.startsWith('.'))
    : [];
  if (shots.length < 3 || shots.length > 4) {
    problems.push(`screenshots/ holds ${shots.length} images, the gate wants 3 or 4`);
  }
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > CAPS.screenshots.max_bytes) {
      problems.push(`screenshots/${name} is ${bytes} bytes, over the 262144 cap`);
    }
  }
  return problems;
}

function handIn(): void {
  const problems = preflight();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`main.ts: ${problem}`);
    process.exitCode = 1;
    return;
  }
  clearContents(outputDir);
  const gameFiles = copyTree(join(repoRoot, 'game'), join(outputDir, 'game'));
  let shotFiles = 0;
  if (existsSync(join(repoRoot, 'screenshots'))) {
    shotFiles = copyTree(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'));
  } else {
    mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
    chmodSync(join(outputDir, 'screenshots'), 0o755);
  }

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(outputDir, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: dossier refused (${err.message})`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
  const dossierPath = join(outputDir, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  chmodSync(dossierPath, 0o644);
  console.log(
    `EMBERDEEP handed in: ${gameFiles} game files, ${shotFiles} screenshots, `
    + `dossier.json ${statSync(dossierPath).size} bytes -> ${outputDir}`,
  );
}

handIn();
