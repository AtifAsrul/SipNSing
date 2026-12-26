export const themes = {
    default: { name: 'Soundcheck', paper: '#faf7ee', stage: '#211f1d', ticket: '#ffcf55', spot: '#f15c39' },
    midnight: { name: 'After hours', paper: '#13162a', stage: '#323660', ticket: '#ccf580', spot: '#ab9af9' },
    acoustic: { name: 'Unplugged', paper: '#f4eee0', stage: '#21483a', ticket: '#ecb9b3', spot: '#dc913b' },
    orange: { name: 'Spooky', paper: '#231c2c', stage: '#412a51', ticket: '#ffac57', spot: '#cc9ff5' },
    christmas: { name: 'Holiday', paper: '#fffaed', stage: '#741b29', ticket: '#b0e5ca', spot: '#e8995f' },
};
export const colorNames = { paper: 'Page', stage: 'Stage', ticket: 'Request ticket', spot: 'Artwork' };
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
    return {
        '--paper': paper, '--ink': foreground(paper), '--stage': stage, '--on-stage': foreground(stage),
        '--ticket': ticket, '--on-ticket': foreground(ticket), '--spot': spot,
    };
}
export function waitLabel(index, playing, minutes = 5) {
    if (!minutes) return index === 0 ? 'Next' : '';
    const wait = (index + Number(Boolean(playing))) * minutes;
    return wait ? '~' + wait + ' min' : 'Next up';
}
