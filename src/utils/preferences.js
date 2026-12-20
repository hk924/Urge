// Exercise preferences: 'like' = more of it, 'dislike' = take it out for a while.
// A dislike is a snooze, not a ban: it expires after DISLIKE_DAYS (two 4-week blocks).

export const DISLIKE_DAYS = 56

// rows: [{ exercise_id, pref, updated_at }] -> { [exerciseId]: 'like' | 'dislike' } (expired dislikes dropped)
export function activePrefs(rows, now = new Date()) {
  const out = {}
  for (const r of rows || []) {
    if (r.pref === "dislike") {
      const age = (now - new Date(r.updated_at)) / 86400000
      if (age >= DISLIKE_DAYS) continue
    }
    out[r.exercise_id] = r.pref
  }
  return out
}

// Days left on a dislike, for the UI
export function dislikeDaysLeft(row, now = new Date()) {
  return Math.max(0, Math.ceil(DISLIKE_DAYS - (now - new Date(row.updated_at)) / 86400000))
}
