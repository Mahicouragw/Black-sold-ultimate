/**
 * The update manifest and the build must agree.
 *
 * `version.json` is what a player's phone reads to decide whether a newer build
 * exists; `android/app/build.gradle` is what the build actually is. If the two
 * drift apart the app either offers an update that is already installed or
 * never offers one at all, so the release stops here instead.
 */
import { readFile } from 'node:fs/promises';

const [manifest, gradle] = await Promise.all([
  readFile(new URL('../version.json', import.meta.url), 'utf8').then(JSON.parse),
  readFile(new URL('../android/app/build.gradle', import.meta.url), 'utf8')
]);

const code = Number((/versionCode\s+(\d+)/.exec(gradle) || [])[1]);
const name = (/versionName\s+"([^"]+)"/.exec(gradle) || [])[1];

const problems = [];
if (!Number.isFinite(code) || code <= 0) problems.push('android/app/build.gradle has no versionCode');
if (!name) problems.push('android/app/build.gradle has no versionName');
if (manifest.version_code !== code) problems.push(`version.json says version_code ${manifest.version_code}, the build says ${code}`);
if (manifest.version_name !== name) problems.push(`version.json says version_name ${manifest.version_name}, the build says ${name}`);
if (!/^https:\/\//.test(String(manifest.apk_url || ''))) problems.push('version.json apk_url must be an https link');
if (typeof manifest.force_update !== 'boolean') problems.push('version.json force_update must be true or false');

if (problems.length) {
  console.error('Update manifest does not match the build:');
  for (const problem of problems) console.error(` - ${problem}`);
  process.exit(1);
}
console.log(`Update manifest matches the build: ${name} (${code}).`);
