import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowLeft, LogOut } from 'lucide-react';
import { pinEnabled, useStaffSession } from '../staffSession';

export default function StaffGate({ hostOnly = false, children }) {
    const { user, role, loading, login, logout, error: authError } = useStaffSession();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const { pathname } = useLocation();
    const title = { '/admin': 'Registration', '/marketing': 'Emcee & social', '/tech': 'Front of house' }[pathname];
    const allowed = role === 'host' || (!hostOnly && role === 'marketing');
    async function authenticate(pin) {
        if (busy) return;
        setError('');
        setBusy(true);
        try {
            if (user) await logout();
            else await login(pin);
        } catch {
            setError(user ? 'Sign out failed. Please try again.' : pin !== undefined
                ? 'Check the PIN and your connection, then try again.'
                : 'Google sign-in failed. Allow pop-ups and try again.');
        } finally {
            setBusy(false);
        }
    }
    return (
        <div className="desk">
            <main className="desk-shell">
                <nav className="desk-nav" aria-label="Staff desks">
                    <Link to="/"><ArrowLeft size={16} /> Public lineup</Link>
                    {role === 'host' && <>
                        <NavLink to="/admin">Registration</NavLink>
                        <NavLink to="/tech">Tech</NavLink>
                        <NavLink to="/marketing">Emcee &amp; social</NavLink>
                    </>}
                    {user && <button disabled={busy} onClick={() => authenticate()}><LogOut size={16} /> Sign out</button>}
                </nav>
                {(error || authError) && <p role="alert">{error || authError}</p>}
                {allowed ? children : (
                    <section className="desk-panel signin">
                        <small>Staff access</small>
                        <h1>{title}</h1>
                        {loading ? <p role="status">Checking access…</p> : user ? (
                            <>
                                <p>This account doesn’t have access to this desk. Sign out to switch accounts.</p>
                                {role === 'marketing' && <Link to="/marketing">Go to Emcee &amp; social</Link>}
                            </>
                        ) : <>
                            {!import.meta.env.SIP_DEMO && <button className="primary" disabled={busy} onClick={() => authenticate()}>
                                Sign in with Google
                            </button>}
                            {pinEnabled && <form className="form-stack" onSubmit={(e) => {
                                e.preventDefault();
                                authenticate(new FormData(e.currentTarget).get('pin'));
                            }}>
                                <label>{import.meta.env.SIP_DEMO ? 'Preview PIN · 2468' : 'Shared staff PIN'}
                                    <input name="pin" type="password" required autoComplete="current-password" />
                                </label>
                                <button className="primary" disabled={busy}>Unlock desk</button>
                            </form>}
                        </>}
                    </section>
                )}
            </main>
        </div>
    );
}
