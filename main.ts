// Embergrid — turn-based tactics on a burning chessboard of ash and shrines:
// four heroes, initiative order, 2 AP activations, cover/high-ground/flanking
// forecasts, overwatch, boons between three battlefields, and a boss who
// summons skitters. This file is only the hand-in; the game lives in game/.
// The playable game is game/: static files a desktop browser loads offline
// (index.html plus ES modules and one stylesheet, no library, no network).
// This program hands the entry in: it copies game/ and screenshots/ to
// /output and writes /output/dossier.json with buildDossier from the kit's
// vendored library (vendor/makefun-game.ts, unchanged).
//
// Local play:  node serve.ts        then open http://localhost:8080
// Local check: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Pre-flight: refuse early, with a named reason, rather than handing the
// grader a dossier built from a half-copied tree.
function preflight(): string[] {
  const problems: string[] = [];
  if (!existsSync(join(here, 'game', 'index.html'))) problems.push('game/index.html is missing');
  const shotsDir = join(here, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => /\.(png|jpe?g)$/i.test(name))
    : [];
  if (shots.length < 3 || shots.length > 4) {
    problems.push(`screenshots/ must hold 3 or 4 images, found ${shots.length}`);
  }
  for (const shot of shots) {
    const bytes = statSync(join(shotsDir, shot)).size;
    if (bytes > 262144) problems.push(`screenshots/${shot} is ${bytes} bytes, over the 256 KiB cap`);
  }
  return problems;
}

const problems = preflight();
if (problems.length > 0) {
  for (const problem of problems) console.error('Embergrid pre-flight:', problem);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the
// others refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shotCount = readdirSync(join(out, 'screenshots')).length;
  console.log(
    `Embergrid handed in: game/, ${shotCount} screenshots and a ${dossier.length}-byte dossier.json written to ${out}`,
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('Dossier refused:', err.message);
  process.exitCode = 1;
}
