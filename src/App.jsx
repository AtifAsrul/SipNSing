import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import PublicView from './pages/PublicView';

const StaffGate = lazy(() => import('./pages/StaffGate'));
const HostDesk = lazy(() => import('./pages/AdminDashboard'));
const Marketing = lazy(() => import('./pages/MarketingView'));

export default function App() {
    return (
        <BrowserRouter>
            <Suspense
                fallback={
                    <main className="desk">
                        <p className="desk-shell" role="status">
                            Opening desk…
                        </p>
                    </main>
                }
            >
                <Routes>
                    <Route path="/" element={<PublicView />} />
                    <Route
                        path="/admin"
                        element={
                            <StaffGate hostOnly>
                                <HostDesk />
                            </StaffGate>
                        }
                    />
                    <Route
                        path="/marketing"
                        element={
                            <StaffGate>
                                <Marketing />
                            </StaffGate>
                        }
                    />
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </Suspense>
        </BrowserRouter>
    );
}
