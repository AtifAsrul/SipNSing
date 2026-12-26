import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initializeApp, deleteApp } from 'firebase/app';
import {
    connectFirestoreEmulator,
    doc,
    getDoc,
    getDocs,
    getFirestore,
    query,
    serverTimestamp,
    setDoc,
    setLogLevel,
    where,
    writeBatch,
} from 'firebase/firestore';
import { eventStore } from '../src/eventStore.js';
import { compareRequests } from '../src/queue.js';

// This suite uses only the local demo project. Each run gets its own emulator namespace.
setLogLevel('error'); // Expected denied writes would otherwise obscure test failures.
const projectId = 'demo-show-' + Date.now().toString(36);
const emulator = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8187';
assert.match(emulator, /^127\.0\.0\.1:\d{1,5}$/, 'Use a local Firestore emulator only');
const base = 'http://' + emulator;
const email = (role) => role + '@example.test';
function client(role, provider = 'google.com', verified = true, address = email(role)) {
    const app = initializeApp({ projectId, apiKey: 'demo', appId: 'demo' }, role);
    const db = getFirestore(app);
    connectFirestoreEmulator(
        db,
        '127.0.0.1',
        Number(emulator.split(':')[1]),
        role === 'guest'
            ? {}
            : {
                  mockUserToken: {
                      sub: role, email: address, email_verified: verified,
                      firebase: { sign_in_provider: provider },
                  },
              },
    );
    return { app, db, ...eventStore(db) };
}
const fields = {
    singerName: 'Test singer',
    song: 'Soundcheck',
    artist: 'Test artist',
    igHandle: '@private',
    technicalNeeds: 'Two microphones',
    youtubeUrl: 'https://youtu.be/WdQY1RED7es',
    performanceStyle: 'backing',
    backingTrack: 'original',
};
test('signup control, permissions, concurrent hosts and event archiving', { timeout: 90000 }, async (t) => {
    const guest = client('guest'),
        host = client('host'),
        marketing = client('marketing'),
        shared = client('shared', 'password', false),
        unverified = client('unverified', 'google.com', false, email('host')),
        unassigned = client('unassigned', 'password', true, email('host'));
    const clients = [guest, host, marketing, shared, unverified, unassigned];
    t.after(() => Promise.all(clients.map((c) => deleteApp(c.app))));
    // Load the exact checked-in rules into this isolated emulator namespace.
    const { readFile } = await import('node:fs/promises');
    const content = (await readFile(new URL('../firestore.rules', import.meta.url), 'utf8')).replace(
        /^\uFEFF/,
        '',
    );
    const rules = await fetch(base + '/emulator/v1/projects/' + projectId + ':securityRules', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content }] } }),
    });
    assert.equal(rules.status, 200, await rules.text());
    async function seed(path, fields) {
        const seeded = await fetch(
            base + '/v1/projects/' + projectId + '/databases/(default)/documents/' + path,
            {
                method: 'PATCH',
                headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
                body: JSON.stringify({ fields }),
            },
        );
        assert.equal(seeded.status, 200, await seeded.text());
    }
    for (const role of ['host', 'marketing'])
        await seed('staff/' + email(role), { role: { stringValue: role } });
    await seed('staffByUid/shared', { role: { stringValue: 'host' } });
    const event = 'original';
    const get = async (id) => ({ ...(await getDoc(host.requestRef(event, id))).data(), id });
    const receipt = async (id) => (await getDoc(guest.receiptRef(event, id))).data();
    const publicLine = (id = event) =>
        getDocs(query(guest.lineupRef(id), where('status', 'in', ['queued', 'playing'])));
    const deny = (promise) => assert.rejects(promise, { code: 'permission-denied' });
    // Bypass application validation in these checks to exercise the deployed rules.
    const submitDirect = (id, changed = {}, extra = {}) => {
        const batch = writeBatch(guest.db);
        const data = { ...fields, createdAt: serverTimestamp(), status: 'pending', ...changed };
        batch.set(guest.requestRef(event, id), data);
        const { status, singerName, song, artist, createdAt } = data;
        batch.set(guest.receiptRef(event, id), {
            status, singerName, song, artist, createdAt, queueOrder: null, orderTie: null, ...extra,
        });
        return batch.commit();
    };
    await guest.submitRequest(event, 'a', fields);
    await guest.submitRequest(event, 'a', fields);
    assert.equal((await getDocs(host.requestsRef(event))).size, 1);
    assert.equal((await publicLine()).size, 0);
    assert.equal((await receipt('a')).status, 'pending');
    await deny(getDoc(guest.requestRef(event, 'a')));
    await deny(getDocs(guest.lineupRef(event)));
    await deny(submitDirect('extra', {}, { igHandle: fields.igHandle }));
    await deny(submitDirect('mismatch', {}, { song: 'Different' }));
    await deny(submitDirect('invalid', { youtubeUrl: 'https://example.org/track' }));
    await deny(submitDirect('redirect', { youtubeUrl: 'https://youtube.com/redirect?q=example' }));
    await deny(submitDirect('empty', { song: '   ' }));
    await deny(submitDirect('notrack', { backingTrack: 'none', youtubeUrl: '' }));
    await deny(submitDirect('extra-track', { performanceStyle: 'band', backingTrack: 'none' }));
    await deny(setDoc(guest.requestRef(event, 'unpaired'), {
        ...fields, createdAt: serverTimestamp(), status: 'pending',
    }));
    await deny(getDoc(unverified.requestRef(event, 'a')));
    await deny(getDoc(unassigned.requestRef(event, 'a')));
    await deny(getDoc(doc(unassigned.db, 'staffByUid', 'shared')));
    await deny(setDoc(doc(shared.db, 'staffByUid', 'shared'), { role: 'marketing' }));
    assert.equal((await getDoc(doc(shared.db, 'staffByUid', 'shared'))).data().role, 'host');
    assert.equal((await getDoc(shared.requestRef(event, 'a'))).data().igHandle, fields.igHandle);
    await assert.rejects(marketing.updateEvent(event, { signupsOpen: false }), { code: 'permission-denied' });
    await assert.rejects(guest.updateEvent(event, { signupsOpen: false }), { code: 'permission-denied' });
    await assert.rejects(getDocs(guest.requestsRef(event)), { code: 'permission-denied' });
    assert.equal((await getDocs(marketing.requestsRef(event))).size, 1);
    await shared.updateEvent(event, { signupsOpen: false, signupsPaused: true });
    await assert.rejects(guest.submitRequest(event, 'new', fields), /Signups are paused/);
    await deny(submitDirect('paused'));
    await host.updateEvent(event, { signupsOpen: false, signupsPaused: false });
    await assert.rejects(guest.submitRequest(event, 'new', fields), /Signups have closed/);
    await deny(submitDirect('closed'));
    await guest.submitRequest(event, 'a', fields);
    const stale = await get('a');
    await shared.changeRequest(event, stale, 'edit', { fields: { artist: 'Correct artist' } });
    await assert.rejects(host.changeRequest(event, stale, 'approve', { url: '' }), /Another desk/);
    await assert.rejects(host.changeRequest(event, stale, 'edit', { fields: { song: 'Other' } }), /Another desk/);
    await host.changeRequest(event, await get('a'), 'approve', { fields: { song: 'Correct title' } });
    assert.equal((await publicLine()).size, 1);
    const publicAct = await receipt('a');
    assert.deepEqual(Object.keys(publicAct).sort(), [
        'artist', 'createdAt', 'orderTie', 'queueOrder', 'singerName', 'song', 'status',
    ]);
    assert.equal(publicAct.song, 'Correct title');
    assert.equal(publicAct.artist, 'Correct artist');
    assert.equal((await get('a')).youtubeUrl, fields.youtubeUrl);
    await deny(getDoc(guest.requestRef(event, 'a')));
    await deny(setDoc(host.receiptRef(event, 'a'), { ...publicAct, technicalNeeds: 'private' }));
    await deny(setDoc(host.receiptRef(event, 'a'), { ...publicAct, song: 'Stale' }));
    await deny(setDoc(marketing.receiptRef(event, 'a'), publicAct));
    await host.updateEvent(event, { signupsOpen: true, stageMode: 'karaoke' });
    const acoustic = { ...fields, performanceStyle: 'acoustic', backingTrack: 'none', youtubeUrl: '' };
    const band = { ...acoustic, performanceStyle: 'band' };
    await deny(submitDirect('acoustic', acoustic));
    await assert.rejects(guest.submitRequest(event, 'b', acoustic), /stage setup/);
    await host.updateEvent(event, { stageMode: 'acoustic' });
    await deny(submitDirect('band', band));
    await guest.submitRequest(event, 'b', acoustic);
    await host.updateEvent(event, { stageMode: 'all' });
    await guest.submitRequest(event, 'c', band);
    await Promise.all(
        ['b', 'c'].map(async (id) => host.changeRequest(event, await get(id), 'approve', { url: '' })),
    );
    const all = await Promise.all(['a', 'b', 'c'].map(get));
    assert.equal(new Set(all.map((r) => r.queueOrder)).size, 3);
    const sorted = all.sort(compareRequests);
    assert.equal(sorted[0].id, 'a');
    await host.changeRequest(event, sorted[1], 'move', { other: sorted[0] });
    assert.ok(compareRequests(await get(sorted[1].id), await get('a')) < 0);
    assert.ok(compareRequests(await receipt(sorted[1].id), await receipt('a')) < 0);
    await assert.rejects(host.changeRequest(event, sorted[0], 'start', { playing: null }), /order changed/);
    const beforeEdit = await get('a');
    await shared.changeRequest(event, beforeEdit, 'edit', { fields: { youtubeUrl: '' } });
    await assert.rejects(host.changeRequest(event, beforeEdit, 'start', { playing: null }), /Another desk/);
    const starts = await Promise.allSettled([host, shared].map(async (desk, i) =>
        desk.changeRequest(event, await get(i ? 'a' : 'b'), 'start', { playing: null }),
    ));
    assert.equal(starts.filter((r) => r.status === 'fulfilled').length, 1);
    const config = (await getDoc(guest.configRef)).data();
    assert.equal(config.currentAct, undefined);
    assert.equal(config.orderCounter, undefined);
    await deny(getDoc(doc(guest.db, 'events', event)));
    const current = (await getDoc(doc(host.db, 'events', event))).data().currentAct;
    assert.equal((await receipt(current)).status, 'playing');
    const second = current === 'a' ? 'b' : 'a';
    await shared.changeRequest(event, await get(second), 'start', { playing: current });
    assert.ok((await get(current)).completedAt);
    assert.equal((await receipt(current)).status, 'completed');
    await host.changeRequest(event, await get(second), 'finish');
    assert.ok((await get(second)).completedAt);
    await host.changeRequest(event, await get('c'), 'skip');
    assert.equal((await publicLine()).size, 0);
    await host.changeRequest(event, await get('c'), 'restore');
    assert.equal((await get('c')).status, 'queued');
    const legacy = {
        status: { stringValue: 'queued' }, singerName: { stringValue: 'Guest' },
        song: { stringValue: 'Legacy' }, artist: { stringValue: 'Artist' },
        igHandle: { stringValue: '@personal' },
    };
    // Check more than one batch, including a previously published row.
    await Promise.all(Array.from({ length: 10 }, (_, i) => seed('requests/legacy' + i, legacy)));
    assert.equal(await host.syncLineup(event), 11);
    assert.equal((await publicLine()).size, 11);
    assert.equal((await receipt('legacy0')).igHandle, undefined);
    await host.changeRequest(event, await get('legacy0'), 'reject');
    assert.equal((await receipt('legacy0')).status, 'rejected');
    await host.nextEvent(event, 'Encore', 'Music Society');
    const next = (await getDoc(host.configRef)).data().eventId;
    await guest.submitRequest(next, 'd', fields);
    await assert.rejects(guest.submitRequest(event, 'late', fields));
    await deny(getDoc(guest.receiptRef(event, 'c')));
    await deny(publicLine());
    await deny(getDoc(guest.requestRef(next, 'd')));
    const nextGuest = (await getDoc(host.requestRef(next, 'd'))).data();
    await host.changeRequest(next, { ...nextGuest, id: 'd' }, 'approve');
    assert.equal((await publicLine(next)).size, 1);
    assert.equal((await getDocs(host.requestsRef(event))).size, 13);
    assert.equal((await getDoc(doc(host.db, 'events', event))).data().title, 'Sip n Sing');
    assert.equal((await getDocs(marketing.requestsRef(next))).size, 1);
});
