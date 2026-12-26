import { useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Copy, Download } from 'lucide-react';

export default function Share() {
    const url = new URL('/', location.origin).href;
    const qr = useRef(null);
    const [message, setMessage] = useState('');
    async function copy() {
        try {
            await navigator.clipboard.writeText(url);
            setMessage('Link copied.');
        } catch { setMessage('Select the address above to copy it.'); }
    }
    function download() {
        const link = document.createElement('a');
        link.download = 'song-requests.png';
        link.href = qr.current.toDataURL('image/png');
        link.click();
    }
    return <section className="desk-panel share-qr">
        <QRCodeCanvas ref={qr} value={url} size={768} marginSize={4} level="M" title="Scan to open the public lineup" />
        <div>
            <h2>Scan to request a song</h2>
            {import.meta.env.SIP_DEMO && <p>This preview uses separate sample data on each device.</p>}
            <a href={url}>{url}</a>
            <div className="actions">
                <button className="primary" onClick={copy}><Copy size={16} />Copy link</button>
                <button onClick={download}><Download size={16} />Save QR code</button>
            </div>
            <p role="status">{message}</p>
        </div>
    </section>;
}
