import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';

const firebaseConfig = {
    apiKey: 'AIzaSyAeVReucq5leR9BYd8-IFMp9F71SWa-ACw',
    authDomain: 'sip-n-sing-app.firebaseapp.com',
    projectId: 'sip-n-sing-app',
    storageBucket: 'sip-n-sing-app.firebasestorage.app',
    messagingSenderId: '511820821556',
    appId: '1:511820821556:web:0aaf96988e925fbd620661',
    measurementId: 'G-MG7JK5WPZC',
};
export const emulator =
    import.meta.env.DEV &&
    import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true' &&
    ['127.0.0.1', 'localhost'].includes(location.hostname);
const app = initializeApp(
    emulator ? { ...firebaseConfig, projectId: 'demo-sip-n-sing', apiKey: 'demo-key' } : firebaseConfig,
);
export const db = getFirestore(app);
if (emulator) connectFirestoreEmulator(db, '127.0.0.1', 8187);
