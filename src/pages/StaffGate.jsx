import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Eye, EyeOff, LogOut } from 'lucide-react';
import { useStaffSession } from '../staffSession';
import Brand from './Brand';
import './desk.css';

const desks = {
    '/admin': 'Registration',
    '/tech': 'Tech',
    '/marketing': 'Emcee & social',
};

export default function StaffGate({ hostOnly = false, children }) {
    const session = useStaffSession();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [show, setShow] = useState(false);
    const { pathname } = useLocation();
    const deskName = desks[pathname.toLowerCase().replace(/\/+$/, '')];
    const allowed = session.role === 'host' || (!hostOnly && session.role === 'marketing');

    async function attempt(action) {
        if (busy) return;
        setError('');
        setBusy(true);
        try {
            await action();
            setShow(false);
        } catch (err) {
            setError(err.code ? 'Couldn’t sign in. Check your password and connection.' : err.message);
        } finally {
            setBusy(false);
        }
    }
    return <div className="desk">
        <div className="desk-shell">
            <header className="staff-header">
                <Link to="/" aria-label="Sip n Sing public lineup"><Brand /></Link>
                {allowed && <nav aria-label="Staff desks">
                    {Object.entries(desks).filter(([to]) => session.role === 'host' || to === '/marketing')
                        .map(([to, label]) => <NavLink to={to} key={to}>{label}</NavLink>)}
                </nav>}
                {session.user ? <button className="logout" disabled={busy} onClick={() => attempt(session.logout)}>
                    <LogOut size={16} /> Sign out
                </button> : <Link className="back-to-show" to="/"><ArrowLeft size={16} /> Public lineup</Link>}
            </header>
            <main>
                {allowed ? <>{error && <p role="alert">{error}</p>}{children}</> :
                    <section className="staff-entry">
                        <span className="eyebrow">Staff access</span>
                        <h1>{deskName}</h1>
                        {session.loading ? <p role="status">Checking access…</p> : session.user ? <>
                            <p>{session.error || 'This account hasn’t been assigned to this desk.'}</p>
                            {session.protectedDesk && <button className="primary" disabled={busy}
                                onClick={() => attempt(session.authorize)}>Continue with Google</button>}
                            {session.role === 'marketing' && <Link to="/marketing">Open Emcee &amp; social →</Link>}
                        </> : <form className="form-stack" onSubmit={(e) => {
                            e.preventDefault();
                            const password = new FormData(e.currentTarget).get('password');
                            attempt(() => session.login(password));
                        }}>
                            <label htmlFor="staff-password">Staff password</label>
                            <div className="password-field">
                                <input id="staff-password" name="password" type={show ? 'text' : 'password'}
                                    required autoComplete="current-password" aria-invalid={!!error}
                                    onChange={() => error && setError('')} />
                                <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>
                                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                            <button className="primary" disabled={busy}>{busy ? 'Checking…' : 'Unlock desk'} <ArrowRight size={17} /></button>
                        </form>}
                        {error && <p role="alert">{error}</p>}
                    </section>}
            </main>
        </div>
    </div>;
}
