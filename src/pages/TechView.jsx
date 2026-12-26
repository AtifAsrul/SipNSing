import { useState } from 'react';
import { ArrowUpRight, AudioLines, MicVocal, SlidersHorizontal, TriangleAlert } from 'lucide-react';
import { changeRequest, useEvent, useRequests } from '../event';
import { getYoutubeSearchUrl, performanceLabel, trackLabel, youtubeLink } from '../queue';
import './tech.css';

function Track({ row, disabled, run }) {
    const [editing, setEditing] = useState(null);
    const [error, setError] = useState('');
    if (row.backingTrack === 'none') return null;
    const link = youtubeLink(row.youtubeUrl);

    async function save(e) {
        e.preventDefault();
        const url = youtubeLink(new FormData(e.currentTarget).get('url'));
        if (!url) {
            setError('Paste a secure YouTube video link.');
            return;
        }
        setError('');
        if (await run(editing, 'edit', { fields: { youtubeUrl: url } })) setEditing(null);
    }

    return (
        <div className="foh-track">
            <div className="actions">
                {!link && (
                    <strong className="foh-missing">
                        <TriangleAlert size={16} aria-hidden /> Missing track
                    </strong>
                )}
                <a
                    href={link || getYoutubeSearchUrl(row)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={(link ? 'Open track for ' : 'Find on YouTube for ') + row.song}
                >
                    {link ? 'Open track' : 'Find on YouTube'} <ArrowUpRight size={16} aria-hidden />
                </a>
                {row.status === 'queued' && !editing && (
                    <button
                        disabled={disabled}
                        aria-label={(link ? 'Edit link for ' : 'Add link for ') + row.song}
                        onClick={() => {
                            setError('');
                            setEditing(row);
                        }}
                    >
                        {link ? 'Edit link' : 'Add link'}
                    </button>
                )}
            </div>
            {editing && (
                <form className="form-stack" onSubmit={save}>
                    <label>
                        YouTube link for {editing.song}
                        <input
                            name="url"
                            required
                            defaultValue={youtubeLink(editing.youtubeUrl)}
                            inputMode="url"
                            autoCapitalize="none"
                            maxLength={2048}
                            placeholder="https://youtu.be/…"
                        />
                    </label>
                    {error && <p role="alert">{error}</p>}
                    <div className="actions">
                        <button disabled={disabled} className="primary">Save link</button>
                        <button type="button" onClick={() => setEditing(null)}>Cancel</button>
                    </div>
                </form>
            )}
        </div>
    );
}

function Act({ row, disabled, run }) {
    return (
        <>
            <div className="foh-name">
                <h3>{row.song}</h3>
                <p>by {row.artist}</p>
                <strong><MicVocal size={18} aria-hidden /> {row.singerName}</strong>
            </div>
            <div className="foh-setup">
                <p>{performanceLabel(row)} · {trackLabel(row)}</p>
                {row.technicalNeeds && (
                    <strong><SlidersHorizontal size={16} aria-hidden /> {row.technicalNeeds}</strong>
                )}
            </div>
            <Track row={row} disabled={disabled} run={run} />
        </>
    );
}

function StageControl({ row, run }) {
    const [confirming, setConfirming] = useState(null);
    const live = row.status === 'playing';
    const label = live ? 'Finish act' : 'Mark on stage';
    if (!confirming)
        return <button className="foh-change" onClick={() => setConfirming(row)}>{label}</button>;
    return (
        <div className="foh-confirm">
            <p>{live ? 'Finish' : 'Start'} “{confirming.song}” for {confirming.singerName}?</p>
            <div className="actions">
                <button onClick={() => setConfirming(null)}>Cancel</button>
                <button
                    className="foh-change"
                    onClick={async () => {
                        await run(confirming, live ? 'finish' : 'start', { playing: null });
                        setConfirming(null);
                    }}
                >
                    Confirm
                </button>
            </div>
        </div>
    );
}

function Slot({ row, live, occupied, ready, busy, run }) {
    return (
        <section className={live ? 'foh-live' : undefined}>
            <h2>{live ? <><AudioLines size={18} aria-hidden /> On stage</> : 'Up next'}</h2>
            {!row ? (
                <p className="foh-empty">{live ? 'Between acts' : 'No one waiting'}</p>
            ) : (
                <>
                    <Act row={row} disabled={busy || !ready} run={run} />
                    {occupied ? (
                        <p className="foh-wait">Finish the current act to bring up the next performer.</p>
                    ) : ready && (
                        <fieldset disabled={busy}>
                            <StageControl row={row} run={run} />
                        </fieldset>
                    )}
                </>
            )}
        </section>
    );
}

function Console({ config, connected }) {
    const feed = useRequests(config.eventId, ['queued', 'playing']);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const rows = feed.data || [];
    const current = rows.find((row) => row.status === 'playing');
    const [next, ...later] = rows.filter((row) => row.status === 'queued');
    const ready = connected && feed.state === 'ready';
    const disabled = !ready || busy;

    async function run(row, action, options) {
        if (disabled) return false;
        setBusy(true);
        setError('');
        try {
            await changeRequest(config.eventId, row, action, options);
            return true;
        } catch (err) {
            setError(err.code ? 'Could not save. Check your connection and staff access.' : err.message);
            return false;
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="foh">
            <header className="desk-title">
                <small>{config.title}</small>
                <h1>Front of house</h1>
                <p>Start and stop audio in YouTube. Mark the act on stage here to update the lineup.</p>
            </header>
            {!ready && (
                <p role="status" className="notice">
                    {feed.state === 'error' ? 'Cannot load the lineup. Refresh to retry.'
                        : feed.state === 'loading' ? 'Loading lineup…'
                        : 'Reconnecting. Stage controls will return when the lineup is live.'}
                </p>
            )}
            {error && <p className="foh-status" role="alert">{error}</p>}
            {busy && <p className="foh-status" role="status">Saving…</p>}
            {feed.data && (
                <div className="foh-board">
                    <Slot key={'live-' + current?.id} live row={current} ready={ready} busy={busy} run={run} />
                    <Slot key={'next-' + next?.id} occupied={current} row={next} ready={ready} busy={busy} run={run} />
                </div>
            )}
            {later.length > 0 && (
                <section className="desk-panel foh-later">
                    <h2>Later in the lineup</h2>
                    {later.map((row, i) => (
                        <article key={row.id} className="desk-row">
                            <b>{String(i + 2).padStart(2, '0')}</b>
                            <Act row={row} disabled={disabled} run={run} />
                        </article>
                    ))}
                </section>
            )}
        </div>
    );
}

export default function TechView() {
    const settings = useEvent();
    if (!settings.data)
        return (
            <p role="status">
                {settings.state === 'error' ? 'Event unavailable. Refresh to retry.' : 'Loading front of house…'}
            </p>
        );
    return <Console key={settings.data.eventId} config={settings.data} connected={settings.state === 'ready'} />;
}
