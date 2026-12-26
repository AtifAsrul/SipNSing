import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import PublicView from './pages/PublicView';
import './pages/show.css';

const StaffGate = lazy(() => import('./pages/StaffGate'));
const HostDesk = lazy(() => import('./pages/AdminDashboard'));
const Marketing = lazy(() => import('./pages/MarketingView'));
const Tech = lazy(() => import('./pages/TechView'));
const PreviewBar = import.meta.env.SIP_DEMO ? lazy(() => import('./PreviewBar')) : null;

export default function App() {
    return (
        <BrowserRouter>
            {PreviewBar && <Suspense><PreviewBar /></Suspense>}
            <Suspense fallback={<main className="desk"><p className="desk-shell" role="status">Opening desk…</p></main>}>
                <Routes>
                    <Route path="/" element={<PublicView />} />
                    <Route path="/admin" element={<StaffGate hostOnly><HostDesk /></StaffGate>} />
                    <Route path="/tech" element={<StaffGate hostOnly><Tech /></StaffGate>} />
                    <Route path="/marketing" element={<StaffGate><Marketing /></StaffGate>} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </Suspense>
        </BrowserRouter>
    );
}
