import { useState } from 'react';
import { changeRequest, nextEvent, updateEvent, useEvent, useRequests } from '../event';
import { getQueueOrder, getYoutubeSearchUrl, isAcousticRequest, youtubeLink } from '../queue';
import History from './History';

function Editor({ row, approve, save, cancel }) {
    const [error, setError] = useState('');
    function submit(e) {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const field = (name) => String(form.get(name) || '').trim();
        const raw = field('url');
        const url = youtubeLink(raw);
        if (raw && raw.toLowerCase() !== 'none' && !url) {
            setError('Enter a secure YouTube link or leave it blank for no backing track.');
            return;
        }
        if (!approve && (!field('song') || !field('artist'))) {
            setError('Enter a song and artist.');
            return;
        }
        save(
            approve ? { url } : { fields: { song: field('song'), artist: field('artist'), youtubeUrl: url } },
        );
    }
    return (
        <form className="form-stack" onSubmit={submit}>
            {!approve && (
                <div className="pair">
                    <label>
                        Song
                        <input name="song" required maxLength={160} defaultValue={row.song} />
                    </label>
                    <label>
                        Artist
                        <input name="artist" required maxLength={120} defaultValue={row.artist} />
                    </label>
                </div>
            )}
            <label>
                Backing track URL (optional)
                <input
                    name="url"
                    defaultValue={youtubeLink(row.youtubeUrl)}
                    placeholder="Leave blank for no track"
                />
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="actions">
                <button className="primary">{approve ? 'Approve at end of lineup' : 'Save edits'}</button>
                <button type="button" onClick={cancel}>
                    Cancel
                </button>
            </div>
        </form>
    );
}
function Desk({ config, ready }) {
    const event = config.eventId;
    const [tab, setTab] = useState('Live');
    const [editor, setEditor] = useState(null);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const feed = useRequests(tab === 'Live' && event, ['queued', 'pending', 'playing', 'skipped']);
    const rows = feed.data || [];
    const queue = rows.filter((r) => r.status === 'queued');
    const current = rows.find((r) => r.status === 'playing');
    async function run(work, success) {
        if (busy) return;
        setBusy(true);
        setMessage('');
        try {
            await work();
            setMessage(success);
            setEditor(null);
        } catch (err) {
            setMessage(
                err.code ? 'Could not save. Check your access and connection, then retry.' : err.message,
            );
        } finally {
            setBusy(false);
        }
    }
    function act(row, action, options, success) {
        run(
            () =>
                changeRequest(event, row, action, {
                    playing: current?.id || null,
                    tail: queue.length ? getQueueOrder(queue.at(-1)) : 0,
                    ...options,
                }),
            success,
        );
    }
    function rowCard(row, index) {
        const url = youtubeLink(row.youtubeUrl);
        const editing = editor?.id === row.id;
        return (
            <article className="desk-row" key={row.id}>
                <h3>
                    {row.status === 'queued' && index + 1 + '. '}
                    {row.song}
                </h3>
                <p>
                    {row.singerName} · {row.artist}
                </p>
                <small>
                    {isAcousticRequest(row) ? 'Acoustic' : 'Backing track'} · {row.backingTrack || 'karaoke'}
                    {row.technicalNeeds && ' · ' + row.technicalNeeds}
                </small>
                {editing ? (
                    <Editor
                        key={editor.mode}
                        row={row}
                        approve={editor.mode === 'approve'}
                        cancel={() => setEditor(null)}
                        save={(options) => act(row, editor.mode, options, 'Saved ' + row.song + '.')}
                    />
                ) : (
                    <div className="actions">
                        {row.status === 'pending' && (
                            <>
                                <button
                                    className="primary"
                                    onClick={() => setEditor({ id: row.id, mode: 'approve' })}
                                >
                                    Review &amp; approve
                                </button>
                                <a href={getYoutubeSearchUrl(row)} target="_blank" rel="noreferrer">
                                    Find track
                                </a>
                            </>
                        )}
                        {row.status === 'queued' && (
                            <>
                                <button
                                    className="primary"
                                    onClick={() => act(row, 'start', {}, 'On stage · ' + row.song)}
                                >
                                    Start act
                                </button>
                                <button
                                    disabled={!index}
                                    aria-label={'Move ' + row.song + ' up'}
                                    onClick={() => act(row, 'move', { other: queue[index - 1] }, 'Moved up.')}
                                >
                                    ↑ Up
                                </button>
                                <button
                                    disabled={index === queue.length - 1}
                                    aria-label={'Move ' + row.song + ' down'}
                                    onClick={() =>
                                        act(row, 'move', { other: queue[index + 1] }, 'Moved down.')
                                    }
                                >
                                    ↓ Down
                                </button>
                                <button onClick={() => act(row, 'skip', {}, 'Act placed on hold.')}>
                                    Hold
                                </button>
                            </>
                        )}
                        {row.status === 'skipped' && (
                            <button
                                onClick={() => act(row, 'restore', {}, 'Returned to the end of the lineup.')}
                            >
                                Return to lineup
                            </button>
                        )}
                        <button onClick={() => setEditor({ id: row.id, mode: 'edit' })}>Edit</button>
                        {url && (
                            <a href={url} target="_blank" rel="noreferrer">
                                Open track ↗
                            </a>
                        )}
                        {row.status !== 'playing' && (
                            <button
                                className="danger"
                                onClick={() => {
                                    if (confirm('Decline “' + row.song + '”?'))
                                        act(row, 'reject', {}, 'Request declined.');
                                }}
                            >
                                Decline
                            </button>
                        )}
                    </div>
                )}
            </article>
        );
    }
    function createEvent(e) {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const title = String(data.get('title')).trim(),
            society = String(data.get('society')).trim();
        if (!title || !society) {
            setMessage('Enter an event name and society.');
            return;
        }
        if (confirm('Archive this lineup and open signups for “' + title + '”?'))
            run(() => nextEvent(event, title, society), 'New event opened.');
    }
    return (
        <>
            <header className="desk-title">
                <small>{config.society}</small>
                <h1>Host desk</h1>
                <p>{config.title}</p>
            </header>
            <fieldset disabled={busy || !ready}>
                <section className="desk-panel switch-box">
                    <div>
                        <h2>{config.signupsOpen ? 'Signups open' : 'Signups closed'}</h2>
                        <p>Existing requests stay in the lineup.</p>
                    </div>
                    <button
                        className="primary"
                        onClick={() => {
                            if (
                                config.signupsOpen &&
                                !confirm('Close signups now? The current lineup will keep running.')
                            )
                                return;
                            run(
                                () => updateEvent(event, { signupsOpen: !config.signupsOpen }),
                                config.signupsOpen ? 'Signups closed.' : 'Signups reopened.',
                            );
                        }}
                    >
                        {config.signupsOpen ? 'Close signups' : 'Reopen signups'}
                    </button>
                </section>
            </fieldset>
            <div role="status" aria-live="polite">
                {busy ? 'Saving…' : message}
            </div>
            <nav className="toolbar">
                {['Live', 'History', 'Event setup'].map((t) => (
                    <button
                        key={t}
                        aria-pressed={t === tab}
                        onClick={() => {
                            setEditor(null);
                            setTab(t);
                        }}
                    >
                        {t}
                    </button>
                ))}
            </nav>
            {tab === 'History' && <History event={event} />}
            {tab === 'Event setup' && (
                <fieldset disabled={!ready || busy}>
                    <section className="desk-panel">
                        <h2>Appearance</h2>
                        <label>
                            Event theme
                            <select
                                value={config.theme}
                                onChange={(e) =>
                                    run(() => updateEvent(event, { theme: e.target.value }), 'Theme updated.')
                                }
                            >
                                <option value="default">House lights</option>
                                <option value="orange">Spooky</option>
                                <option value="christmas">Holiday</option>
                            </select>
                        </label>
                    </section>
                    <section className="desk-panel">
                        <h2>Start a new event</h2>
                        <p>The current lineup and its requests will move into the event log.</p>
                        <form className="form-stack" onSubmit={createEvent}>
                            <label>
                                Event name
                                <input name="title" required maxLength={80} defaultValue={config.title} />
                            </label>
                            <label>
                                Society
                                <input name="society" required maxLength={80} defaultValue={config.society} />
                            </label>
                            <button>Archive and start new event</button>
                        </form>
                    </section>
                </fieldset>
            )}
            {tab === 'Live' && (
                <>
                    {feed.state !== 'ready' && (
                        <p role="status">
                            {feed.state === 'error'
                                ? 'Cannot load the lineup.'
                                : feed.state === 'cached'
                                  ? 'Reconnecting to the stage…'
                                  : 'Loading lineup…'}
                        </p>
                    )}
                    <fieldset disabled={busy || !ready || feed.state !== 'ready'}>
                        <section className="hero">
                            <small>ON STAGE</small>
                            <h2>{current?.song || 'Between acts'}</h2>
                            {current && (
                                <>
                                    <p>
                                        {current.singerName} · {current.artist}
                                    </p>
                                    <div className="actions">
                                        {youtubeLink(current.youtubeUrl) && (
                                            <a
                                                href={youtubeLink(current.youtubeUrl)}
                                                target="_blank"
                                                rel="noreferrer"
                                            >
                                                Open backing track ↗
                                            </a>
                                        )}
                                        <button
                                            onClick={() =>
                                                act(current, 'finish', {}, 'Performance completed.')
                                            }
                                        >
                                            Finish act
                                        </button>
                                    </div>
                                </>
                            )}
                        </section>
                        {[
                            ['Pending requests', rows.filter((r) => r.status === 'pending')],
                            ['Up next', queue],
                            ['On hold', rows.filter((r) => r.status === 'skipped')],
                        ].map(([title, group]) => (
                            <section className="desk-panel" key={title}>
                                <h2>
                                    {title} · {group.length}
                                </h2>
                                {group.map(rowCard)}
                                {!group.length && feed.state === 'ready' && <p>No acts here.</p>}
                            </section>
                        ))}
                    </fieldset>
                </>
            )}
        </>
    );
}
export default function AdminDashboard() {
    const settings = useEvent();
    if (!settings.data)
        return (
            <p role="status">
                {settings.state === 'error'
                    ? 'Event unavailable. Check your connection.'
                    : 'Loading host desk…'}
            </p>
        );
    return <Desk key={settings.data.eventId} config={settings.data} ready={settings.state === 'ready'} />;
}
