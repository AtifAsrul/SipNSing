export default function Brand({ title = 'Sip n Sing' }) {
    return <span className="brand">
        {title === 'Sip n Sing' ? <>Sip <i>n</i> Sing</> : title}
    </span>;
}
