import { useState } from 'react';
import { useEvent, useRecent, useRequests } from '../event';
import History, { Performer, PerformerSearch } from './History';

export default function MarketingView() {
    const config = useEvent();
    const [history, setHistory] = useState(false);
    const event = config.data?.eventId;
    return (
        <>
            <header className="desk-title emcee-title">
                <div>
                    <small role="status">
                        {config.data?.title}
                        {!history && config.state === 'ready' && config.data.signupsOpen === false &&
                            (config.data.signupsPaused ? ' · Signups paused' : ' · Signups closed')}
                    </small>
                    <h1>Emcee &amp; social</h1>
                </div>
                <nav className="toolbar" aria-label="Performers">
                    <button aria-pressed={!history} onClick={() => setHistory(false)}>
                        Live feed
                    </button>
                    <button aria-pressed={history} onClick={() => setHistory(true)}>
                        Event log
                    </button>
                </nav>
            </header>
            {config.state === 'error' && <p role="alert">Event unavailable.</p>}
            {config.state === 'loading' && <p role="status">Loading event…</p>}
            {event && (history ? (
                <History key={event} event={event} />
            ) : (
                <LiveFeed key={event} event={event} cached={config.state === 'cached'} />
            ))}
        </>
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
            {feed.state === 'ready' && !live.length && <p>No one is on stage or waiting.</p>}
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
        <>
            {(current || next) && (
                <section className="emcee-leads" aria-label="On stage and next up">
                    {current && <Performer key={current.id} row={current} tone="stage" />}
                    {next && <Performer key={next.id} row={next} tone="next" label="Up next" />}
                </section>
            )}
            {finished.length > 0 && (
                <section className="desk-panel">
                    <h2>Just played</h2>
                    {finished.map((row) => <Performer key={row.id} row={row} showTime />)}
                </section>
            )}
            {waiting.length > 0 && (
                <section className="desk-panel">
                    <h2>Later in the lineup</h2>
                    {waiting.map((row) => (
                        <Performer key={row.id} row={row} label={'#' + positions.get(row.id) + ' in line'} />
                    ))}
                </section>
            )}
            {pending.length > 0 && (
                <section className="desk-panel">
                    <h2>Pending requests</h2>
                    {pending.map((row) => <Performer key={row.id} row={row} />)}
                </section>
            )}
        </>
    );
}
