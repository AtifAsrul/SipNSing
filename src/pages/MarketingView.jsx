import { useState } from 'react';
import { ArrowLeft, History as HistoryIcon } from 'lucide-react';
import { useEvent, useRecent, useRequests } from '../event';
import History, { Performer, PerformerSearch } from './History';

export default function MarketingView() {
    const config = useEvent();
    const [history, setHistory] = useState(false);
    const event = config.data?.eventId;
    return (
        <div className="emcee">
            <header className="desk-title emcee-title">
                <div>
                    <small role="status">
                        {config.data?.title}
                        {!history && config.state === 'ready' && config.data.signupsOpen === false &&
                            (config.data.signupsPaused ? ' · Signups paused' : ' · Signups closed')}
                    </small>
                    <h1>{history ? 'Event log' : 'Emcee & social'}</h1>
                </div>
                <button onClick={() => setHistory(!history)}>
                    {history ? <ArrowLeft size={16} /> : <HistoryIcon size={16} />}
                    {history ? 'Live feed' : 'Event log'}
                </button>
            </header>
            {config.state === 'error' && <p role="alert">Event unavailable.</p>}
            {config.state === 'loading' && <p role="status">Loading event…</p>}
            {event && (history ? (
                <History key={event} event={event} showTitle={false} />
            ) : (
                <LiveFeed key={event} event={event} cached={config.state === 'cached'} />
            ))}
        </div>
    );
}

function LiveFeed({ event, cached }) {
    const feed = useRequests(event, ['playing', 'queued', 'pending']);
    const recent = useRecent(event);
    const live = feed.data || [];
    const liveIds = new Set(live.map((row) => row.id));
    const rows = [...live, ...(recent.data || []).filter((row) => !liveIds.has(row.id))];
    // Preserve the actual positions even when searching for a performer farther down the queue.
    const queue = live.filter((row) => row.status === 'queued');
    const positions = new Map(queue.map((row, index) => [row.id, index + 1]));
    const reconnecting = cached || feed.state === 'cached' || recent.state === 'cached';
    return (
        <>
            {feed.state === 'error' && <p role="alert">Live feed unavailable. Reload to reconnect.</p>}
            {recent.state === 'error' && <p role="alert">Recent performances unavailable. Try the event log.</p>}
            {feed.state === 'loading' && <p role="status">Loading performers…</p>}
            {reconnecting && <p role="status">Reconnecting… These details may have changed.</p>}
            {feed.state === 'ready' && !live.length && <p role="status">No one is on stage or waiting.</p>}
            {rows.length > 0 && (
                <PerformerSearch rows={rows}>
                    {(matches) => <RunningOrder matches={matches} positions={positions} />}
                </PerformerSearch>
            )}
        </>
    );
}

function RunningOrder({ matches, positions }) {
    const current = matches.find((row) => row.status === 'playing');
    const next = matches.find((row) => positions.get(row.id) === 1);
    const finished = matches.filter((row) => row.status === 'completed');
    const waiting = matches.filter((row) => positions.get(row.id) > 1);
    const pending = matches.filter((row) => row.status === 'pending');
    return (
        <div className="emcee-lineup">
            {(current || finished.length > 0) && (
                <div className="emcee-column">
                    {current && <Performer key={current.id} row={current} tone="stage" />}
                    {finished.length > 0 && (
                        <section className="emcee-recent">
                            <h2>Just played</h2>
                            {finished.map((row) => <Performer key={row.id} row={row} showTime />)}
                        </section>
                    )}
                </div>
            )}
            {(next || waiting.length > 0 || pending.length > 0) && (
                <div className="emcee-column">
                    {next && <Performer key={next.id} row={next} tone="next" label="Up next" />}
                    {waiting.length > 0 && (
                        <section className="emcee-waiting">
                            <h2>In line</h2>
                            {waiting.map((row) => (
                                <Performer key={row.id} row={row} label={'#' + positions.get(row.id)} />
                            ))}
                        </section>
                    )}
                    {pending.length > 0 && (
                        <section className="emcee-pending">
                            <h2>Awaiting approval</h2>
                            {pending.map((row) => <Performer key={row.id} row={row} />)}
                        </section>
                    )}
                </div>
            )}
        </div>
    );
}
