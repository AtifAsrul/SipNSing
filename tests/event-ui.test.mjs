import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanHandles, performanceLabel, supportsStyle, trackLabel, youtubeLink } from '../src/queue.js';
import { foreground, palette, themes, themeVars, waitLabel } from '../src/theme.js';
import { matchesStaffPassword } from '../src/staffPassword.js';

test('The built-in desk password rejects blanks, sample input and the retired demo PIN', async () => {
    for (const password of ['', 'test', '2468']) {
        assert.equal(await matchesStaffPassword(password), false);
    }
});

test('Stage choices follow the equipment available for this event', () => {
    const choices = ['backing', 'acoustic', 'band'];
    for (const [mode, count] of [['karaoke', 1], ['acoustic', 2], ['all', 3]]) {
        assert.deepEqual(choices.filter((style) => supportsStyle(mode, style)), choices.slice(0, count));
    }
    assert.equal(supportsStyle('all', 'other'), false);
    const band = { performanceStyle: 'band', backingTrack: 'none' };
    assert.equal(performanceLabel(band), 'Full band');
    assert.equal(trackLabel(band), 'No backing track');
    assert.match(performanceLabel({ backingTrack: 'none' }), /Acoustic/);
});

test('Wait estimates include the current song and can be hidden', () => {
    assert.equal(waitLabel(0, null), 'Next up');
    assert.equal(waitLabel(1, null), '~5 min');
    assert.equal(waitLabel(2, {}, 4), '~12 min');
    assert.equal(waitLabel(0, {}, 0), 'Next');
    assert.equal(waitLabel(2, {}, 0), '');
});

test('Custom colours use per-surface contrast and reject invalid CSS', () => {
    const config = { theme: 'orange', colors: { stage: '#ffffff', ticket: '#000000', paper: 'transparent' } };
    assert.equal(palette(config).paper, themes.orange.paper);
    const vars = themeVars(config);
    assert.equal(vars['--on-stage'], '#000000');
    assert.equal(vars['--on-ticket'], '#ffffff');
    assert.equal(vars.colorScheme, 'dark');
    assert.equal(themeVars({ theme: 'acoustic' }).colorScheme, 'light');
    assert.equal(foreground('#ffcf55'), '#000000');
    assert.equal(foreground('#211f1d'), '#ffffff');
    assert.deepEqual(palette({ theme: 'missing' }), palette({}));
});

test('Multiple tags stay readable and links cannot redirect to another website', () => {
    assert.equal(cleanHandles('Duo, @duo; @Kai @KAI'), '@Duo @Kai');
    for (const value of ['https://youtube.com/redirect?q=test', 'https://youtube.com.evil.test/v',
        'https://user:pwd@youtube.com/watch?v=video', 'http://youtu.be/video', 'https://youtu.be/']) {
        assert.equal(youtubeLink(value), '');
    }
    const valid = 'https://youtu.be/abc123?t=10';
    assert.equal(youtubeLink(valid), valid);
});
