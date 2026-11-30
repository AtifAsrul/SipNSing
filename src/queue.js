// Older requests have no queueOrder; keep their existing submission order.
export const getQueueOrder = (request) => Number.isFinite(request.queueOrder)
    ? request.queueOrder
    : (request.createdAt?.seconds || 0) * 1000 + (request.createdAt?.nanoseconds || 0) / 1e6;

export const compareRequests = (a, b) => getQueueOrder(a) - getQueueOrder(b)
    || (a.id || '').localeCompare(b.id || '');

export const getNextQueueOrder = (queue) => Math.max(0, ...queue.map(getQueueOrder)) + 1;

// Support older requests that stored the literal word "none" as a URL.
export const normalizeTrackUrl = (value) => {
    const url = (value || '').trim();
    return url.toLowerCase() === 'none' ? '' : url;
};

export const isAcousticRequest = (request) => request.performanceStyle === 'acoustic'
    || request.backingTrack === 'none';

export const moveInQueue = (queue, id, direction) => {
    const reordered = [...queue].sort(compareRequests);
    const index = reordered.findIndex(request => request.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= reordered.length) return null;
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    return reordered;
};

export const getYoutubeSearchUrl = (request) => {
    const terms = [request.song, request.artist];
    if (!request.backingTrack || request.backingTrack === 'karaoke') terms.push('karaoke');
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(terms.join(' '))}`;
};
