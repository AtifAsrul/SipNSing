import { collection, getDocs, query, orderBy, limit, startAfter } from 'firebase/firestore';
import { db } from './firebase';
import { requestsRef } from './event';

const unpack = (doc) => ({ ...doc.data(), id: doc.id });
const pageSize = 50;

export async function listArchives() {
    const snap = await getDocs(query(collection(db, 'events'), orderBy('endedAt', 'desc')));
    return snap.docs.map(unpack);
}

export async function getHistoryPage(event, after) {
    const parts = [orderBy('createdAt', 'desc')];
    if (after) parts.push(startAfter(after));
    const snap = await getDocs(query(requestsRef(event), ...parts, limit(pageSize + 1)));
    const docs = snap.docs.slice(0, pageSize);
    return { rows: docs.map(unpack), cursor: docs.at(-1), more: snap.size > pageSize };
}
