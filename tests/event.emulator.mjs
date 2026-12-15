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
    where,
} from 'firebase/firestore';
import { eventStore } from '../src/eventStore.js';
import { compareRequests } from '../src/queue.js';

// This suite uses only the local demo project. Each run gets its own emulator namespace.
const projectId = 'demo-show-' + Date.now().toString(36);
const base = 'http://127.0.0.1:8187';
const email = (role) => role + '@example.test';
function client(role) {
    const app = initializeApp({ projectId, apiKey: 'demo', appId: 'demo' }, role);
    const db = getFirestore(app);
    connectFirestoreEmulator(
        db,
        '127.0.0.1',
        8187,
        role === 'guest'
            ? {}
            : {
                  mockUserToken: { sub: role, email: email(role), email_verified: true },
              },
    );
    return { app, db, ...eventStore(db) };
}
const fields = {
    singerName: 'Test singer',
    song: 'Soundcheck',
    artist: 'Test artist',
    igHandle: '',
    technicalNeeds: null,
    performanceStyle: 'backing',
    backingTrack: 'original',
};
test('signup control, permissions, concurrent hosts and event archiving', { timeout: 90000 }, async (t) => {
    const guest = client('guest'),
        host = client('host'),
        marketing = client('marketing');
    t.after(() => Promise.all([guest, host, marketing].map((c) => deleteApp(c.app))));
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
    for (const role of ['host', 'marketing']) {
        const seeded = await fetch(
            base + '/v1/projects/' + projectId + '/databases/(default)/documents/staff/' + email(role),
            {
                method: 'PATCH',
                headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
                body: JSON.stringify({ fields: { role: { stringValue: role } } }),
            },
        );
        assert.equal(seeded.status, 200);
    }
    const event = 'original';
    const get = async (id) => ({ ...(await getDoc(host.requestRef(event, id))).data(), id });
    await guest.submitRequest(event, 'a', fields);
    await guest.submitRequest(event, 'a', fields);
    assert.equal((await getDocs(host.requestsRef(event))).size, 1);
    await assert.rejects(marketing.updateEvent(event, { signupsOpen: false }), { code: 'permission-denied' });
    await assert.rejects(guest.updateEvent(event, { signupsOpen: false }), { code: 'permission-denied' });
    await assert.rejects(getDocs(guest.requestsRef(event)), { code: 'permission-denied' });
    assert.equal((await getDocs(marketing.requestsRef(event))).size, 1);
    await host.updateEvent(event, { signupsOpen: false });
    await assert.rejects(guest.submitRequest(event, 'new', fields), /Signups have closed/);
    await assert.rejects(
        setDoc(guest.requestRef(event, 'stale'), {
            ...fields,
            status: 'pending',
            createdAt: serverTimestamp(),
        }),
        { code: 'permission-denied' },
    );
    await guest.submitRequest(event, 'a', fields);
    await host.changeRequest(event, await get('a'), 'approve', { url: '' });
    const publicLine = () =>
        getDocs(query(guest.requestsRef(event), where('status', 'in', ['queued', 'playing'])));
    assert.equal((await publicLine()).size, 1);
    await host.updateEvent(event, { signupsOpen: true });
    await Promise.all(['b', 'c'].map((id) => guest.submitRequest(event, id, fields)));
    await Promise.all(
        ['b', 'c'].map(async (id) => host.changeRequest(event, await get(id), 'approve', { url: '' })),
    );
    const all = await Promise.all(['a', 'b', 'c'].map(get));
    assert.equal(new Set(all.map((r) => r.queueOrder)).size, 3);
    const sorted = all.sort(compareRequests);
    assert.equal(sorted[0].id, 'a');
    await host.changeRequest(event, sorted[1], 'move', { other: sorted[0] });
    assert.ok(compareRequests(await get(sorted[1].id), await get('a')) < 0);
    const starts = await Promise.allSettled(
        ['a', 'b'].map(async (id) => host.changeRequest(event, await get(id), 'start', { playing: null })),
    );
    assert.equal(starts.filter((r) => r.status === 'fulfilled').length, 1);
    const current = (await getDoc(host.configRef)).data().currentAct;
    await host.changeRequest(event, await get(current), 'finish');
    await host.changeRequest(event, await get('c'), 'skip');
    await host.changeRequest(event, await get('c'), 'restore');
    assert.equal((await get('c')).status, 'queued');
    await host.nextEvent(event, 'Encore', 'Music Society');
    const next = (await getDoc(host.configRef)).data().eventId;
    await guest.submitRequest(next, 'd', fields);
    await assert.rejects(guest.submitRequest(event, 'late', fields));
    assert.equal((await getDocs(host.requestsRef(event))).size, 3);
    assert.equal((await getDoc(doc(host.db, 'events', event))).data().title, 'Sip n Sing');
    assert.equal((await getDocs(marketing.requestsRef(next))).size, 1);
});
