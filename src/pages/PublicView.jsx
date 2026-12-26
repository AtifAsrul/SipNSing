import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Clock3, LockKeyhole, MicVocal, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { defaults, newRequestId, submitRequest, useEvent, useLineup, useReceipt } from '../event';
import { palette, themeVars, waitLabel } from '../theme';
import { Mast, Stage } from './Stage';
import RequestForm from './RequestForm';
import Hint from './Hint';

function readId(key, session = false) {
    try {
        const value = (session ? sessionStorage : localStorage).getItem(key);
        return value && /^[a-zA-Z0-9_-]+$/.test(value) ? value : null;
    } catch { return null; }
}

function SongDialog({ config, blocked, onSent, onDismiss }) {
    const modal = useRef(null);
    const [saving, setSaving] = useState(false);
    const draftKey = 'sip.draft.' + config.eventId;
    const [id] = useState(() => readId(draftKey, true) || newRequestId(config.eventId));
    useLayoutEffect(() => {
        const dialog = modal.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);

    async function save(fields) {
        setSaving(true);
        try {
            try { sessionStorage.setItem(draftKey, id); } catch { /* Retry with the in-memory ID. */ }
            await submitRequest(config.eventId, id, fields);
            try { sessionStorage.removeItem(draftKey); } catch { /* Storage is optional. */ }
            onSent(id);
        } finally {
            setSaving(false);
        }
    }
    return (
        <dialog ref={modal} className="song-dialog" aria-labelledby="request-heading" onCancel={(e) => {
            e.preventDefault();
            if (!saving) onDismiss();
        }}>
            <header>
                <h2 id="request-heading">Request a song</h2>
                <button type="button" className="icon-control" aria-label="Close form" disabled={saving} onClick={onDismiss}>
                    <X size={20} />
                </button>
            </header>
            {blocked && <p className="form-message" role="status">{blocked}</p>}
            <RequestForm mode={config.stageMode} save={save} disabled={!!blocked}
                submitLabel="Send request" cancel={onDismiss} />
        </dialog>
    );
}

function Receipt({ event, id, position }) {
    const { data, state } = useReceipt(event, id);
    if (!data) return state === 'error' && <p role="status">Couldn’t load your latest request.</p>;
    const label = {
        pending: 'Waiting for approval',
        queued: position ? 'Number ' + position + ' in line' : 'Approved',
        playing: 'You’re on stage',
        completed: 'Performance complete',
        skipped: 'On hold · check with registration',
        rejected: 'Declined · check with registration',
    }[data.status];
    return <div className="my-request" role="status">
        <p>Your request <strong>{data.song}</strong></p>
        <strong>{label}{state === 'cached' && ' · Reconnecting…'}</strong>
    </div>;
}

function Queue({ rows, playing, receiptId, state, minutes }) {
    return (
        <section className="lineup" aria-labelledby="lineup-title">
            <header>
                <h2 id="lineup-title">Up next</h2>
                {!state && <span className="queue-count">{rows.length} {rows.length === 1 ? 'song' : 'songs'}</span>}
                {minutes > 0 && rows.length > 0 &&
                    <div className="queue-duration">
                        <Clock3 size={15} /> {rows.length * minutes} min in queue
                        <Hint label="How are waits estimated?">
                            Allow about {minutes} minutes per song. Each wait includes the act on stage. The order can change.
                        </Hint>
                    </div>}
            </header>
            {state && <p role="status" className="empty-list">{state}</p>}
            <ol>
                {rows.map((row, index) => (
                    <li key={row.id} data-own={row.id === receiptId}>
                        <span className="place" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                        <div className="track">
                            <strong>{row.song}</strong>
                            <span>{row.artist}</span>
                        </div>
                        <div className="queue-singer">
                            <MicVocal size={16} aria-hidden="true" />
                            <span><span className="sr-only">Performed by </span>{row.singerName}{row.id === receiptId && ' (you)'}</span>
                        </div>
                        <span className="wait">{waitLabel(index, playing, minutes)}</span>
                    </li>
                ))}
            </ol>
            {!state && !rows.length && <p className="empty-list">No one’s waiting yet.</p>}
        </section>
    );
}

function Lineup({ config, ready }) {
    const { eventId, minutesPerSong = 5, signupsPaused, signupsOpen } = config;
    const feed = useLineup(eventId);
    const key = 'sip.receipt.' + eventId;
    const [receiptId, setReceipt] = useState(() => readId(key));
    const [requesting, setRequesting] = useState(false);
    const rows = feed.data || [];
    const playing = rows.find((r) => r.status === 'playing');
    const queue = rows.filter((r) => r.status === 'queued');
    const position = queue.findIndex((r) => r.id === receiptId) + 1;
    const state = { error: 'Lineup unavailable', loading: 'Loading lineup…', cached: 'Reconnecting…' }[feed.state];
    const blocked = !ready ? 'Waiting for a connection.' : signupsPaused ? 'Signups are paused. You can send requests again when registration resumes.'
        : !signupsOpen ? 'Signups have closed. The current lineup will keep playing.' : '';

    return (
        <div className="show" style={themeVars(config)} data-open={!blocked}>
            <Mast config={config} ready={ready} request={() => setRequesting(true)} />
            <main>
                <Stage playing={playing} next={queue[0]} state={state} artwork={config.artwork} />
                <div className="show-width">
                    {config.notice && <p className="event-notice">{config.notice}</p>}
                    {blocked && <p role="status" className="event-notice">{blocked}</p>}
                    {receiptId && <Receipt event={eventId} id={receiptId} position={position} />}
                    <Queue rows={queue} playing={playing} receiptId={receiptId} state={state} minutes={minutesPerSong} />
                </div>
            </main>
            <footer className="show-width">
                <div>
                    {(config.showLogo ?? config.society === defaults.society) && <img src="/logo.png" alt="Music Society" />}
                    <a href="https://instagram.com/tip_.ziz">Made by tip_.ziz</a>
                </div>
                <nav aria-label="Staff access">
                    <LockKeyhole size={14} aria-hidden="true" />
                    <Link to="/admin">Registration</Link>
                    <Link to="/tech">Tech</Link>
                    <Link to="/marketing">Emcee &amp; social</Link>
                </nav>
            </footer>
            {requesting && <SongDialog config={config} blocked={blocked}
                onDismiss={() => setRequesting(false)} onSent={(id) => {
                    try { localStorage.setItem(key, id); } catch { /* Receipt remains available until reload. */ }
                    setReceipt(id);
                    setRequesting(false);
                }} />}
        </div>
    );
}

export default function PublicView() {
    const settings = useEvent();
    const title = settings.data?.title;
    const paper = palette(settings.data || defaults).paper;
    useEffect(() => {
        document.title = title || defaults.title;
        const meta = document.querySelector('meta[name="theme-color"]');
        const previous = meta?.content;
        if (meta) meta.content = paper;
        return () => {
            document.title = defaults.title;
            if (meta) meta.content = previous;
        };
    }, [title, paper]);
    if (!settings.data) return <main className="loading-view" role="status">
        {settings.state === 'error' ? 'Event unavailable. Check your connection and refresh.' : 'Opening the lineup…'}
    </main>;
    return <Lineup key={settings.data.eventId} config={settings.data} ready={settings.state === 'ready'} />;
}
