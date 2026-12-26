import { useId } from 'react';
import { Info } from 'lucide-react';

export default function Hint({ label, children }) {
    const id = useId();
    return <span className="hint">
        <button type="button" aria-label={label} popoverTarget={id}><Info size={17} /></button>
        <span id={id} popover="auto" className="hint-body">
            <strong>{label}</strong>{children}
            <button type="button" popoverTarget={id} popoverTargetAction="hide">Got it</button>
        </span>
    </span>;
}
