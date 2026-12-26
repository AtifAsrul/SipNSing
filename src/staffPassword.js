import { useSyncExternalStore } from 'react';

// Same password as the original staff desk. A browser-side gate is only a
// convenience. It cannot grant access to protected Firestore documents.
const verifier = '5a4686113773949ce05b1c58e7e15b364122dce8deb4c3711a944ac6134891af';

export async function matchesStaffPassword(password) {
    if (!crypto.subtle) throw Error('Open the HTTPS site or localhost to unlock this desk.');
    const bytes = new TextEncoder().encode(password);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('') === verifier;
}

const key = import.meta.env?.SIP_DEMO ? 'sip.demo.adminAuth' : 'adminAuth';
let memory;

function read() {
    try { return memory ?? localStorage.getItem(key) === 'true'; }
    catch { return memory ?? false; }
}

function set(value) {
    try {
        if (value) localStorage.setItem(key, 'true');
        else localStorage.removeItem(key);
        memory = undefined;
    } catch {
        memory = value;
    }
    window.dispatchEvent(new Event('sip:staff'));
}

function subscribe(notify) {
    window.addEventListener('sip:staff', notify);
    window.addEventListener('storage', notify);
    return () => {
        window.removeEventListener('sip:staff', notify);
        window.removeEventListener('storage', notify);
    };
}

export function usePasswordGate() {
    const unlocked = useSyncExternalStore(subscribe, read);
    return {
        unlocked,
        async login(password) {
            if (!(await matchesStaffPassword(password))) throw Error('Incorrect password. Try again.');
            set(true);
        },
        logout: () => set(false),
    };
}
