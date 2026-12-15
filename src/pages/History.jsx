import { useEffect, useState } from 'react';
import { collection, getDocs, query, orderBy, limit, startAfter } from 'firebase/firestore';
import { db } from '../firebase';
import { requestsRef } from '../event';
import { cleanHandles } from '../queue';

export default function History({ event }) {
    const [archives, setArchives] = useState([]);
    const [error, setError] = useState('');
    const [selected, setSelected] = useState(event);
    useEffect(() => {
        let live = true;
        getDocs(query(collection(db, 'events'), orderBy('endedAt', 'desc')))
            .then((snap) => {
                if (live) setArchives(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
            })
            .catch(() => {
                if (live) setError('Event archive unavailable.');
            });
        return () => {
            live = false;
        };
    }, []);
    return (
        <section className="desk-panel">
            <h2>Event log</h2>
            <label>
                Event
                <select value={selected} onChange={(e) => setSelected(e.target.value)}>
                    <option value={event}>Current event</option>
                    {archives.map((a) => (
                        <option key={a.id} value={a.id}>
                            {a.title} · {a.endedAt?.toDate().toLocaleDateString()}
                        </option>
                    ))}
                </select>
            </label>
            {error && <p role="alert">{error}</p>}
            <Log key={selected} event={selected} />
        </section>
    );
}
function Log({ event }) {
    const [page, setPage] = useState({ rows: [], more: true, cursor: null });
    const [turn, setTurn] = useState({ after: null });
    const [state, setState] = useState('loading');
    useEffect(() => {
        let live = true;
        const parts = [orderBy('createdAt', 'desc')];
        if (turn.after) parts.push(startAfter(turn.after));
        getDocs(query(requestsRef(event), ...parts, limit(51)))
            .then((snap) => {
                if (!live) return;
                const docs = snap.docs.slice(0, 50);
                setPage((old) => ({
                    rows: [...old.rows, ...docs.map((d) => ({ ...d.data(), id: d.id }))],
                    cursor: docs.at(-1),
                    more: snap.size > 50,
                }));
                setState('ready');
            })
            .catch(() => {
                if (live) setState('error');
            });
        return () => {
            live = false;
        };
    }, [event, turn]);
    return (
        <>
            {page.rows.map((r) => (
                <div className="desk-row" key={r.id}>
                    <strong>
                        {r.song} · {r.artist}
                    </strong>
                    <p>
                        {r.singerName} {cleanHandles(r.igHandle || '')} · {r.status}
                    </p>
                </div>
            ))}
            {state === 'ready' && !page.rows.length && <p>No requests recorded.</p>}
            {state === 'loading' && <p role="status">Loading requests…</p>}
            {state === 'error' && <p role="alert">Could not load this page.</p>}
            {page.more && state !== 'loading' && (
                <button
                    onClick={() => {
                        setState('loading');
                        setTurn({ after: page.cursor });
                    }}
                >
                    {state === 'error' ? 'Retry' : 'Load more'}
                </button>
            )}
        </>
    );
}
