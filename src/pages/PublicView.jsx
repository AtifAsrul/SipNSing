import { useEffect, useState } from 'react';
import { ArrowUpRight, MicVocal, Music2, Clock3, Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';
import { defaults, submitRequest, useEvent, useLineup, useReceipt } from '../event';
import { themeVars, waitLabel } from '../theme';
import { stageModes } from '../queue';
import { Mast, Stage } from './Stage';
import RequestForm from './RequestForm';
import Hint from './Hint';

function stored(key) {
    try { return localStorage.getItem(key); } catch { return null; }
}
function RequestTicket({ config, ready, receiptId, position, onSent }) {
    const { eventId, signupsOpen, signupsPaused, stageMode } = config;
    const receipt = useReceipt(eventId, receiptId);
    const [draft, setDraft] = useState(null);
    const open = ready && signupsOpen && !signupsPaused;
    const status = receipt.data?.status;
    const receiptText = {
        pending: 'Waiting for host approval',
        queued: position ? 'Number ' + position + ' in line' : 'Approved',
        playing: 'You’re on stage',
        completed: 'Performance complete',
        skipped: 'On hold · check with registration',
        rejected: 'Request declined · see registration',
    };
    const key = 'sip.draft.' + eventId;
    function start() {
        let id;
        try { id = sessionStorage.getItem(key); } catch { /* Storage is optional. */ }
        setDraft(id || crypto.randomUUID());
    }
    async function save(fields) {
        try { sessionStorage.setItem(key, draft); } catch { /* Keep this visit's ID. */ }
        await submitRequest(eventId, draft, fields);
        try { sessionStorage.removeItem(key); } catch { /* Storage is optional. */ }
        onSent(draft);
        setDraft(null);
    }
    return <aside className={'join' + (draft ? ' filling' : '')}>
        {receipt.data && <div className="receipt" role="status">
            <span><Ticket size={18} /> Your latest request</span>
            <strong>{receipt.data.song}</strong>
            <p>{receiptText[status] || status}{receipt.state === 'cached' && ' · Reconnecting…'}</p>
        </div>}
        {receiptId && receipt.state === 'error' && <p role="status">Couldn’t load your latest request.</p>}
        {!open && <div role="status">
            <h2>{!ready ? 'Checking signups…' : signupsPaused ? 'Signups paused' : 'Signups closed'}</h2>
            <p>{!ready ? 'Waiting for a connection.' : signupsPaused ? 'Stay here. The form will reopen when registration resumes.' : 'We’re wrapping up. The current lineup will keep playing.'}</p>
        </div>}
        {draft ? <>
            <h2>Request a song</h2>
            <RequestForm mode={stageMode} save={save} disabled={!open} submitLabel="Send request"
                cancel={() => { setDraft(null); }} />
        </> : open && <>
            {!receipt.data && <div className="join-copy">
                <MicVocal size={30} />
                <div><h2>Take the mic</h2><p>{stageModes[stageMode] || stageModes.all}</p></div>
            </div>}
            <button className="cta" onClick={start}>{receipt.data ? 'Request another song' : 'Request a song'} <ArrowUpRight size={21} /></button>
        </>}
    </aside>;
}

function Lineup({ config, settingsState }) {
    const { eventId, minutesPerSong = 5 } = config;
    const feed = useLineup(eventId);
    const key = 'sip.receipt.' + eventId;
    const [receiptId, setReceipt] = useState(() => stored(key));
    const rows = feed.data || [];
    const playing = rows.find((r) => r.status === 'playing');
    const queue = rows.filter((r) => r.status === 'queued');
    const position = queue.findIndex((r) => r.id === receiptId) + 1;
    const state = { error: 'Lineup unavailable', loading: 'Loading lineup…', cached: 'Reconnecting…' }[feed.state];
    const ready = settingsState === 'ready';
    return <div className="show" style={themeVars(config)}>
        <main className="show-shell">
            <Mast config={config} ready={ready} />
            <Stage playing={playing} state={state} artwork={config.artwork} />
            {config.notice && <p className="event-notice">{config.notice}</p>}
            <div className="show-grid">
                <RequestTicket config={config} ready={ready} receiptId={receiptId} position={position} onSent={(id) => {
                    try { localStorage.setItem(key, id); } catch { /* Receipt remains available until reload. */ }
                    setReceipt(id);
                }} />
                <section className="setlist">
                    <div className="section-head">
                        <h2>Up next</h2>
                        <span>{queue.length} in line</span>
                        {!!minutesPerSong && queue.length > 0 && <Hint label="How long is the wait?">
                            We allow about {minutesPerSong} minutes per song, including the current act. Keep an eye on the order in case it changes.
                        </Hint>}
                    </div>
                    {state && <p role="status">{state}</p>}
                    <ol>
                        {queue.map((row, i) => <li className="line-row" key={row.id} data-own={receiptId === row.id}>
                            <b>{String(i + 1).padStart(2, '0')}</b>
                            <div><strong>{row.song}</strong><p>{row.singerName} · {row.artist}</p></div>
                            <small>{row.id === receiptId && <em>You</em>}{waitLabel(i, playing, minutesPerSong)}</small>
                        </li>)}
                    </ol>
                    {!state && !queue.length && <p className="empty"><Music2 size={20} />No one is waiting yet.</p>}
                    {!!minutesPerSong && queue.length > 0 && <small className="estimate"><Clock3 size={15} />
                        About {queue.length * minutesPerSong} minutes of songs in line
                    </small>}
                </section>
            </div>
            <footer>
                <Link to="/admin">Registration</Link>
                <Link to="/tech">Tech</Link>
                <Link to="/marketing">Emcee &amp; social</Link>
                <a href="https://instagram.com/tip_.ziz">Made by tip_.ziz</a>
            </footer>
        </main>
    </div>;
}

export default function PublicView() {
    const settings = useEvent();
    const title = settings.data?.title;
    useEffect(() => {
        document.title = title || defaults.title;
        return () => { document.title = defaults.title; };
    }, [title]);
    if (!settings.data) return <main className="show"><div className="show-shell" role="status">
        {settings.state === 'error' ? 'Event unavailable. Check your connection and refresh.' : 'Opening the lineup…'}
    </div></main>;
    return <Lineup key={settings.data.eventId} config={settings.data} settingsState={settings.state} />;
}
