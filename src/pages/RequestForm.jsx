import { useState } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { cleanHandles, getYoutubeSearchUrl, isAcousticRequest, performanceLabel, supportsStyle, youtubeLink } from '../queue';
import Hint from './Hint';

export default function RequestForm({ mode, row = {}, save, cancel, submitLabel, staff = false, disabled = false }) {
    const editing = Boolean(row.id);
    const [style, setStyle] = useState(row.performanceStyle || (isAcousticRequest(row) ? 'acoustic' : 'backing'));
    const [track, setTrack] = useState(row.backingTrack || 'karaoke');
    const [song, setSong] = useState(row.song || '');
    const [artist, setArtist] = useState(row.artist || '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const available = editing || supportsStyle(mode, style);

    async function submit(e) {
        e.preventDefault();
        if (busy || disabled || !available) return;
        const data = new FormData(e.currentTarget);
        const read = (key) => String(data.get(key) || '').trim();
        const raw = track === 'none' ? '' : read('url');
        const youtubeUrl = youtubeLink(raw);
        if (raw && (!youtubeUrl || youtubeUrl.length > 2048)) {
            setError('Use an https:// YouTube video link, or leave the link blank.');
            return;
        }
        const fields = {
            singerName: read('singerName'), song: song.trim(), artist: artist.trim(),
            igHandle: cleanHandles(read('igHandle')),
            performanceStyle: style, backingTrack: track, technicalNeeds: read('notes') || null, youtubeUrl,
        };
        if (fields.igHandle.length > 160) return setError('Keep the Instagram handles under 160 characters.');
        if (!fields.singerName || !fields.song || !fields.artist) return setError('Enter a performer, song and artist.');
        setError('');
        setBusy(true);
        try {
            await save(fields);
        } catch (err) {
            setError(err.code ? 'Could not save. Check your connection and try again.' : err.message);
        } finally {
            setBusy(false);
        }
    }
    return <form onSubmit={submit} className="request-form">
        <fieldset className="form-stack" disabled={busy || disabled}>
            <label>Performer name(s)
                <input name="singerName" required maxLength={100} defaultValue={row.singerName}
                    autoComplete={staff ? 'off' : 'name'} placeholder="Name to call on stage" />
            </label>
            <div className="pair">
                <label>Song title<input required maxLength={160} value={song} onChange={(e) => setSong(e.target.value)} /></label>
                <label>Artist<input required maxLength={120} value={artist} onChange={(e) => setArtist(e.target.value)} /></label>
            </div>
            {(mode !== 'karaoke' || editing || !available) && <label>Performance
                <select value={style} onChange={(e) => {
                    setStyle(e.target.value);
                    setTrack(e.target.value === 'backing' ? 'karaoke' : 'none');
                }}>
                    {!available && <option value={style} disabled>Choose a different setup</option>}
                    {['backing', 'acoustic', 'band'].filter((s) => editing || supportsStyle(mode, s)).map((s) =>
                        <option key={s} value={s}>{s === 'backing' ? 'Sing to a track' : performanceLabel({ performanceStyle: s })}</option>)}
                </select>
            </label>}
            {!available && <p role="alert">The stage setup changed. Choose an available performance.</p>}
            <label>Backing track
                <select value={track} onChange={(e) => setTrack(e.target.value)}>
                    {style !== 'backing' && <option value="none">No backing track</option>}
                    <option value="karaoke">Karaoke · instrumental</option>
                    <option value="original">Original · with vocals</option>
                </select>
            </label>
            <div hidden={track === 'none'}>
                <div className="field-head">
                    <label htmlFor="track-url">YouTube link (optional)</label>
                    <Hint label="Choosing a track">Paste the exact version or key you want. Leave this blank if you’d like the crew to find one.</Hint>
                </div>
                <input id="track-url" name="url" type="url" disabled={track === 'none'} maxLength={2048}
                    defaultValue={youtubeLink(row.youtubeUrl)} placeholder="https://youtu.be/…" />
                {staff && song && <a className="search-track" href={getYoutubeSearchUrl({ song, artist, backingTrack: track })} target="_blank" rel="noreferrer">
                    Search YouTube <ArrowUpRight size={15} />
                </a>}
            </div>
            <label>Instagram handles (optional)
                <input name="igHandle" maxLength={160} defaultValue={row.igHandle} placeholder="@singer @guitarist"
                    autoCapitalize="none" autoCorrect="off" spellCheck="false" />
                {!staff && <small>Share these if you’d like the event team to tag you.</small>}
            </label>
            <details open={style !== 'backing' || !!row.technicalNeeds || staff}>
                <summary>Stage setup notes (optional)</summary>
                <textarea name="notes" aria-label="Stage setup notes" maxLength={500} defaultValue={row.technicalNeeds}
                    rows={2} placeholder="Two vocal mics and a guitar input" />
            </details>
            {!staff && <small>Once approved, your stage name and song appear in the lineup. Only staff see handles, links and setup notes.</small>}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
            <button type="submit" className={staff ? 'primary' : 'cta'} disabled={busy || disabled || !available}>
                {busy ? 'Saving…' : submitLabel} <ArrowRight size={18} />
            </button>
            <button type="button" className="cancel" disabled={busy} onClick={cancel}>Cancel</button>
        </div>
    </form>;
}
