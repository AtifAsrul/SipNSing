import { Link } from 'react-router-dom';
import { resetDemo } from './demo/firestore';

export default function PreviewBar() {
    async function reset() {
        if (confirm('Restore the sample lineup? This clears your rehearsal on this browser.')) {
            await resetDemo();
            location.reload();
        }
    }
    return <div className="preview-bar">
        <strong>Preview · this browser only</strong>
        <Link to="/admin">Staff PIN 2468</Link>
        <button onClick={reset}>Reset demo</button>
    </div>;
}
