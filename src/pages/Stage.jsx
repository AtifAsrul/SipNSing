import { MicVocal, Plus } from 'lucide-react';
import Brand from './Brand';

export function Mast({ config, ready = true, request, preview = false }) {
    const { title, society, signupsOpen, signupsPaused } = config;
    const status = !ready ? 'Connecting…' : signupsPaused ? 'Signups paused' : signupsOpen ? 'Signups open' : 'Signups closed';
    const open = ready && signupsOpen && !signupsPaused;
    return (
        <header className="mast">
            <div className="show-width">
                <h1><Brand title={title} /></h1>
                <span className="organiser">{society}</span>
                <span className="availability" data-state={open ? 'open' : signupsPaused ? 'paused' : 'closed'} role="status">
                    {status}
                </span>
                {open && <div className="request-slot">
                    <button type="button" className="request-button" onClick={request}
                        tabIndex={preview ? -1 : 0} aria-hidden={preview} aria-haspopup="dialog">
                        <Plus size={19} strokeWidth={2.1} /> Request a song
                    </button>
                </div>}
            </div>
        </header>
    );
}

export function Stage({ playing, state, artwork = true, next }) {
    const song = playing?.song || state || 'Between acts';
    return (
        <section className="now" aria-label="On stage" aria-live="polite" aria-atomic="true">
            <div className="show-width">
                <div className="now-label">
                    {artwork && <span className="meter" data-playing={!!playing && !state} aria-hidden="true">
                        <i /><i /><i /><i /><i />
                    </span>}
                    On stage
                </div>
                <h2 className={song.length > 32 ? 'long-song' : ''}>{song}</h2>
                {playing ? <>
                    <p className="original-artist">{playing.artist}</p>
                    <p className="performer">
                        <MicVocal size={18} aria-hidden="true" />
                        <span><span className="sr-only">Performed by </span>{playing.singerName}</span>
                    </p>
                </> : !state && <p className="original-artist">
                    {next ? next.singerName + ' is up next' : 'The next performance will appear here.'}
                </p>}
            </div>
        </section>
    );
}
