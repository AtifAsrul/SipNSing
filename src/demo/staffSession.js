import { useState } from 'react';

export const pinEnabled = true;
export function useStaffSession() {
    const [role, setRole] = useState(() => sessionStorage.getItem('sip.demo.role'));
    async function login(pin) {
        if (pin !== '2468') throw Error('Use 2468 for this preview.');
        sessionStorage.setItem('sip.demo.role', 'host');
        setRole('host');
    }
    async function logout() {
        sessionStorage.removeItem('sip.demo.role');
        setRole(null);
    }
    return { role, user: !!role, login, logout };
}
