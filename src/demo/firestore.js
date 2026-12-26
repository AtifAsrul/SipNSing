// Preview-only adapter for the small set of operations used by eventStore,
// event and staffHistory. Rehearsals use the same queue transitions as live.
const key = 'sip.rehearsal.v1';
const listeners = new Set();
const id = () => Array.from(crypto.getRandomValues(new Uint32Array(3)), (n) => n.toString(36)).join('');

function sampleEvent() {
    const eventId = id();
    const now = Date.now();
    const records = {
        'settings/config': { eventId, currentAct: 'duet', orderCounter: now },
        ['events/' + eventId]: { title: 'Sip n Sing', startedAt: now - 3600000 },
    };
    let time = now - 1200000;
    function add(key, status, singerName, igHandle, song, artist, options = {}) {
        time += 120000;
        const publicData = { status, song, artist, singerName, createdAt: time, queueOrder: time };
        const prefix = 'events/' + eventId;
        records[prefix + '/lineup/' + key] = publicData;
        records[prefix + '/requests/' + key] = {
            ...publicData, igHandle, performanceStyle: 'backing', backingTrack: 'karaoke', ...options,
        };
    }
    add('done', 'completed', 'Ravi', '@ravi.demo', 'Sanctuary', 'Joji', { completedAt: now - 180000 });
    add('duet', 'playing', 'Nadia & Aisha', '@nadia.demo @aisha.demo', 'Birds of a Feather', 'Billie Eilish', {
        backingTrack: 'original', youtubeUrl: 'https://www.youtube.com/watch?v=V9PVRfjEBTI',
        technicalNeeds: 'Two vocal mics',
    });
    add('guitar', 'queued', 'Daniel Tan', '@daniel.demo', 'Best Part', 'Daniel Caesar', {
        performanceStyle: 'acoustic', backingTrack: 'none', technicalNeeds: 'Acoustic guitar into DI',
    });
    add('yellow', 'queued', 'Mei Lin', '@meilin.demo', 'Yellow', 'Coldplay', {
        backingTrack: 'original', youtubeUrl: 'https://www.youtube.com/watch?v=yKNxeF4KMsY',
    });
    add('jazz', 'queued', 'Farah', '@farah.demo', 'From the Start', 'Laufey');
    add('band', 'pending', 'The Regulars', '@regulars.demo', 'Still Into You', 'Paramore', {
        performanceStyle: 'band', backingTrack: 'none', technicalNeeds: 'Drums, bass and two electric guitars',
    });
    add('solo', 'pending', 'Iman', '', 'Satu Bulan', 'Bernadya');
    return records;
}

// Persist timestamps as milliseconds. Expose the same date and queue-order
// accessors as Firestore when records are read back.
export const serverTimestamp = () => Date.now();
function read() {
    let data = window.localStorage.getItem(key);
    if (!data) {
        data = JSON.stringify(sampleEvent());
        window.localStorage.setItem(key, data);
    }
    return JSON.parse(data, (field, value) => {
        if (!field.endsWith('At') || typeof value !== 'number') return value;
        return {
            seconds: Math.floor(value / 1000),
            nanoseconds: (value % 1000) * 1e6,
            toDate: () => new Date(value),
            toMillis: () => value,
            toJSON: () => value,
        };
    });
}

const notify = () => listeners.forEach((refresh) => refresh());
function storageChanged(event) {
    if (event.key === key) notify();
}

let pending = Promise.resolve();
function write(change) {
    async function commit() {
        const records = read();
        await change(records);
        window.localStorage.setItem(key, JSON.stringify(records));
        notify();
    }
    // Serialize changes across tabs where Web Locks is available.
    if (window.navigator?.locks) return window.navigator.locks.request(key, commit);
    pending = pending.then(commit, commit);
    return pending;
}

export function resetDemo() {
    return write((records) => {
        for (const path of Object.keys(records)) delete records[path];
        Object.assign(records, sampleEvent());
    });
}

export const collection = (parent, ...path) => ({ path: [parent.path, ...path].filter(Boolean).join('/') });
export const doc = (parent, ...path) => {
    if (!path.length) path.push(id());
    return { ...collection(parent, ...path), id: path.at(-1) };
};
export const query = (ref, ...steps) => ({ ...ref, steps });
export const where = (field, op, values) => {
    if (op !== 'in') throw Error('Unsupported rehearsal filter');
    return (docs) => docs.filter((item) => values.includes(item.data()[field]));
};
export const orderBy = (field, direction) => (docs) => docs
    .filter((item) => item.data()[field])
    .sort((a, b) => (direction === 'desc' ? -1 : 1) * (a.data()[field].toMillis() - b.data()[field].toMillis()));
export const startAfter = (cursor) => (docs) => docs.slice(docs.findIndex((item) => item.id === cursor.id) + 1);
export const limit = (count) => (docs) => docs.slice(0, count);

function snapshot(records, ref) {
    const metadata = { fromCache: false };
    if (ref.id) return {
        id: ref.id, metadata,
        exists: () => Object.hasOwn(records, ref.path),
        data: () => records[ref.path],
    };
    const prefix = ref.path + '/';
    let docs = [];
    for (const path of Object.keys(records)) {
        if (!path.startsWith(prefix)) continue;
        const id = path.slice(prefix.length);
        if (!id.includes('/')) docs.push(snapshot(records, { path, id }));
    }
    for (const step of ref.steps || []) docs = step(docs);
    return { docs, size: docs.length, metadata };
}
export const getDocs = async (ref) => snapshot(read(), ref);
export const getDocsFromServer = getDocs;

export function onSnapshot(ref, options, next, fail) {
    function refresh() {
        try {
            next(snapshot(read(), ref));
        } catch (error) {
            fail(error);
        }
    }
    if (!listeners.size) window.addEventListener('storage', storageChanged);
    listeners.add(refresh);
    refresh();
    return () => {
        listeners.delete(refresh);
        if (!listeners.size) window.removeEventListener('storage', storageChanged);
    };
}

export function runTransaction(db, run) {
    return write((records) => run({
        get: async (ref) => snapshot(records, ref),
        set(ref, data, options) {
            records[ref.path] = options?.merge ? { ...records[ref.path], ...data } : data;
        },
        update(ref, data) {
            if (!Object.hasOwn(records, ref.path)) throw Error('Request unavailable.');
            records[ref.path] = { ...records[ref.path], ...data };
        },
    }));
}

export function writeBatch() {
    const updates = {};
    return {
        set(ref, data) { updates[ref.path] = data; },
        commit: () => write((records) => Object.assign(records, updates)),
    };
}
