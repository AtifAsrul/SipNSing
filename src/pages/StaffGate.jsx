import { useEffect, useState } from 'react';
import {
    getAuth,
    GoogleAuthProvider,
    onAuthStateChanged,
    signInWithPopup,
    signOut,
    connectAuthEmulator,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, emulator } from '../firebase';

const auth = getAuth(db.app);
if (emulator) connectAuthEmulator(auth, 'http://127.0.0.1:9197', { disableWarnings: true });
export default function StaffGate({ hostOnly = false, children }) {
    const [session, setSession] = useState({ loading: true });
    const [error, setError] = useState('');
    useEffect(() => {
        let stopRole;
        const stopAuth = onAuthStateChanged(auth, (user) => {
            stopRole?.();
            if (!user?.emailVerified) {
                setSession({ user });
                return;
            }
            setSession({ loading: true, user });
            stopRole = onSnapshot(
                doc(db, 'staff', user.email),
                (snapshot) => {
                    setSession({ user, role: snapshot.data()?.role });
                },
                () => setSession({ user, role: null }),
            );
        });
        return () => {
            stopRole?.();
            stopAuth();
        };
    }, []);
    const allowed = session.role === 'host' || (!hostOnly && session.role === 'marketing');
    async function authenticate() {
        setError('');
        try {
            if (session.user) await signOut(auth);
            else await signInWithPopup(auth, new GoogleAuthProvider());
        } catch {
            setError('Sign-in could not finish. Allow pop-ups and try again.');
        }
    }
    return (
        <div className="desk">
            <main className="desk-shell">
                <nav className="toolbar">
                    <a href="/">Public lineup</a>
                    {session.role === 'host' && (
                        <>
                            <a href="/admin">Host desk</a>
                            <a href="/marketing">Marketing</a>
                        </>
                    )}
                    {session.user && <button onClick={authenticate}>Sign out</button>}
                </nav>
                {allowed ? (
                    children
                ) : (
                    <section className="desk-panel">
                        <h1>{hostOnly ? 'Host desk' : 'Marketing desk'}</h1>
                        {session.loading ? (
                            <p role="status">Checking staff access…</p>
                        ) : session.user ? (
                            <p>This account needs an assigned staff role. Sign out to switch accounts.</p>
                        ) : (
                            <button className="primary" onClick={authenticate}>
                                Sign in with Google
                            </button>
                        )}
                    </section>
                )}
                {error && <p role="alert">{error}</p>}
            </main>
        </div>
    );
}
