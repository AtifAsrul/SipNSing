import { useState } from 'react';
import { useEvent, useRequests } from '../event';
import { cleanHandles } from '../queue';
import History from './History';

export default function MarketingView() {
    const config = useEvent();
    const [history, setHistory] = useState(false);
    const [message, setMessage] = useState('');
    const event = config.data?.eventId;
    const feed = useRequests(!history && event, ['playing', 'queued', 'pending']);
    const rank = { playing: 0, queued: 1, pending: 2 };
    async function copy(handles) {
        try {
            await navigator.clipboard.writeText(handles);
            setMessage('Copied ' + handles);
        } catch {
            setMessage('Select and copy the handles shown beside the performer.');
        }
    }
    return (
        <>
            <h1>Marketing desk</h1>
            <p>{config.data?.title}</p>
            <nav className="toolbar">
                <button aria-pressed={!history} onClick={() => setHistory(false)}>
                    Live feed
                </button>
                <button aria-pressed={history} onClick={() => setHistory(true)}>
                    Event log
                </button>
            </nav>
            {message && <p role="status">{message}</p>}
            {config.state === 'error' && <p role="alert">Event unavailable.</p>}
            {history && event ? (
                <History key={event} event={event} />
            ) : (
                <section className="desk-panel">
                    <h2>Performers</h2>
                    {feed.state !== 'ready' && (
                        <p role="status">
                            {feed.state === 'error'
                                ? 'Feed unavailable'
                                : feed.state === 'cached'
                                  ? 'Reconnecting…'
                                  : 'Loading feed…'}
                        </p>
                    )}
                    {[...(feed.data || [])]
                        .sort((a, b) => rank[a.status] - rank[b.status])
                        .map((r) => {
                            const handles = cleanHandles(r.igHandle || '');
                            return (
                                <div className="desk-row" key={r.id}>
                                    <small>{r.status}</small>
                                    <h3>{r.singerName}</h3>
                                    <p>
                                        {r.song} · {r.artist}
                                    </p>
                                    {handles && (
                                        <div className="actions">
                                            <span>{handles}</span>
                                            <button onClick={() => copy(handles)}>Copy handles</button>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    {feed.state === 'ready' && !feed.data.length && <p>No performers yet.</p>}
                </section>
            )}
        </>
    );
}
