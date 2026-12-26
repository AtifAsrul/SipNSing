import { useId, useState } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { cleanHandles, getYoutubeSearchUrl, isAcousticRequest, performanceLabel, supportsStyle, youtubeLink } from '../queue';
import Hint from './Hint';

export default function RequestForm({ mode, row = {}, save, cancel, submitLabel, staff = false, disabled = false }) {
    const editing = Boolean(row.id);
    const urlId = useId();
    const [style, setStyle] = useState(row.performanceStyle || (isAcousticRequest(row) ? 'acoustic' : 'backing'));
    const [track, setTrack] = useState(row.backingTrack || 'karaoke');
    const [song, setSong] = useState(row.song || '');
    const [artist, setArtist] = useState(row.artist || '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const available = editing || supportsStyle(mode, style);
    const styles = ['backing', 'acoustic', 'band'].filter((s) => editing || supportsStyle(mode, s));
    const chooseStyle = styles.length > 1 || !available;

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
    const handles = <label className="handles"><span>Instagram handles <span>(optional)</span></span>
        <input name="igHandle" maxLength={160} defaultValue={row.igHandle} placeholder="@singer @guitarist"
            autoCapitalize="none" autoCorrect="off" spellCheck="false" />
    </label>;
    return <form onSubmit={submit} className="request-form">
        <fieldset className="form-stack" disabled={busy || disabled}>
            <label>Performer name(s)
                <input name="singerName" required maxLength={100} defaultValue={row.singerName}
                    autoComplete={staff ? 'off' : 'name'} placeholder="Name to call on stage" />
            </label>
            {staff && handles}
            <div className="pair">
                <label>Song title<input required maxLength={160} value={song} onChange={(e) => setSong(e.target.value)} /></label>
                <label>Artist<input required maxLength={120} value={artist} onChange={(e) => setArtist(e.target.value)} /></label>
            </div>
            <div className={chooseStyle ? 'pair' : ''}>
                {chooseStyle && <label>Performance
                    <select value={style} onChange={(e) => {
                        setStyle(e.target.value);
                        setTrack(e.target.value === 'backing' ? 'karaoke' : 'none');
                    }}>
                        {!available && <option value={style} disabled>Choose a setup</option>}
                        {styles.map((s) => <option key={s} value={s}>
                            {s === 'backing' ? 'Sing to a track' : performanceLabel({ performanceStyle: s })}
                        </option>)}
                    </select>
                </label>}
                <label>Backing track
                    <select value={track} onChange={(e) => setTrack(e.target.value)}>
                        {style !== 'backing' && <option value="none">No track</option>}
                        <option value="karaoke">Karaoke</option>
                        <option value="original">With vocals</option>
                    </select>
                </label>
            </div>
            {!available && <p role="alert">The stage setup changed. Choose an available performance.</p>}
            <div hidden={track === 'none'}>
                <div className="field-head">
                    <label htmlFor={urlId}>YouTube link <span>(optional)</span></label>
                    <Hint label="Choosing a track">Paste a specific version or key, or leave this blank and the crew will find a track for you.</Hint>
                </div>
                <input id={urlId} name="url" type="url" disabled={track === 'none'} maxLength={2048}
                    autoCapitalize="none" defaultValue={youtubeLink(row.youtubeUrl)} placeholder="https://youtu.be/…" />
                {staff && song && <a className="search-track" href={getYoutubeSearchUrl({ song, artist, backingTrack: track })} target="_blank" rel="noreferrer">
                    Search YouTube <ArrowUpRight size={15} />
                </a>}
            </div>
            {!staff && handles}
            <details open={style !== 'backing' || !!row.technicalNeeds}>
                <summary>Stage setup notes <span>(optional)</span></summary>
                <textarea name="notes" aria-label="Stage setup notes" maxLength={500} defaultValue={row.technicalNeeds}
                    rows={2} placeholder="Two vocal mics and a guitar input" />
            </details>
            {!staff && <small>Your stage name and song will appear in the lineup after approval. Add Instagram handles if you’d like the team to tag you.</small>}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
            <button type="button" className="cancel" disabled={busy} onClick={cancel}>Cancel</button>
            <button type="submit" className="primary" disabled={busy || disabled || !available}>
                {busy ? 'Saving…' : submitLabel} <ArrowRight size={17} />
            </button>
        </div>
    </form>;
}
