import { useState } from 'react';
import { Mic2, AudioLines, ArrowUpRight, Music2 } from 'lucide-react';
import { defaults, submitRequest, useEvent, useReceipt, useRequests } from '../event';
import { cleanHandles } from '../queue';
import './show.css';

function RequestForm({ event, onSent }) {
    const [requestId] = useState(() => {
        try { return sessionStorage.getItem('sip.draft.' + event) || crypto.randomUUID(); }
        catch { return crypto.randomUUID(); }
    });
    const [acoustic, setAcoustic] = useState(false);
    const [track, setTrack] = useState('karaoke');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function submit(e) {
        e.preventDefault();
        if (busy) return;
        const data = new FormData(e.currentTarget);
        const value = (field) => String(data.get(field) || '').trim();
        const fields = {
            singerName: value('name'),
            song: value('song'),
            artist: value('artist'),
            igHandle: cleanHandles(value('ig')),
            performanceStyle: acoustic ? 'acoustic' : 'backing',
            backingTrack: track,
            technicalNeeds: acoustic ? value('notes') : null,
        };
        if (fields.igHandle.length > 160) {
            setError('Use fewer Instagram handles so the list fits in 160 characters.');
            return;
        }
        if (!fields.singerName || !fields.song || !fields.artist) {
            setError('Enter a performer, song and artist.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            const key = 'sip.draft.' + event;
            const id = requestId;
            try { sessionStorage.setItem(key, id); } catch { /* Reuse the in-memory ID. */ }
            await submitRequest(event, id, fields);
            try { localStorage.setItem('sip.receipt.' + event, id); } catch { /* The receipt is available for this visit. */ }
            try { sessionStorage.removeItem(key); } catch { /* Storage is optional. */ }
            onSent(id);
        } catch (err) {
            setError(
                err.message === 'Signups have closed.'
                    ? err.message
                    : 'Could not confirm your request. Check your connection and retry.',
            );
        } finally {
            setBusy(false);
        }
    }
    return (
        <form className="request-form" onSubmit={submit}>
            <h2>Request a song</h2>
            <label>
                Performer name(s)
                <input name="name" required maxLength={100} autoComplete="name" />
            </label>
            <div className="pair">
                <label>
                    Song title
                    <input name="song" required maxLength={160} />
                </label>
                <label>
                    Artist
                    <input name="artist" required maxLength={120} />
                </label>
            </div>
            <label>
                Performance style
                <select
                    value={acoustic ? 'acoustic' : 'backing'}
                    onChange={(e) => {
                        const live = e.target.value === 'acoustic';
                        setAcoustic(live);
                        setTrack(live ? 'none' : 'karaoke');
                    }}
                >
                    <option value="backing">Sing to a backing track</option>
                    <option value="acoustic">Acoustic / a cappella</option>
                </select>
            </label>
            <label>
                Backing track
                <select value={track} onChange={(e) => setTrack(e.target.value)}>
                    {acoustic && <option value="none">No track</option>}
                    <option value="karaoke">Karaoke · instrumental</option>
                    <option value="original">Original · with vocals</option>
                </select>
            </label>
            {acoustic && (
                <label>
                    Stage setup (optional)
                    <input name="notes" maxLength={500} placeholder="Two microphones and a guitar input" />
                    <small>Setup notes are visible with approved requests.</small>
                </label>
            )}
            <label>
                Instagram (optional)
                <input name="ig" maxLength={160} placeholder="@handle" />
                <small>Available with the public lineup and to the event team for tagging.</small>
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="cta" disabled={busy}>
                {busy ? 'Sending…' : 'Send song request'} <ArrowUpRight size={18} />
            </button>
        </form>
    );
}
function Lineup({ config, settingsState }) {
    const { eventId, signupsOpen, title, society, theme } = config;
    const feed = useRequests(eventId, ['queued', 'playing']);
    const [receiptId, setReceipt] = useState(() => {
        try {
            return localStorage.getItem('sip.receipt.' + eventId);
        } catch {
            return null;
        }
    });
    const receipt = useReceipt(eventId, receiptId);
    const [showForm, setShowForm] = useState(false);
    const ready = settingsState === 'ready';
    const rows = feed.data || [];
    const playing = rows.find((r) => r.status === 'playing');
    const queue = rows.filter((r) => r.status === 'queued');
    const position = queue.findIndex((r) => r.id === receiptId) + 1;
    const state =
        feed.state === 'error'
            ? 'Lineup unavailable'
            : feed.state === 'loading'
              ? 'Loading lineup…'
              : feed.state === 'cached'
                ? 'Reconnecting…'
                : '';
    const status = receipt.data?.status;
    const receiptText = {
        pending: 'Awaiting host approval',
        queued: position ? 'Number ' + position + ' in line' : 'Approved',
        playing: 'You’re on stage',
        completed: 'Performance complete',
        skipped: 'On hold · check with the host',
        rejected: 'Request declined',
    };
    return (
        <div className={'show theme-' + theme}>
            <main className="show-shell">
                <header className="mast">
                    {society === defaults.society && <img src="/logo.png" alt="" />}
                    <div>
                        <small>{society}</small>
                        <h1>{title}</h1>
                    </div>
                    <span className="door">
                        {ready ? (signupsOpen ? 'Signups open' : 'Signups closed') : 'Connecting…'}
                    </span>
                </header>
                <section className="stage">
                    <div className="record" aria-hidden="true">
                        <i />
                    </div>
                    <div className="stage-copy">
                        <span className="kicker">
                            <AudioLines size={17} /> On stage
                        </span>
                        <h2>{playing?.song || state || 'Between acts'}</h2>
                        <p>{playing ? playing.singerName + ' · ' + playing.artist : 'Live lineup'}</p>
                    </div>
                </section>
                <div className="show-grid">
                    <section className="setlist">
                        <div className="section-head">
                            <h2>Up next</h2>
                            <small>{queue.length} in line</small>
                        </div>
                        {state && <p role="status">{state}</p>}
                        {queue.map((row, i) => (
                            <div className="line-row" key={row.id}>
                                <b>{String(i + 1).padStart(2, '0')}</b>
                                <div>
                                    <strong>{row.song}</strong>
                                    <p>
                                        {row.singerName} · {row.artist}
                                    </p>
                                </div>
                                <small>
                                    {row.id === receiptId && 'You · '}
                                    {i || playing ? '~' + (i + (playing ? 1 : 0)) * 5 + ' min' : 'Next up'}
                                </small>
                            </div>
                        ))}
                        {!state && !queue.length && <p>No one is waiting.</p>}
                        {queue.length > 0 && (
                            <small className="estimate">
                                About {queue.length * 5} minutes of songs in line
                            </small>
                        )}
                    </section>
                    <aside className="join">
                        {receipt.data && (
                            <div className="receipt" role="status">
                                <small>Your latest request</small>
                                <strong>{receipt.data.song}</strong>
                                <p>{receiptText[status] || status}</p>
                            </div>
                        )}
                        {receiptId && receipt.state === 'error' && (
                            <p role="status">Your receipt is unavailable. Check your connection.</p>
                        )}
                        {ready && signupsOpen ? (
                            showForm ? (
                                <RequestForm
                                    event={eventId}
                                    onSent={(id) => {
                                        setReceipt(id);
                                        setShowForm(false);
                                    }}
                                />
                            ) : (
                                <>
                                    <Mic2 size={26} />
                                    <h2>Your turn at the mic</h2>
                                    <button className="cta" onClick={() => setShowForm(true)}>
                                        Request a song <ArrowUpRight size={18} />
                                    </button>
                                </>
                            )
                        ) : (
                            <>
                                <Music2 />
                                <h2>
                                    {ready
                                        ? 'Signups are closed'
                                        : settingsState === 'error'
                                          ? 'Signups unavailable'
                                          : 'Checking signups…'}
                                </h2>
                                <p>
                                    {ready
                                        ? 'The host is finishing the lineup.'
                                        : 'Reconnect to request a song.'}
                                </p>
                            </>
                        )}
                    </aside>
                </div>
                <footer>
                    <a href="/admin">Host desk</a>
                    <a href="/marketing">Marketing</a>
                    <a href="https://instagram.com/tip_.ziz">Made by tip_.ziz</a>
                </footer>
            </main>
        </div>
    );
}
export default function PublicView() {
    const settings = useEvent();
    return (
        <Lineup
            key={settings.data?.eventId || defaults.eventId}
            config={settings.data || defaults}
            settingsState={settings.state}
        />
    );
}
