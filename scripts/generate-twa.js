// Non-interactive TWA Android project generator.
// Reads twa-manifest.json in targetDirectory and scaffolds the Android project
// using @bubblewrap/core directly (bypassing bubblewrap CLI's interactive `init`).
const fs = require('fs');
const path = require('path');
const { TwaManifest, TwaGenerator, ConsoleLog } = require('@bubblewrap/core');

async function main() {
  const targetDirectory = process.argv[2] || '.';
  const manifestPath = path.join(targetDirectory, 'twa-manifest.json');
  const twaManifestJson = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

  const twaManifest = new TwaManifest(twaManifestJson);
  const log = new ConsoleLog('twa-gen');
  const generator = new TwaGenerator();

  await generator.createTwaProject(targetDirectory, twaManifest, log, (current, total) => {
    console.log(`[${current}/${total}] generating project files...`);
  });

  console.log('TWA Android project generated successfully at', targetDirectory);
}

main().catch((e) => {
  console.error('Failed to generate TWA project:');
  console.error(e);
  process.exit(1);
});
