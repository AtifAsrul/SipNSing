import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareRequests, getNextQueueOrder, moveInQueue, getYoutubeSearchUrl, normalizeTrackUrl, isAcousticRequest, cleanHandles, youtubeLink } from '../src/queue.js';

const legacy = (id, seconds, nanoseconds = 0) => ({ id, createdAt: { seconds, nanoseconds } });
const ids = queue => [...queue].sort(compareRequests).map(request => request.id);

test('no-track values never become links and acoustic performances can have a track', () => {
    for (const value of [undefined, null, '', 'none', ' NONE ']) {
        assert.equal(normalizeTrackUrl(value), '');
    }
    assert.equal(normalizeTrackUrl(' https://youtu.be/example '), 'https://youtu.be/example');
    assert.equal(isAcousticRequest({ backingTrack: 'none' }), true);
    assert.equal(isAcousticRequest({ performanceStyle: 'acoustic', backingTrack: 'karaoke' }), true);
    assert.equal(isAcousticRequest({ performanceStyle: 'acoustic', backingTrack: 'original' }), true);
    assert.equal(isAcousticRequest({ backingTrack: 'karaoke' }), false);
});

test('existing requests retain submission order, including timestamps within one second', () => {
    const queue = [legacy('later', 10, 500000000), legacy('first', 9), legacy('earlier', 10, 100000000)];
    assert.deepEqual(ids(queue), ['first', 'earlier', 'later']);
    assert.deepEqual(ids([legacy('b', 10), legacy('a', 10)]), ['a', 'b']);
});

test('approving an old pending request appends it after the current queue', () => {
    const queue = [legacy('first', 20), legacy('second', 30)];
    const approved = { ...legacy('old-request', 1), queueOrder: getNextQueueOrder(queue) };
    assert.deepEqual(ids([...queue, approved]), ['first', 'second', 'old-request']);
    assert.equal(getNextQueueOrder([]), 1);
});

test('moving up and down persists a shared order and later approvals stay at the end', () => {
    const original = [legacy('a', 10), legacy('b', 20), legacy('c', 30)];
    const movedUp = moveInQueue(original, 'c', -1);
    assert.deepEqual(movedUp.map(request => request.id), ['a', 'c', 'b']);
    assert.deepEqual(original.map(request => request.id), ['a', 'b', 'c']);

    // Match the queueOrder values saved in the atomic Firestore batch.
    const saved = movedUp.map((request, index) => ({ ...request, queueOrder: index + 1 }));
    assert.deepEqual(ids([...saved].reverse()), ['a', 'c', 'b']);
    const approved = { ...legacy('old-pending', 1), queueOrder: getNextQueueOrder(saved) };
    assert.deepEqual(ids([...saved, approved]), ['a', 'c', 'b', 'old-pending']);
    assert.deepEqual(moveInQueue(saved, 'a', 1).map(request => request.id), ['c', 'a', 'b']);
});

test('reordering handles identical legacy timestamps and queue boundaries', () => {
    const queue = [legacy('a', 10), legacy('b', 10)];
    assert.deepEqual(moveInQueue(queue, 'b', -1).map(request => request.id), ['b', 'a']);
    assert.equal(moveInQueue(queue, 'a', -1), null);
    assert.equal(moveInQueue(queue, 'b', 1), null);
    assert.equal(moveInQueue(queue, 'missing', 1), null);
    assert.equal(moveInQueue([], 'missing', -1), null);
});

test('YouTube search respects original, karaoke and legacy track choices and encodes titles', () => {
    const request = { song: 'Song & Me', artist: 'An Artist' };
    const search = backingTrack => new URL(getYoutubeSearchUrl({ ...request, backingTrack })).searchParams.get('search_query');
    assert.equal(search('original'), 'Song & Me An Artist');
    assert.equal(search('karaoke'), 'Song & Me An Artist karaoke');
    assert.equal(search(undefined), 'Song & Me An Artist karaoke');
    assert.equal(search('none'), 'Song & Me An Artist');
});
test('manual ordering can swap equal legacy timestamps', () => {
    const first = { ...legacy('a', 5), orderTie:'b' };
    const second = { ...legacy('b', 5), orderTie:'a' };
    assert.deepEqual(ids([first,second]), ['b','a']);
});

test('marketing handles and track links accept legacy input', () => {
    assert.equal(cleanHandles('mira, @@jo @mira'), '@mira @jo');
    assert.equal(youtubeLink('none'), '');
    assert.equal(youtubeLink('https://example.org/watch'), '');
    assert.equal(youtubeLink('https://music.youtube.com/watch?v=test'), 'https://music.youtube.com/watch?v=test');
});
