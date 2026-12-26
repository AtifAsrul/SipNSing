import { useEffect, useState } from 'react';
import {
    connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged,
    signInWithEmailAndPassword, signInWithPopup, signOut,
} from 'firebase/auth';
import { doc, getDocFromServer, onSnapshot } from 'firebase/firestore';
import { db, emulator } from './firebase';
import { usePasswordGate } from './staffPassword';

const auth = getAuth(db.app);
if (emulator) connectAuthEmulator(auth, 'http://127.0.0.1:9197', { disableWarnings: true });
const account = import.meta.env.VITE_STAFF_EMAIL?.trim();

export function useStaffSession() {
    const gate = usePasswordGate();
    const [session, setSession] = useState({ loading: true });
    const enabled = Boolean(account || gate.unlocked);

    useEffect(() => {
        if (!enabled) return;
        let stopRole;
        let version = 0;
        const stopAuth = onAuthStateChanged(auth, async (user) => {
            const id = ++version;
            stopRole?.();
            if (!user && account) {
                setSession({});
                return;
            }
            setSession({ loading: true });
            try {
                if (!user) {
                    // Check a staff-only path before opening a legacy session.
                    // Never relax database rules or show an empty desk on denial.
                    await getDocFromServer(doc(db, 'events', 'original'));
                    if (version === id) setSession({ user: true, role: 'host' });
                    return;
                }
                const provider = (await user.getIdTokenResult()).signInProvider;
                if (version !== id) return;
                const ref = provider === 'password'
                    ? doc(db, 'staffByUid', user.uid)
                    : user.emailVerified && user.email && doc(db, 'staff', user.email);
                if (!ref) return setSession({ user });
                stopRole = onSnapshot(ref,
                    (snapshot) => setSession({ user, role: snapshot.data()?.role }),
                    () => setSession({ user, error: 'Couldn’t verify your staff role. Reconnect and try again.' }),
                );
            } catch (error) {
                if (version !== id) return;
                const protectedDesk = !user && error.code === 'permission-denied';
                setSession({
                    user: true,
                    protectedDesk,
                    error: protectedDesk
                        ? 'Password accepted. This database also requires a staff account.'
                        : 'Couldn’t check staff access. Check your connection and reload.',
                });
            }
        });
        return () => {
            version++;
            stopRole?.();
            stopAuth();
        };
    }, [enabled]);

    return {
        ...(enabled ? session : {}),
        login: account ? (password) => signInWithEmailAndPassword(auth, account, password) : gate.login,
        authorize: () => signInWithPopup(auth, new GoogleAuthProvider()),
        async logout() {
            if (auth.currentUser) await signOut(auth);
            gate.logout();
            setSession(account ? {} : { loading: true });
        },
    };
}
