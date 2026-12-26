import { usePasswordGate } from '../staffPassword';

export function useStaffSession() {
    const { unlocked, login, logout } = usePasswordGate();
    return { user: unlocked, role: unlocked ? 'host' : null, login, logout };
}
