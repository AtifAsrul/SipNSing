import assert from 'node:assert/strict';
import test from 'node:test';
import { db } from '../src/demo/firebase.js';
import {
    collection, doc, getDocs, limit, onSnapshot, orderBy, query, resetDemo,
    runTransaction, serverTimestamp, startAfter, where,
} from '../src/demo/firestore.js';

test('preview persists atomic writes, updates other tabs and resets only rehearsal data', async (t) => {
    const storage = new Map([['unrelated', 'unchanged']]);
    globalThis.window = new EventTarget();
    window.localStorage = {
        getItem: (key) => storage.get(key),
        setItem: (key, value) => storage.set(key, value),
    };
    let settings;
    const config = doc(db, 'settings', 'config');
    const stop = onSnapshot(config, {}, (snap) => { settings = snap.data(); }, assert.fail);
    t.after(() => {
        stop();
        delete globalThis.window;
    });
    const event = settings.eventId;
    const requests = collection(db, 'events', event, 'requests');
    const draft = doc(requests);
    assert.match(draft.id, /^[a-zA-Z0-9_-]+$/);
    assert.notEqual(draft.id, doc(requests).id);
    const lineup = collection(db, 'events', event, 'lineup');
    const live = await getDocs(query(lineup, where('status', 'in', ['queued', 'playing'])));
    assert.equal(live.size, 4);
    assert.ok(live.docs.every((item) => !('igHandle' in item.data())));
    const order = orderBy('createdAt', 'desc');
    const first = await getDocs(query(requests, order, limit(2)));
    const rest = await getDocs(query(requests, order, startAfter(first.docs.at(-1))));
    assert.equal(first.size, 2);
    assert.equal(rest.size, 5);
    assert.ok(first.docs[1].data().createdAt.toMillis() > rest.docs[0].data().createdAt.toMillis());
    await assert.rejects(runTransaction(db, async (tx) => {
        tx.update(config, { eventId: 'stale' });
        throw Error('Cancelled');
    }), /Cancelled/);
    await runTransaction(db, async (tx) => {
        assert.equal((await tx.get(config)).data().eventId, event);
        tx.set(config, { signupsPaused: true, changedAt: serverTimestamp() }, { merge: true });
    });
    assert.equal(settings.signupsPaused, true);
    assert.ok(settings.changedAt.toDate() instanceof Date);
    const key = [...storage.keys()].find((name) => name !== 'unrelated');
    const data = JSON.parse(storage.get(key));
    data[config.path].signupsPaused = false;
    storage.set(key, JSON.stringify(data));
    window.dispatchEvent(Object.assign(new Event('storage'), { key }));
    assert.equal(settings.signupsPaused, false);
    await resetDemo();
    assert.notEqual(settings.eventId, event);
    assert.equal((await getDocs(requests)).size, 0);
    assert.equal(storage.get('unrelated'), 'unchanged');
});
