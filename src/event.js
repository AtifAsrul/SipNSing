import { useEffect, useState } from 'react';
import { doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { compareRequests } from './queue';
import { defaults, eventStore } from './eventStore';
export { defaults } from './eventStore';
export const {
    configRef, requestsRef, requestRef, lineupRef, receiptRef, submitRequest, syncLineup,
    updateEvent, nextEvent, changeRequest,
} = eventStore(db);
export const newRequestId = (event) => doc(requestsRef(event)).id;

function useFeed(key, subscribe) {
    const [feed, setFeed] = useState(null);
    useEffect(() => {
        if (!key) return;
        let mounted = true;
        const stop = subscribe(
            (data, cached) => {
                if (mounted) setFeed({ key, data, state: cached ? 'cached' : 'ready' });
            },
            () => {
                if (mounted) setFeed({ key, data: null, state: 'error' });
            },
        );
        return () => {
            mounted = false;
            stop();
        };
        // The key includes every value that changes this subscription.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    return feed && feed.key === key ? feed : { state: 'loading', data: null };
}
export function useEvent() {
    return useFeed('config', (next, fail) =>
        onSnapshot(
            configRef,
            { includeMetadataChanges: true },
            (snap) => next({ ...defaults, ...snap.data() }, snap.metadata.fromCache),
            fail,
        ),
    );
}
function useRows(key, buildQuery, compare) {
    return useFeed(key, (next, fail) =>
        onSnapshot(
            buildQuery(),
            { includeMetadataChanges: true },
            (snap) => {
                const rows = snap.docs.map((item) => ({ ...item.data(), id: item.id }));
                next(compare ? rows.sort(compare) : rows, snap.metadata.fromCache);
            },
            fail,
        ),
    );
}
export function useRequests(event, statuses) {
    return useRows(
        event && [event, ...statuses].join('/'),
        () => query(requestsRef(event), where('status', 'in', statuses)),
        compareRequests,
    );
}
export function useRecent(event) {
    return useRows(event, () => query(requestsRef(event), orderBy('completedAt', 'desc'), limit(3)));
}
export function useLineup(event) {
    return useRows(
        event,
        () => query(lineupRef(event), where('status', 'in', ['queued', 'playing'])),
        compareRequests,
    );
}
export function useReceipt(event, id) {
    return useFeed(event && id && event + '/' + id, (next, fail) =>
        onSnapshot(
            receiptRef(event, id),
            { includeMetadataChanges: true },
            (snap) => next(snap.exists() ? snap.data() : null, snap.metadata.fromCache),
            fail,
        ),
    );
}
