import { AudioLines } from 'lucide-react';
import { defaults } from '../event';

// An original two-ink concert poster. SVG inherits the host's live palette.
function Microphone() {
    return <svg viewBox="0 0 430 300" className="stage-art" aria-hidden="true">
        <defs>
            <pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.3" fill="#201e1b" />
            </pattern>
            <path id="glint" d="M0 -28 Q2 -2 20 0 Q2 2 0 28 Q-2 2 -20 0 Q-2 -2 0 -28Z" />
        </defs>
        <circle cx="269" cy="178" r="166" fill="var(--spot)" />
        <circle cx="280" cy="198" r="147" fill="url(#dots)" opacity=".55" />
        <path d="M93 312C137 234 46 199 25 258S118 366 163 277" stroke="#1c1917" strokeWidth="12" fill="none" />
        <path d="M93 312C137 234 46 199 25 258S118 366 163 277" stroke="var(--ticket)" strokeWidth="6" fill="none" />
        <g transform="translate(241 123) rotate(27)" stroke="#1c1917" strokeWidth="6" strokeLinejoin="round">
            <path d="M-12 174V87H12V174Z" fill="#fffaee"/>
            <rect x="-20" y="84" width="40" height="47" rx="6" fill="var(--ticket)" />
            <path d="M-77 -5V32Q-77 100 0 100T77 32V-5H61V32Q61 83 0 83T-61 32V-5Z" fill="#fff8e6" />
            <circle r="13" cx="-71" fill="var(--ticket)" /><circle r="13" cx="71" fill="var(--ticket)" />
            <rect x="-58" y="-93" width="116" height="160" rx="49" fill="var(--ticket)" />
            <rect x="-48" y="-83" width="96" height="140" rx="39" fill="#fff8e6" strokeWidth="3" />
            <path d="M-8 -82Q-44 -78 -46 -44V22Q-44 51 -8 56Z" fill="var(--ticket)" stroke="none" />
            <g strokeLinecap="round" strokeWidth="9">
                {[-56, -39, -22, -5, 12, 29].map((y, i) =>
                    <path key={y} d={`M${i === 0 || i === 5 ? -36 : -43} ${y}H-12M12 ${y}H${i === 0 || i === 5 ? 36 : 43}`} />)}
            </g>
            <path d="M0 -76V50" fill="none" strokeWidth="4"/>
        </g>
        <g fill="var(--ticket)">
            <use href="#glint" transform="translate(89 101) scale(1.35)" />
            <use href="#glint" transform="translate(378 40) scale(.68)" />
        </g>
        <g fill="#fff8e6">
            <use href="#glint" transform="translate(141 55) scale(.62)" />
            <use href="#glint" transform="translate(352 224) scale(1.1)" />
        </g>
        <path d="M139 143L95 157M152 165L124 189M377 109L403 101M373 131L409 135" stroke="var(--on-stage)" strokeWidth="6" strokeLinecap="round"/>
    </svg>;
}

export function Mast({ config, ready }) {
    const { title, society, signupsOpen, signupsPaused, showLogo } = config;
    const logo = showLogo ?? society === defaults.society;
    return <header className="mast">
        {logo && <img src="/logo.png" alt="Music Society" />}
        <div><small>{society}</small><h1>{title}</h1></div>
        <span className="door" data-open={ready && signupsOpen && !signupsPaused}>
            {!ready ? 'Connecting…' : signupsPaused ? 'Signups paused' : signupsOpen ? 'Signups open' : 'Signups closed'}
        </span>
    </header>;
}

export function Stage({ playing, state, artwork = true }) {
    return <section className="stage" aria-label="On stage" aria-live="polite">
        <div className="stage-copy">
            <span className="stage-kicker"><AudioLines size={20} /> On stage</span>
            <h2 className={playing?.song?.length > 32 ? 'long-title' : ''}>{playing?.song || state || 'Between acts'}</h2>
            {playing
                ? <p><strong>{playing.singerName}</strong><span> · </span>{playing.artist}</p>
                : !state && <p>Watch here for the next performer.</p>}
        </div>
        {artwork && <Microphone />}
    </section>;
}
