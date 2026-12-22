// Renders every Mermaid diagram in content/diagrams/*.mmd to a WebP in
// public/images/blog/diagrams/, so a post can use a plain image instead of a
// ```mermaid block (the site has no Mermaid renderer, so a block shows as raw text).
//
// Usage: pnpm render:diagrams            (all diagrams)
//        pnpm render:diagrams <name>     (one diagram, without the .mmd)
//
// Needs the Mermaid CLI on PATH: brew install mermaid-cli

import sharp from 'sharp';
import { execFileSync } from 'child_process';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

const SOURCE_DIR = path.join(process.cwd(), 'content', 'diagrams');
const OUTPUT_DIR = path.join(process.cwd(), 'public', 'images', 'blog', 'diagrams');
// Shared theme built from the site palette in app/globals.css, applied to every diagram.
const CONFIG = path.join(SOURCE_DIR, 'mermaid.config.json');

// The site's page color (--background). Not transparent: the site has a dark
// mode, and the navy text would disappear on a transparent image there.
const BACKGROUND = '#f9f6f1';
// Rendered at 2x so the diagram stays sharp on high-density screens.
const SCALE = '2';
const WEBP_QUALITY = 90;

function checkMmdc(): void {
  try {
    execFileSync('mmdc', ['--version'], { stdio: 'ignore' });
  } catch {
    throw new Error('mmdc not found on PATH. Install it with: brew install mermaid-cli');
  }
}

async function render(name: string, tmpDir: string): Promise<void> {
  const input = path.join(SOURCE_DIR, `${name}.mmd`);
  const png = path.join(tmpDir, `${name}.png`);
  const output = path.join(OUTPUT_DIR, `${name}.webp`);

  execFileSync('mmdc', ['-i', input, '-o', png, '-b', BACKGROUND, '-s', SCALE, '-c', CONFIG], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const info = await sharp(png).webp({ quality: WEBP_QUALITY }).toFile(output);
  console.log(`rendered ${path.relative(process.cwd(), output)} (${info.width}x${info.height}, ${Math.round(info.size / 1024)} KB)`);
}

async function main(): Promise<void> {
  checkMmdc();
  const only = process.argv[2];
  const all = (await fs.readdir(SOURCE_DIR))
    .filter((f) => f.endsWith('.mmd'))
    .map((f) => f.replace(/\.mmd$/, ''));
  const names = only ? all.filter((n) => n === only) : all;

  if (names.length === 0) {
    throw new Error(only ? `No diagram named ${only}.mmd in content/diagrams` : 'No .mmd files in content/diagrams');
  }

  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'render-diagrams-'));
  try {
    for (const name of names) await render(name, tmpDir);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
  console.log(`done: ${names.length} diagram(s)`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
