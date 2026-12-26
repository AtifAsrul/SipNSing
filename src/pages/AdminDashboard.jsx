import { lazy, Suspense, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
    ArrowDown, ArrowUp, ArrowUpRight, ChevronDown, Ellipsis, Pause, Play, Plus,
    QrCode, Search, X,
} from 'lucide-react';
import { changeRequest, newRequestId, submitRequest, updateEvent, useEvent, useRequests } from '../event';
import { getQueueOrder, performanceLabel, trackLabel, youtubeLink } from '../queue';
import RequestForm from './RequestForm';
import './registration.css';

const History = lazy(() => import('./History'));
const EventSetup = lazy(() => import('./EventSetup'));
const Share = lazy(() => import('./Share'));
const dialogTitles = {
    signups: 'Manage signups', qr: 'QR code', add: 'Walk-in request', edit: 'Edit request',
    approve: 'Review request', start: 'Start act', finish: 'Finish act', reject: 'Decline request',
};
const confirmations = { start: 'Act started.', finish: 'Performance completed.', reject: 'Request declined.' };

function Dialog({ title, children, close, busy, error }) {
    const ref = useRef(null);
    const id = useId();
    useLayoutEffect(() => {
        const dialog = ref.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    return (
        <dialog ref={ref} className="reg-dialog" aria-labelledby={id} onCancel={(e) => {
            e.preventDefault();
            if (!busy) close();
        }}>
            <header>
                <h2 id={id}>{title}</h2>
                <button className="reg-icon" aria-label="Close" onClick={close} disabled={busy}><X size={20} /></button>
            </header>
            {children}
            {error && <p role="alert" className="reg-error">{error}</p>}
        </dialog>
    );
}

function SignupOptions({ config, run }) {
    const paused = config.signupsPaused;
    const open = config.signupsOpen && !paused;
    function change(state) {
        run(() => updateEvent(config.eventId, {
            signupsOpen: state === 'open', signupsPaused: state === 'paused',
        }), 'Signups ' + state + '.');
    }
    return (
        <>
            <p>Pause for a break or close when wrapping up. Both stop new requests and walk-ins. The lineup keeps running.</p>
            <div className="actions">
                {open
                    ? <button className="primary" onClick={() => change('paused')}><Pause size={16} />Pause signups</button>
                    : <button className="primary" onClick={() => change('open')}>{paused ? 'Resume signups' : 'Reopen signups'}</button>}
                {(open || paused) && <button onClick={() => change('closed')}>Close signups</button>}
            </div>
        </>
    );
}

function TrackLink({ row }) {
    const url = youtubeLink(row.youtubeUrl);
    return url && <a href={url} target="_blank" rel="noreferrer">Open track <ArrowUpRight size={15} /></a>;
}

function RequestRow({ row, position, queue, act, show, expanded, toggle }) {
    const pending = row.status === 'pending';
    const held = row.status === 'skipped';
    const id = useId();
    function move(step) {
        const other = queue[position - 1 + step];
        const label = 'Move ' + row.song + (step < 0 ? ' up' : ' down');
        return (
            <button className="reg-icon" disabled={!other} aria-label={label} title={label}
                onClick={() => act(row, 'move', { other }, 'Moved to position ' + (position + step) + '.')}>
                {step < 0 ? <ArrowUp size={17} /> : <ArrowDown size={17} />}
            </button>
        );
    }
    return (
        <article className="reg-row" data-expanded={expanded}>
            <div className="reg-track">
                {position && <span className="reg-index">{String(position).padStart(2, '0')}</span>}
                <div className="reg-song">
                    <h3>{row.song}</h3>
                    <p>{row.singerName} · {row.artist}</p>
                    <small>{performanceLabel(row)} · {trackLabel(row)}</small>
                </div>
                <div className="reg-tools">
                    {pending && <button onClick={() => show('approve', row)}>Review</button>}
                    {held && <button onClick={() => act(row, 'restore', {}, 'Returned to the end of the lineup.')}>Return</button>}
                    {position && <>{move(-1)}{move(1)}</>}
                    <button className="reg-icon" aria-label={'More actions for ' + row.song}
                        aria-expanded={expanded} aria-controls={id} onClick={toggle}><Ellipsis size={19} /></button>
                </div>
            </div>
            {row.technicalNeeds && <p className="reg-notes">{row.technicalNeeds}</p>}
            <div className="actions reg-extras" id={id} hidden={!expanded}>
                {position && <>
                    <button onClick={() => show('start', row)}><Play size={14} />Start act</button>
                    <button onClick={() => act(row, 'skip', {}, 'Act placed on hold.')}>Hold</button>
                </>}
                <button onClick={() => show('edit', row)}>Edit</button>
                <button className="reg-decline" onClick={() => show('reject', row)}>Decline</button>
                <TrackLink row={row} />
            </div>
        </article>
    );
}

function Desk({ config, ready }) {
    const event = config.eventId;
    const [tab, setTab] = useState('Live queue');
    const [search, setSearch] = useState('');
    const [expanded, setExpanded] = useState(null);
    const [dialog, setDialog] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const live = tab === 'Live queue';
    const feed = useRequests(live && event, ['queued', 'pending', 'playing', 'skipped']);
    const rows = feed.data || [];
    const queue = rows.filter((row) => row.status === 'queued');
    const held = rows.filter((row) => row.status === 'skipped');
    const current = rows.find((row) => row.status === 'playing');
    const signup = config.signupsPaused ? 'paused' : config.signupsOpen ? 'open' : 'closed';
    const connected = ready && feed.state === 'ready';
    const query = search.trim().toLowerCase();

    useEffect(() => {
        if (!message) return;
        const timer = setTimeout(() => setMessage(''), 3000);
        return () => clearTimeout(timer);
    }, [message]);

    function show(action, row) {
        setError('');
        setMessage('');
        setDialog(action ? {
            action, row, playing: current?.id || null,
            id: action === 'add' ? newRequestId(event) : row?.id,
        } : null);
    }
    async function run(work, success) {
        if (busy) return;
        setBusy(true);
        setError('');
        setMessage('');
        try {
            await work();
            setDialog(null);
            setExpanded(null);
            setMessage(success);
        } catch (err) {
            setError(err.code ? 'Couldn’t save. Check your connection and staff permissions.' : err.message);
        } finally {
            setBusy(false);
        }
    }
    function act(row, action, options, success) {
        return run(() => changeRequest(event, row, action, {
            playing: current?.id || null,
            tail: queue.length ? getQueueOrder(queue.at(-1)) : 0,
            ...options,
        }), success);
    }
    function group(title, items) {
        // Keep the actual queue position and neighbours while filtering.
        const matches = items.map((row, index) => ({ row, index })).filter(({ row }) =>
            !query || [row.singerName, row.song, row.artist].join(' ').toLowerCase().includes(query));
        return (
            <section className="reg-list">
                <h2>{title} <span>{query ? matches.length + ' / ' : ''}{items.length}</span></h2>
                {matches.map(({ row, index }) => (
                    <RequestRow key={row.id} row={row} queue={queue} act={act} show={show}
                        position={row.status === 'queued' ? index + 1 : undefined}
                        expanded={expanded === row.id} toggle={() => setExpanded(expanded === row.id ? null : row.id)} />
                ))}
                {!matches.length && connected && <p>{query ? 'No matches.' : title === 'Requests' ? 'All caught up.' : 'No acts waiting.'}</p>}
            </section>
        );
    }

    function dialogContents({ action, row, id, playing }) {
        if (action === 'qr') return <Share />;
        if (action === 'signups') return <fieldset disabled={!ready || busy}><SignupOptions config={config} run={run} /></fieldset>;
        if (row && connected && !rows.some((r) => r.id === id && r.status === row.status))
            return <p>This act changed at another desk. Close and check the updated queue.</p>;
        if (confirmations[action]) {
            if (action === 'start' && playing !== (current?.id || null))
                return <p>The stage changed. Check the current act before continuing.</p>;
            return <>
                <p>{action === 'start' && current && 'This will finish “' + current.song + '”. '}
                    {dialogTitles[action]} for {row.singerName} · {row.song}?</p>
                <div className="actions">
                    <button className={action === 'reject' ? 'reg-decline' : 'primary'} disabled={!connected || busy}
                        onClick={() => act(row, action, {}, confirmations[action])}>
                        {dialogTitles[action]}
                    </button>
                    <button onClick={() => show()} disabled={busy}>Cancel</button>
                </div>
            </>;
        }
        const review = action === 'approve';
        const blocked = !row && signup !== 'open';
        return <>
            {blocked && <p role="status">Signups must reopen before you can add this request.</p>}
            {!connected && <p role="status">Waiting for a live connection…</p>}
            {review && <p>Approved requests go to the end of the lineup.</p>}
            <RequestForm staff row={row} mode={config.stageMode} disabled={!connected || blocked}
                cancel={() => show()} submitLabel={review ? 'Approve request' : row ? 'Save edits' : 'Add to requests'}
                save={(fields) => row
                    ? act(row, action, { fields }, review ? 'Added to the lineup.' : 'Changes saved.')
                    : run(() => submitRequest(event, id, fields), 'Walk-in added for review.')} />
        </>;
    }

    const connection = !ready ? 'Reconnecting to event…' : live && {
        error: 'Couldn’t load requests. Check the connection and Firestore staff permissions.',
        cached: 'Reconnecting to the stage…',
        loading: 'Loading lineup…',
    }[feed.state];
    return (
        <div className="registration">
            <header className="desk-title reg-title">
                <div><small>{config.title}</small><h1>Registration</h1></div>
                <div className="actions">
                    <button className="reg-signups" data-state={signup} disabled={busy || !ready} aria-haspopup="dialog"
                        onClick={() => show('signups')}>Signups {signup}<ChevronDown size={15} /></button>
                    <button onClick={() => show('qr')} disabled={busy}><QrCode size={16} />QR code</button>
                    {live && <button className="primary" disabled={busy || !connected || signup !== 'open'}
                        onClick={() => show('add')}><Plus size={17} />Add walk-in</button>}
                </div>
            </header>
            <nav className="reg-tabs" aria-label="Registration tools">
                {['Live queue', 'History', 'Event setup'].map((name) => (
                    <button key={name} disabled={busy} aria-pressed={tab === name}
                        onClick={() => { setTab(name); setError(''); setExpanded(null); setSearch(''); }}>{name}</button>
                ))}
                {live && <label className="reg-search">
                    <Search size={16} />
                    <input type="search" aria-label="Search requests and lineup" placeholder="Singer, song or artist"
                        value={search} onChange={(e) => setSearch(e.target.value)} />
                </label>}
            </nav>
            {connection && <p role="status" className="reg-connection">{connection}</p>}
            {!dialog && (error || busy || message) && <div role={error ? 'alert' : 'status'} className="reg-feedback">
                {error || (busy ? 'Saving…' : message)}
                {error && <button className="reg-icon" aria-label="Dismiss error" onClick={() => setError('')}><X size={17} /></button>}
            </div>}
            <Suspense fallback={<p role="status">Loading…</p>}>
                {tab === 'History' && <History event={event} />}
                {tab === 'Event setup' && <fieldset disabled={!ready || busy}><EventSetup config={config} run={run} /></fieldset>}
            </Suspense>
            {live && feed.data && <fieldset disabled={busy || !connected}>
                <section className="reg-live">
                    <h2>On stage</h2>
                    <div className="reg-song">
                        <h3>{current?.song || 'Between acts'}</h3>
                        {current && <p>{current.singerName} · {current.artist}</p>}
                    </div>
                    {current && <div className="actions">
                        <TrackLink row={current} />
                        <button onClick={() => show('finish', current)}>Finish act</button>
                    </div>}
                </section>
                <div className="reg-columns">
                    <div>{group('Requests', rows.filter((row) => row.status === 'pending'))}
                        {held.length > 0 && group('On hold', held)}</div>
                    {group('Up next', queue)}
                </div>
            </fieldset>}
            {dialog && <Dialog title={dialogTitles[dialog.action]} error={error} busy={busy} close={() => show()}>
                <Suspense fallback={<p role="status">Loading…</p>}>{dialogContents(dialog)}</Suspense>
            </Dialog>}
        </div>
    );
}

export default function AdminDashboard() {
    const settings = useEvent();
    if (!settings.data) return <p role="status">{settings.state === 'error'
        ? 'Event unavailable. Check the connection and Firestore staff permissions.' : 'Loading registration…'}</p>;
    return <Desk key={settings.data.eventId} config={settings.data} ready={settings.state === 'ready'} />;
}
