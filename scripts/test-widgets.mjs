import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const outDir = 'tests/.tmp';
mkdirSync(outDir, { recursive: true });

const entries = ['tests/widgets.test.ts', 'tests/voice.test.ts', 'tests/timer-notify.test.ts', 'tests/calendar.test.ts', 'tests/features.test.ts', 'tests/media.test.ts'];
for (const entry of entries) {
  const name = entry.split('/').pop().replace(/\.ts$/, '');
  const outfile = `${outDir}/${name}.mjs`;
  await build({
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
    logLevel: 'silent',
  });
  await import(pathToFileURL(outfile).href);
}
