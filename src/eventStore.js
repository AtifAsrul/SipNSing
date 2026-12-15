import { collection, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { compareRequests, getQueueOrder } from './queue.js';
export const legacy = 'original';
export const defaults = {
    eventId: legacy,
    title: 'Sip n Sing',
    society: 'Music Society',
    signupsOpen: true,
    theme: 'default',
};
export function eventStore(db) {
    const configRef = doc(db, 'settings', 'config');

    const requestsRef = (id) =>
        id === legacy ? collection(db, 'requests') : collection(db, 'events', id, 'requests');
    const requestRef = (event, id) => doc(requestsRef(event), id);
    async function active(tx, event) {
        const config = { ...defaults, ...(await tx.get(configRef)).data() };
        if (config.eventId !== event) throw Error('The event has changed. Refresh the lineup.');
        return config;
    }
    function submitRequest(event, id, fields) {
        return runTransaction(db, async (tx) => {
            const ref = requestRef(event, id);
            if ((await tx.get(ref)).exists()) return;
            const config = await active(tx, event);
            if (!config.signupsOpen) throw Error('Signups have closed.');
            tx.set(ref, { ...fields, createdAt: serverTimestamp(), status: 'pending' });
        });
    }
    function updateEvent(event, fields) {
        return runTransaction(db, async (tx) => {
            await active(tx, event);
            tx.set(configRef, fields, { merge: true });
        });
    }
    function nextEvent(event, title, society) {
        const ref = doc(collection(db, 'events'));
        return runTransaction(db, async (tx) => {
            const current = await active(tx, event);
            tx.set(
                doc(db, 'events', event),
                { title: current.title, society: current.society, endedAt: serverTimestamp() },
                { merge: true },
            );
            tx.set(ref, { title, society, startedAt: serverTimestamp() });
            tx.set(configRef, {
                ...defaults,
                title,
                society,
                eventId: ref.id,
                currentAct: null,
                orderCounter: 0,
            });
        });
    }
    function changeRequest(event, row, action, options = {}) {
        return runTransaction(db, async (tx) => {
            const config = await active(tx, event);
            const ref = requestRef(event, row.id);
            const latest = (await tx.get(ref)).data();
            if (!latest || latest.status !== row.status)
                throw Error('This request changed. Check the updated lineup.');
            const allowed = {
                approve: ['pending'],
                restore: ['skipped'],
                start: ['queued'],
                finish: ['playing'],
                move: ['queued'],
                skip: ['queued'],
                reject: ['queued', 'pending', 'skipped'],
                edit: ['queued', 'pending', 'skipped'],
            };
            if (!allowed[action]?.includes(latest.status))
                throw Error('This action is unavailable for the current request.');
            if (action === 'approve' || action === 'restore') {
                const order = Math.max(Date.now(), (config.orderCounter || 0) + 1, (options.tail || 0) + 1);
                tx.set(configRef, { orderCounter: order }, { merge: true });
                tx.update(ref, {
                    status: 'queued',
                    queueOrder: order,
                    ...(action === 'approve' && { youtubeUrl: options.url }),
                });
            } else if (action === 'start') {
                const playing = config.currentAct === undefined ? options.playing : config.currentAct;
                if (playing !== options.playing)
                    throw Error('Another host changed the stage. Check who is on now.');
                if (playing) tx.update(requestRef(event, playing), { status: 'completed' });
                tx.update(ref, { status: 'playing' });
                tx.set(configRef, { currentAct: row.id }, { merge: true });
            } else if (action === 'finish') {
                if (config.currentAct !== undefined && config.currentAct !== row.id)
                    throw Error('Another act is on stage.');
                tx.update(ref, { status: 'completed' });
                tx.set(configRef, { currentAct: null }, { merge: true });
            } else if (action === 'move') {
                const other = options.other;
                const otherRef = requestRef(event, other.id);
                const neighbor = (await tx.get(otherRef)).data();
                const slot = (r) => [getQueueOrder(r), r.orderTie || r.id];
                const prior = { ...latest, id: row.id };
                if (
                    !neighbor ||
                    neighbor.status !== 'queued' ||
                    compareRequests(prior, row) !== 0 ||
                    compareRequests({ ...neighbor, id: other.id }, other) !== 0
                )
                    throw Error('The order changed. Try again.');
                const [a, at] = slot(row),
                    [b, bt] = slot(other);
                tx.update(ref, { queueOrder: b, orderTie: bt });
                tx.update(otherRef, { queueOrder: a, orderTie: at });
            } else if (action === 'edit') {
                tx.update(ref, options.fields);
            } else if (action === 'skip' || action === 'reject') {
                tx.update(ref, { status: action === 'skip' ? 'skipped' : 'rejected' });
            } else throw Error('Unknown queue action.');
        });
    }
    return { configRef, requestsRef, requestRef, submitRequest, updateEvent, nextEvent, changeRequest };
}
