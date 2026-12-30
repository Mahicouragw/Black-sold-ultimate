import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const RELEASE_KEY_SHA1 = '8ebad51a4ddbd5172518e97339d636580c5c1e72';
const workflow = await readFile(new URL('../.github/workflows/android.yml', import.meta.url), 'utf8');
const manifest = JSON.parse(await readFile(new URL('../version.json', import.meta.url), 'utf8'));

test('the build refuses to upload an APK signed with any key but the release key', () => {
    const guard = workflow.indexOf('Refuse a build signed with the wrong key');
    const upload = workflow.indexOf('- name: Upload the build');
    assert.ok(guard > 0, 'the guard step exists');
    assert.ok(guard < upload, 'the guard runs before the APK is uploaded or published');
    assert.ok(workflow.includes(`EXPECTED=${RELEASE_KEY_SHA1}`), 'the guard names the committed release key');
    assert.match(workflow, /exit 1/, 'a wrong key stops the job');
});

test('the release note tells the owner the registered fingerprint, not the CI guess', () => {
    assert.ok(workflow.includes('SIGNER="${SHA1:-unknown}"'));
    assert.match(workflow, /"\$\{SHA1:-unknown\}"/);
});

test('the changelog no longer says Christmas appears in December', () => {
    assert.equal(manifest.changelog.includes('డిసెంబర్'), false, 'no December-only Christmas line');
    assert.ok(manifest.changelog.includes('12 లైట్స్'), 'the 12 Lights story is named');
});
