import { useEffect, useState } from 'react';
import {
    getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithEmailAndPassword,
    signInWithPopup, signOut, connectAuthEmulator,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, emulator } from './firebase';

const auth = getAuth(db.app);
if (emulator) connectAuthEmulator(auth, 'http://127.0.0.1:9197', { disableWarnings: true });
const account = import.meta.env.VITE_STAFF_EMAIL?.trim();
export const pinEnabled = Boolean(account);

export function useStaffSession() {
    const [session, setSession] = useState({ loading: true });
    useEffect(() => {
        let stopRole;
        let disposed = false;
        const stopAuth = onAuthStateChanged(auth, async (user) => {
            stopRole?.();
            if (!user) {
                setSession({});
                return;
            }
            setSession({ loading: true, user });
            try {
                const provider = (await user.getIdTokenResult()).signInProvider;
                if (disposed || auth.currentUser !== user) return;
                const ref = provider === 'password'
                    ? doc(db, 'staffByUid', user.uid)
                    : user.emailVerified && user.email && doc(db, 'staff', user.email);
                if (!ref) return setSession({ user });
                stopRole = onSnapshot(ref,
                    (snapshot) => setSession({ user, role: snapshot.data()?.role }),
                    () => setSession({ user, error: 'Could not check access. Check your connection and try again.' }),
                );
            } catch {
                if (!disposed && auth.currentUser === user)
                    setSession({ user, error: 'Could not check sign-in. Reconnect and try again.' });
            }
        });
        return () => {
            disposed = true;
            stopRole?.();
            stopAuth();
        };
    }, []);
    return {
        ...session,
        login: (pin) => pin === undefined
            ? signInWithPopup(auth, new GoogleAuthProvider())
            : signInWithEmailAndPassword(auth, account, pin),
        logout: () => signOut(auth),
    };
}
