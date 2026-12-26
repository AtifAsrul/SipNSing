import { lazy, Suspense, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, Pause, Plus, QrCode } from 'lucide-react';
import { changeRequest, submitRequest, updateEvent, useEvent, useRequests } from '../event';
import { getQueueOrder, performanceLabel, trackLabel, youtubeLink } from '../queue';
import RequestForm from './RequestForm';
import Hint from './Hint';
import './registration.css';

const History = lazy(() => import('./History'));
const EventSetup = lazy(() => import('./EventSetup'));
const Share = lazy(() => import('./Share'));

function SignupControls({ config, run }) {
    const paused = config.signupsPaused;
    const open = config.signupsOpen && !paused;
    function change(state) {
        if (state === 'closed' && !confirm('Close new requests for the night? Existing requests and the lineup will keep running.')) return;
        run(() => updateEvent(config.eventId, { signupsOpen: state === 'open', signupsPaused: state === 'paused' }),
            'Signups ' + state + '.', { keepEditor: true });
    }
    return <section className="signup-bar" data-open={open}>
        <div className="field-head">
            <strong>Signups {paused ? 'paused' : open ? 'open' : 'closed'}</strong>
            <Hint label="Controlling signups">Pause for a break or close when wrapping up. Both stop new requests at registration and on phones. You can still work through the lineup and reopen at any time.</Hint>
        </div>
        <div className="actions">
            {open ? <button onClick={() => change('paused')}><Pause size={15} />Pause</button>
                : <button className="primary" onClick={() => change('open')}>{paused ? 'Resume' : 'Reopen signups'}</button>}
            {(open || paused) && <button onClick={() => change('closed')}>Close signups</button>}
        </div>
    </section>;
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
    const pending = rows.filter((r) => r.status === 'pending');
    const held = rows.filter((r) => r.status === 'skipped');
    const open = config.signupsOpen && !config.signupsPaused;
    const hasEditor = !!editor;
    async function run(work, success, { keepEditor = false } = {}) {
        if (busy) return;
        setBusy(true);
        setMessage('');
        try {
            await work();
            setMessage(success);
            if (!keepEditor) setEditor(null);
        } catch (err) {
            setMessage(err.code ? 'Could not save. Check access and connection, then retry.' : err.message);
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
    function rowCard(row, index) {
        const url = youtubeLink(row.youtubeUrl);
        const queued = row.status === 'queued';
        const editing = editor?.row?.id === row.id && editor.row.status === row.status;
        return <article className="desk-row" key={row.id}>
            <div className="song-line">
                {queued && <b>{String(index + 1).padStart(2, '0')}</b>}
                <div><h3>{row.song}</h3><p>{row.singerName} · {row.artist}</p></div>
                {queued && !editing && <div className="actions">
                    <button disabled={!index || hasEditor} aria-label={'Move ' + row.song + ' up'}
                        onClick={() => act(row, 'move', { other: queue[index - 1] }, 'Moved up.')}><ArrowUp size={17} /></button>
                    <button disabled={index === queue.length - 1 || hasEditor} aria-label={'Move ' + row.song + ' down'}
                        onClick={() => act(row, 'move', { other: queue[index + 1] }, 'Moved down.')}><ArrowDown size={17} /></button>
                </div>}
            </div>
            <small>{performanceLabel(row)} · {trackLabel(row)}
                {row.technicalNeeds && ' · ' + row.technicalNeeds}
            </small>
            {url && <a className="search-track" href={url} target="_blank" rel="noreferrer">
                Open track <ArrowUpRight size={15} />
            </a>}
            {editing ? <RequestForm key={editor.mode} staff row={editor.row} mode={config.stageMode}
                cancel={() => setEditor(null)}
                submitLabel={editor.mode === 'approve' ? 'Approve at end of lineup' : 'Save edits'}
                save={(fields) => act(editor.row, editor.mode, { fields }, 'Saved ' + fields.song + '.')} />
                : <fieldset className="actions" disabled={hasEditor}>
                    {row.status === 'pending' && <button className="primary" onClick={() => setEditor({ row, mode: 'approve' })}>
                        Review &amp; approve
                    </button>}
                    {queued && <>
                        <button className="primary" onClick={() => {
                            if (current && !confirm('Finish “' + current.song + '” and start “' + row.song + '”?')) return;
                            act(row, 'start', {}, 'On stage · ' + row.song);
                        }}>Start act</button>
                        <button onClick={() => act(row, 'skip', {}, 'Act placed on hold.')}>Hold</button>
                    </>}
                    {row.status === 'skipped' && <button onClick={() => act(row, 'restore', {}, 'Returned to the end of the lineup.')}>
                        Return to lineup
                    </button>}
                    <button onClick={() => setEditor({ row, mode: 'edit' })}>Edit</button>
                    <button className="danger" onClick={() => {
                        if (confirm('Decline “' + row.song + '” by ' + row.singerName + '?'))
                            act(row, 'reject', {}, 'Request declined.');
                    }}>Decline</button>
                </fieldset>}
        </article>;
    }
    function group(title, items) {
        return <section className="desk-panel">
            <h2>{title} <span>· {items.length}</span></h2>
            {items.map(rowCard)}
            {!items.length && feed.state === 'ready' && <p>{title === 'Requests' ? 'All caught up.' : 'No acts waiting.'}</p>}
        </section>;
    }
    const connection = !ready ? 'Reconnecting to event…' : tab === 'Live' && {
        error: 'Cannot load lineup. Check access and refresh.',
        cached: 'Reconnecting to the stage…',
        loading: 'Loading lineup…',
    }[feed.state];
    return <div className="registration">
        <header className="desk-title">
            <small>{config.title}</small>
            <h1>Registration</h1>
        </header>
        <fieldset disabled={busy || !ready}>
            <SignupControls config={config} run={run} />
        </fieldset>
        <nav className="toolbar" aria-label="Registration tools">
            {['Live', 'History', 'Event setup', 'QR code'].map((t) => <button key={t}
                disabled={busy} aria-pressed={t === tab} onClick={() => {
                    if (tab === t || (editor && !confirm('Discard the open request form?'))) return;
                    setEditor(null);
                    setMessage('');
                    setTab(t);
                }}>{t === 'QR code' && <QrCode size={16} />}{t}</button>)}
        </nav>
        {(busy || connection || message) && <div className="desk-feedback" role="status">
            {connection || (busy ? 'Saving…' : message)}
            {message && !busy && !connection && <button aria-label="Dismiss" onClick={() => setMessage('')}>×</button>}
        </div>}
        <Suspense fallback={<p role="status">Loading…</p>}>
            {tab === 'History' && <History event={event} />}
            {tab === 'QR code' && <Share />}
            {tab === 'Event setup' && <fieldset disabled={!ready || busy}><EventSetup config={config} run={run} /></fieldset>}
        </Suspense>
        {tab === 'Live' && <fieldset disabled={busy || !ready || feed.state !== 'ready'}>
            <section className="current-stage">
                <div>
                    <small>On stage</small>
                    <h2>{current?.song || 'Between acts'}</h2>
                    {current && <p>{current.singerName} · {current.artist}</p>}
                </div>
                {current && <div className="actions">
                    {youtubeLink(current.youtubeUrl) && <a className="button" href={youtubeLink(current.youtubeUrl)} target="_blank" rel="noreferrer">
                        Open track <ArrowUpRight size={15} />
                    </a>}
                    <button disabled={hasEditor} onClick={() => act(current, 'finish', {}, 'Performance completed.')}>Finish act</button>
                </div>}
            </section>
            {editor?.mode === 'add' ? <section className="desk-panel">
                <h2>Walk-in request</h2>
                {!open && <p role="status">Signups must reopen before you can add this request.</p>}
                <RequestForm staff mode={config.stageMode} disabled={!open} submitLabel="Add to requests"
                    cancel={() => setEditor(null)}
                    save={(fields) => run(() => submitRequest(event, editor.id, fields), 'Added ' + fields.song + ' for review.')} />
            </section> : <button className="walk-in" disabled={!open || hasEditor}
                onClick={() => setEditor({ mode: 'add', id: crypto.randomUUID() })}><Plus size={18} />Add walk-in</button>}
            {editor?.row && !rows.some((r) => r.id === editor.row.id && r.status === editor.row.status) &&
                <div className="notice">This request changed at another desk. <button onClick={() => setEditor(null)}>Close editor</button></div>}
            <div className="desk-columns">
                <div>{group('Requests', pending)}{held.length > 0 && group('On hold', held)}</div>
                <div>{group('Up next', queue)}</div>
            </div>
        </fieldset>}
    </div>;
}

export default function AdminDashboard() {
    const settings = useEvent();
    if (!settings.data) return <p role="status">{settings.state === 'error' ? 'Event unavailable. Check your connection.' : 'Loading registration…'}</p>;
    return <Desk key={settings.data.eventId} config={settings.data} ready={settings.state === 'ready'} />;
}
