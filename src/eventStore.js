import {
    collection,
    doc,
    getDocsFromServer,
    query,
    runTransaction,
    serverTimestamp,
    where,
    writeBatch,
} from 'firebase/firestore';
import { compareRequests, getQueueOrder, supportsStyle, youtubeLink } from './queue.js';
export const legacy = 'original';
export const defaults = {
    eventId: legacy,
    title: 'Sip n Sing',
    society: 'Music Society',
    signupsOpen: true,
    signupsPaused: false,
    stageMode: 'all',
    theme: 'default',
};

// This allowlist is mirrored by matchesLineup in firestore.rules. Never copy
// the full request, even for an approved act or a receipt fetched by ID.
function publicFields(row) {
    return {
        status: row.status,
        song: row.song,
        artist: row.artist,
        singerName: row.singerName,
        createdAt: row.createdAt ?? null,
        queueOrder: row.queueOrder ?? null,
        orderTie: row.orderTie ?? null,
    };
}

const editable = [
    'song', 'artist', 'singerName', 'igHandle', 'technicalNeeds', 'performanceStyle', 'backingTrack', 'youtubeUrl',
];

function validatedFields(fields, existing = {}) {
    const patch = Object.fromEntries(Object.entries(fields).filter(([key]) => editable.includes(key)));
    const { performanceStyle, backingTrack } = { ...existing, ...patch };
    if (performanceStyle === 'backing' && backingTrack === 'none')
        throw Error('Choose a karaoke or original backing track.');
    if (patch.backingTrack === 'none' && patch.youtubeUrl === undefined) patch.youtubeUrl = '';
    if (patch.youtubeUrl !== undefined) {
        const url = youtubeLink(patch.youtubeUrl);
        if ((patch.youtubeUrl && !url) || url.length > 2048 || (url && backingTrack === 'none'))
            throw Error('Check the backing track selection and YouTube link.');
        patch.youtubeUrl = url;
    }
    return patch;
}

export function eventStore(db) {
    const configRef = doc(db, 'settings', 'config');
    const eventRef = (id) => doc(db, 'events', id);
    const requestsRef = (id) =>
        id === legacy ? collection(db, 'requests') : collection(db, 'events', id, 'requests');
    const requestRef = (event, id) => doc(requestsRef(event), id);
    const lineupRef = (event) => collection(db, 'events', event, 'lineup');
    const receiptRef = (event, id) => doc(lineupRef(event), id);
    async function active(tx, event) {
        const config = { ...defaults, ...(await tx.get(configRef)).data() };
        if (config.eventId !== event) throw Error('The event has changed. Refresh the lineup.');
        return config;
    }
    function submitRequest(event, id, fields) {
        return runTransaction(db, async (tx) => {
            const receipt = receiptRef(event, id);
            if ((await tx.get(receipt)).exists()) return;
            const config = await active(tx, event);
            if (config.signupsPaused) throw Error('Signups are paused.');
            if (!config.signupsOpen) throw Error('Signups have closed.');
            if (!supportsStyle(config.stageMode, fields.performanceStyle))
                throw Error('The stage setup changed. Choose an available performance style.');
            const row = { ...validatedFields(fields), createdAt: serverTimestamp(), status: 'pending' };
            tx.set(requestRef(event, id), row);
            tx.set(receipt, publicFields(row));
        });
    }
    async function syncLineup(event) {
        const activeRows = await getDocsFromServer(
            query(requestsRef(event), where('status', 'in', ['playing', 'queued'])),
        );
        // Rules verify each row against its current request, so an intervening
        // host edit fails the batch instead of publishing stale data. Keep
        // batches below Firestore's security rule document access limit.
        const rows = activeRows.docs;
        const size = 10;
        for (let i = 0; i < rows.length; i += size) {
            const batch = writeBatch(db);
            for (const row of rows.slice(i, i + size))
                batch.set(receiptRef(event, row.id), publicFields(row.data()));
            await batch.commit();
        }
        return activeRows.size;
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
                eventRef(event),
                { title: current.title, society: current.society, endedAt: serverTimestamp() },
                { merge: true },
            );
            tx.set(ref, { title, society, startedAt: serverTimestamp(), currentAct: null, orderCounter: 0 });
            tx.set(configRef, {
                ...defaults,
                title,
                society,
                eventId: ref.id,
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
            if (['edit', 'approve', 'start'].includes(action) && editable.some((key) => latest[key] !== row[key]))
                throw Error('Another desk edited this request. Reopen it to review the changes.');
            if (action === 'start' && compareRequests({ ...latest, id: row.id }, row) !== 0)
                throw Error('The order changed. Check the updated lineup.');
            function update(id, previous, fields) {
                tx.update(requestRef(event, id), fields);
                tx.set(receiptRef(event, id), publicFields({ ...previous, ...fields }));
            }
            const complete = (id, previous) =>
                update(id, previous, { status: 'completed', completedAt: serverTimestamp() });
            // Keep stage coordination off settings/config. Each audience phone
            // subscribes there for event changes and already watches the lineup.
            // An older active event may still have its counters on config.
            const meta = eventRef(event);
            const state = ['approve', 'restore', 'start', 'finish'].includes(action)
                ? { ...config, ...(await tx.get(meta)).data() }
                : null;
            if (action === 'approve' || action === 'restore') {
                const order = Math.max(Date.now(), (state.orderCounter || 0) + 1, (options.tail || 0) + 1);
                tx.set(meta, { orderCounter: order }, { merge: true });
                const edits = { ...options.fields };
                if (options.url !== undefined) edits.youtubeUrl = options.url;
                update(row.id, latest, {
                    ...(action === 'approve' && validatedFields(edits, latest)),
                    status: 'queued',
                    queueOrder: order,
                });
            } else if (action === 'start') {
                const playing = state.currentAct === undefined ? options.playing : state.currentAct;
                if (playing !== options.playing)
                    throw Error('Another host changed the stage. Check who is on now.');
                if (playing) {
                    const previous = (await tx.get(requestRef(event, playing))).data();
                    if (previous?.status !== 'playing') throw Error('The stage changed. Check the lineup.');
                    complete(playing, previous);
                }
                update(row.id, latest, { status: 'playing' });
                tx.set(meta, { currentAct: row.id }, { merge: true });
            } else if (action === 'finish') {
                if (state.currentAct !== undefined && state.currentAct !== row.id)
                    throw Error('Another act is on stage.');
                complete(row.id, latest);
                tx.set(meta, { currentAct: null }, { merge: true });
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
                update(row.id, latest, { queueOrder: b, orderTie: bt });
                update(other.id, neighbor, { queueOrder: a, orderTie: at });
            } else if (action === 'edit') {
                update(row.id, latest, validatedFields(options.fields, latest));
            } else if (action === 'skip' || action === 'reject') {
                update(row.id, latest, { status: action === 'skip' ? 'skipped' : 'rejected' });
            } else throw Error('Unknown queue action.');
        });
    }
    return {
        configRef, requestsRef, requestRef, lineupRef, receiptRef, submitRequest, syncLineup,
        updateEvent, nextEvent, changeRequest,
    };
}
