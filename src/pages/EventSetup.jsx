import { useState } from 'react';
import { colorNames, palette, themes, themeVars } from '../theme';
import { stageModes } from '../queue';
import { defaults, nextEvent, syncLineup, updateEvent } from '../event';
import { Mast, Stage } from './Stage';
import Hint from './Hint';
import './setup.css';

const valid = (hex) => /^#[a-f0-9]{6}$/i.test(hex);

function branding(config) {
    return {
        title: config.title, society: config.society,
        showLogo: config.showLogo ?? config.society === defaults.society,
        theme: config.theme, colors: palette(config),
        stageMode: config.stageMode, minutesPerSong: config.minutesPerSong ?? 5,
        artwork: config.artwork ?? true, notice: config.notice || '',
    };
}

export default function EventSetup({ config, run }) {
    const [draft, setDraft] = useState(() => branding(config));
    const [sync, setSync] = useState('');
    const [error, setError] = useState('');
    const set = (patch) => setDraft((current) => ({ ...current, ...patch }));
    const event = config.eventId;
    function save(e) {
        e.preventDefault();
        if (!draft.title.trim() || !draft.society.trim() || !Object.values(draft.colors).every(valid)) {
            setError('Check the event name, organiser and colour codes.');
            return;
        }
        setError('');
        const fields = { ...draft, title: draft.title.trim(), society: draft.society.trim(), notice: draft.notice.trim() };
        run(() => updateEvent(event, fields), 'Event settings saved.');
    }
    function createEvent(e) {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const title = data.get('title').trim(), society = data.get('society').trim();
        if (!title || !society) return setError('Enter the new event name and organiser.');
        if (confirm('Archive “' + config.title + '” including any unfinished acts, then open signups for “' + title + '” with the default settings?'))
            run(() => nextEvent(event, title, society), 'New event opened.');
    }
    return <div className="event-editor">
        <section className="setup">
            <form className="form-stack" onSubmit={save}>
                <h2>Event details</h2>
                <label>Event name
                    <input required maxLength={80} value={draft.title} onChange={(e) => set({ title: e.target.value })} />
                </label>
                <label>Organiser
                    <input required maxLength={80} value={draft.society} onChange={(e) => set({ society: e.target.value })} />
                </label>
                <label>Stage setup
                    <select value={draft.stageMode} onChange={(e) => set({ stageMode: e.target.value })}>
                        {Object.entries(stageModes).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
                    </select>
                </label>
                <label>Audience message (optional)
                    <textarea rows={2} maxLength={200} value={draft.notice} placeholder="Please check in two songs before your turn."
                        onChange={(e) => set({ notice: e.target.value })} />
                </label>
                <label>Minutes per song
                    <input type="number" required min="0" max="60" value={draft.minutesPerSong}
                        onChange={(e) => set({ minutesPerSong: e.target.value === '' ? '' : Number(e.target.value) })} />
                    <small>Set to zero to hide wait times.</small>
                </label>
                <h2>Appearance</h2>
                <div className="presets">
                    {Object.entries(themes).map(([id, preset]) => <button type="button" key={id}
                        aria-pressed={draft.theme === id}
                        onClick={() => set({ theme: id, colors: palette({ theme: id }) })}>
                        <span style={{ background: preset.stage }}><i style={{ background: preset.spot }} /><i style={{ background: preset.ticket }} /></span>
                        {preset.name}
                    </button>)}
                </div>
                <details>
                    <summary>Custom colours</summary>
                    {Object.entries(colorNames).map(([key, name]) => {
                        const change = (e) => set({ colors: { ...draft.colors, [key]: e.target.value } });
                        return <div className="colour-field" key={key}>
                            <label htmlFor={key}>{name}</label>
                            <input id={key} type="color" value={palette(draft)[key]} onChange={change} />
                            <input aria-label={name + ' hex code'} value={draft.colors[key]} pattern="#[a-fA-F0-9]{6}" required maxLength={7} onChange={change} />
                        </div>;
                    })}
                    <small>Enter six-digit hex codes. Text adjusts for contrast.</small>
                </details>
                <label className="check"><input type="checkbox" checked={draft.showLogo} onChange={(e) => set({ showLogo: e.target.checked })} /> Music Society logo</label>
                <label className="check"><input type="checkbox" checked={draft.artwork} onChange={(e) => set({ artwork: e.target.checked })} /> Animated live indicator</label>
                {error && <p role="alert">{error}</p>}
                <div className="actions">
                    <button className="primary">Save event settings</button>
                    <button type="button" onClick={() => setDraft(branding(config))}>Undo changes</button>
                </div>
            </form>
            <aside>
                <h2>Public preview</h2>
                <div className="show miniature" style={themeVars(draft)} inert>
                    <Mast config={{ ...config, ...draft }} ready preview />
                    <Stage playing={{ song: 'Your song', singerName: 'Performer', artist: 'Artist' }} artwork={draft.artwork} />
                    {draft.notice && <p className="event-notice">{draft.notice}</p>}
                    {draft.showLogo && <img src="/logo.png" alt="Music Society" width="52" />}
                </div>
                <small>Changes go live when you save. The current lineup stays in place.</small>
            </aside>
        </section>
        <details>
            <summary>Start a new event</summary>
            <p>Archive this lineup and start fresh with open signups, the default theme and all performance styles.</p>
            <form className="form-stack" onSubmit={createEvent}>
                <div className="pair">
                    <label>New event name<input name="title" required maxLength={80} /></label>
                    <label>Organiser<input name="society" defaultValue={config.society} required maxLength={80} /></label>
                </div>
                <button>Archive and start new event</button>
            </form>
        </details>
        {event === defaults.eventId && <details>
            <summary>Existing event migration</summary>
            <p>Publish queued and playing acts from the previous version without sharing handles or setup notes.</p>
            <div className="actions">
                <button onClick={() => run(async () => {
                    const count = await syncLineup(event);
                    setSync('Published ' + count + ' acts.');
                }, 'Lineup published.')}>Publish existing lineup</button>
                <Hint label="When to publish">Use once after upgrading an event that already has a lineup. You can safely repeat this if interrupted.</Hint>
            </div>
            {sync && <p role="status">{sync}</p>}
        </details>}
    </div>;
}
