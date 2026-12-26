// How a hit is graded. Kept apart from the engine so the feel of the game can be tuned in one place.

/**
 * Called once for every note the player hits.
 *   offMs - how far off the beat the hit was, in ms. Negative is early, positive is late.
 *   winMs - the edge of the hit window (120 relaxed, 90 standard, 60 tight). |offMs| never exceeds it.
 * Return { name, bonus }:
 *   name  - word flashed over the road and counted on the results screen ('' shows nothing)
 *   bonus - multiplies the note's points (1 = the original scoring)
 */
export function gradeHit(offMs, winMs) {
  // TODO(human): grade the hit by how close it was. Until then every hit counts the same.
  return { name: '', bonus: 1 };
}

/** Five stars like a film review, from the share of notes hit (0 to 1). */
export const starsFor = p => p >= .98 ? 5 : p >= .9 ? 4 : p >= .75 ? 3 : p >= .55 ? 2 : p > 0 ? 1 : 0;

/** The verdict in big striped letters on the results screen. */
export const verdict = p => p === 1 ? 'FLAWLESS' : p >= .95 ? 'SOLD OUT' : p >= .85 ? 'ENCORE' : p >= .65 ? 'MATINEE' : 'TAKE TWO';
