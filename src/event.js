import { useEffect, useState } from 'react';
import { onSnapshot, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { compareRequests } from './queue';
import { defaults, eventStore } from './eventStore';
export { defaults } from './eventStore';
export const { configRef, requestsRef, requestRef, submitRequest, updateEvent, nextEvent, changeRequest } =
    eventStore(db);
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
export function useRequests(event, statuses) {
    return useFeed(event && [event, ...statuses].join('/'), (next, fail) =>
        onSnapshot(
            query(requestsRef(event), where('status', 'in', statuses)),
            { includeMetadataChanges: true },
            (snap) =>
                next(
                    snap.docs.map((item) => ({ ...item.data(), id: item.id })).sort(compareRequests),
                    snap.metadata.fromCache,
                ),
            fail,
        ),
    );
}
export function useReceipt(event, id) {
    return useFeed(event && id && event + '/' + id, (next, fail) =>
        onSnapshot(
            requestRef(event, id),
            (snap) => next(snap.exists() ? snap.data() : null, snap.metadata.fromCache),
            fail,
        ),
    );
}
