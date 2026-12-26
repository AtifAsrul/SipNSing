import { resetDemo } from './demo/firestore';

export default function PreviewBar() {
    async function reset() {
        if (confirm('Restore the sample lineup? This clears the rehearsal in this browser.')) {
            await resetDemo();
            location.reload();
        }
    }
    return <aside className="preview-bar" aria-label="Rehearsal settings">
        <span>Preview · Saved in this browser only</span>
        <button onClick={reset}>Reset demo</button>
    </aside>;
}
