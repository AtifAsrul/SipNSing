export const themes = {
    default: { name: 'Studio', paper: '#101013', stage: '#101013', ticket: '#c2afff', spot: '#c2afff' },
    midnight: { name: 'Midnight', paper: '#101521', stage: '#151e33', ticket: '#bfdbff', spot: '#89b9f6' },
    acoustic: { name: 'Acoustic', paper: '#f8f5ed', stage: '#f8f5ed', ticket: '#224f42', spot: '#1a6553' },
    orange: { name: 'Amber', paper: '#1e1916', stage: '#1e1916', ticket: '#ffba79', spot: '#ffac64' },
    christmas: { name: 'Holiday', paper: '#fcfaf6', stage: '#44232c', ticket: '#81374c', spot: '#ffdac9' },
};
export const colorNames = { paper: 'Page', stage: 'Stage', ticket: 'Request button', spot: 'Live indicator' };
export function palette(config) {
    const colors = themes[config.theme] || themes.default;
    return Object.fromEntries(Object.keys(colorNames).map((key) => {
        const hex = config.colors?.[key];
        return [key, /^#[\da-f]{6}$/i.test(hex) ? hex : colors[key]];
    }));
}
// Use the higher-contrast foreground for each editable surface.
export function foreground(hex) {
    const [r, g, b] = hex.slice(1).match(/../g).map((channel) => {
        const c = parseInt(channel, 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#ffffff';
}
export function themeVars(config) {
    const { paper, stage, ticket, spot } = palette(config);
    const ink = foreground(paper);
    return {
        colorScheme: ink === '#000000' ? 'light' : 'dark',
        '--paper': paper, '--ink': ink, '--stage': stage, '--on-stage': foreground(stage),
        '--ticket': ticket, '--on-ticket': foreground(ticket), '--spot': spot,
    };
}
export function waitLabel(index, playing, minutes = 5) {
    if (!minutes) return index === 0 ? 'Next' : '';
    const wait = (index + Number(Boolean(playing))) * minutes;
    return wait ? '~' + wait + ' min' : 'Next up';
}
