import { useEffect, useState } from 'react';
import { AtSign, Check, Copy, Search } from 'lucide-react';
import { listArchives, getHistoryPage } from '../staffHistory';
import { cleanHandles } from '../queue';
import './marketing.css';

const statusNames = {
    playing: 'On stage',
    queued: 'In line',
    completed: 'Played',
    skipped: 'On hold',
    pending: 'Awaiting approval',
    rejected: 'Declined',
};
const asDate = (value) => value?.toDate?.() ?? new Date(value);

export function PerformerSearch({ rows, children, paged = false }) {
    const [queryText, setQueryText] = useState('');
    const term = queryText.trim().toLowerCase();
    const terms = term.split(/\s+/);
    const matches = !term ? rows : rows.filter((row) => {
        const text = [row.singerName, row.song, row.artist, cleanHandles(row.igHandle || '')]
            .join(' ')
            .toLowerCase();
        return terms.every((part) => text.includes(part));
    });
    return (
        <>
            <label className="credits-search">
                <Search size={18} aria-hidden="true" />
                <input
                    type="search"
                    aria-label={paged ? 'Search loaded requests' : 'Search performers, songs, artists or handles'}
                    placeholder={paged ? 'Search loaded requests' : 'Singer, song or @handle'}
                    value={queryText}
                    onChange={(e) => setQueryText(e.target.value)}
                />
            </label>
            {term && !matches.length ? (
                <p role="status">{paged ? 'No matches in the loaded requests.' : 'No matching performers.'}</p>
            ) : (
                children(matches)
            )}
        </>
    );
}

export function Performer({ row, label, tone, showTime = false }) {
    const [copied, setCopied] = useState('');
    const [manual, setManual] = useState('');
    const time = showTime && (row.completedAt || row.createdAt);
    const handles = cleanHandles(row.igHandle || '');
    const caption = [row.singerName, row.song + ' — ' + row.artist, handles].filter(Boolean).join('\n');
    useEffect(() => {
        if (!copied) return;
        const timeout = setTimeout(() => setCopied(''), 2000);
        return () => clearTimeout(timeout);
    }, [copied]);
    async function copy(text) {
        setManual('');
        try {
            await navigator.clipboard.writeText(text);
            setCopied(text);
        } catch {
            setCopied('');
            setManual(text);
        }
    }
    return (
        <article className="credit" data-tone={tone}>
            <div className="credit-info">
                <small>
                    {label || statusNames[row.status] || row.status}
                    {time && (row.completedAt ? ' · ' : ' · Requested ') +
                        asDate(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </small>
                <h3>{row.singerName}</h3>
                <p>{row.song} — {row.artist}</p>
                {handles && <p className="credit-ig">{handles}</p>}
            </div>
            <div className="actions" aria-live="polite">
                {handles && (
                    <button type="button" onClick={() => copy(handles)}>
                        {copied === handles ? <Check size={16} /> : <AtSign size={16} />}
                        {copied === handles ? 'IG copied' : 'Copy IG'}
                    </button>
                )}
                <button type="button" onClick={() => copy(caption)}>
                    {copied === caption ? <Check size={16} /> : <Copy size={16} />}
                    {copied === caption ? 'Copied' : 'Copy caption'}
                </button>
            </div>
            {manual && (manual === caption || manual === handles) && (
                <label>
                    Select and copy this text
                    <textarea
                        key={manual}
                        rows={manual === caption ? 4 : 2}
                        readOnly
                        autoFocus
                        value={manual}
                        onFocus={(e) => e.target.select()}
                    />
                </label>
            )}
        </article>
    );
}

export default function History({ event }) {
    const [archives, setArchives] = useState([]);
    const [error, setError] = useState('');
    const [selected, setSelected] = useState(event);
    useEffect(() => {
        let live = true;
        listArchives()
            .then((archives) => {
                if (live) setArchives(archives);
            })
            .catch(() => {
                if (live) setError('Event archive unavailable.');
            });
        return () => {
            live = false;
        };
    }, []);
    return (
        <section className="desk-panel event-log">
            <h2>Event log</h2>
            <label>
                Event
                <select value={selected} onChange={(e) => setSelected(e.target.value)}>
                    <option value={event}>Current event</option>
                    {archives.map((a) => (
                        <option key={a.id} value={a.id}>
                            {a.title}{a.endedAt && ' · ' + asDate(a.endedAt).toLocaleDateString()}
                        </option>
                    ))}
                </select>
            </label>
            {error && <p role="alert">{error}</p>}
            <Log key={selected} event={selected} />
        </section>
    );
}
function Log({ event }) {
    const [page, setPage] = useState({ rows: [], more: true, cursor: null });
    const [turn, setTurn] = useState({ after: null });
    const [state, setState] = useState('loading');
    useEffect(() => {
        let live = true;
        getHistoryPage(event, turn.after)
            .then((page) => {
                if (!live) return;
                setPage((old) => ({ ...page, rows: [...old.rows, ...page.rows] }));
                setState('ready');
            })
            .catch(() => {
                if (live) setState('error');
            });
        return () => {
            live = false;
        };
    }, [event, turn]);
    return (
        <>
            {page.rows.length > 0 && (
                <PerformerSearch rows={page.rows} paged={page.more}>
                    {(matches) => matches.map((row) => (
                        <Performer key={row.id} row={row} showTime />
                    ))}
                </PerformerSearch>
            )}
            {state === 'ready' && !page.rows.length && <p>No requests recorded.</p>}
            {state === 'loading' && <p role="status">Loading requests…</p>}
            {state === 'error' && <p role="alert">Could not load this page.</p>}
            {page.more && state !== 'loading' && (
                <button
                    onClick={() => {
                        setState('loading');
                        setTurn({ after: page.cursor });
                    }}
                >
                    {state === 'error' ? 'Retry' : 'Load more'}
                </button>
            )}
        </>
    );
}
