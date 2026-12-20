import { describe, it, expect } from 'vitest'
import { suggest, suggestFromRelated, relatedPerformance, siblingIds, lastPerformance, personalRecord, isNewRecord, exerciseHistory, formatSets } from './progression'
import { buildPlan, nextRoutine, getBlock, getBlockWeek, ROUTINES, WARMUP_POOL, CORE_POOL, pickVariant, rotatePref } from '../constants/program'
import { activePrefs, DISLIKE_DAYS } from './preferences'
import { EXERCISE_BY_ID, EXERCISES } from '../constants/exercises'

const W = { id: 'w', kind: 'weight', inc: 1, start: 4, repMin: 8, repMax: 12 }
const R = { id: 'r', kind: 'reps', repMin: 6, repMax: 15 }
const T = { id: 't', kind: 'time', seconds: 20 }
const last = (sets, effort = 'passe') => ({ sets, effort })

describe('suggest (weight)', () => {
  it('starts light with no history', () => {
    expect(suggest(W, null)).toMatchObject({ weight: 4, reps: 8 })
  })
  it('adds a rep when not all sets reached repMax', () => {
    expect(suggest(W, last([{ reps: 10, weight_kg: 5 }, { reps: 9, weight_kg: 5 }]))).toMatchObject({ weight: 5, reps: 10 })
  })
  it('adds weight and resets reps when all sets hit repMax', () => {
    expect(suggest(W, last([{ reps: 12, weight_kg: 5 }, { reps: 12, weight_kg: 5 }]))).toMatchObject({ weight: 6, reps: 8 })
  })
  it('holds when it felt heavy', () => {
    expect(suggest(W, last([{ reps: 12, weight_kg: 5 }, { reps: 12, weight_kg: 5 }], 'tungt'))).toMatchObject({ weight: 5, reps: 12 })
  })
  it('drops weight when heavy and below rep range', () => {
    expect(suggest(W, last([{ reps: 6, weight_kg: 5 }], 'tungt'))).toMatchObject({ weight: 4, reps: 8 })
  })
  it('never suggests below 1 kg', () => {
    expect(suggest(W, last([{ reps: 5, weight_kg: 1 }], 'tungt')).weight).toBe(1)
  })
  it('handles numeric strings from the database', () => {
    expect(suggest(W, last([{ reps: 12, weight_kg: '5.5' }])).weight).toBe(6.5)
  })
})

describe('suggest (reps/time)', () => {
  it('bodyweight reps +1', () => {
    expect(suggest(R, last([{ reps: 8 }, { reps: 7 }])).reps).toBe(8)
  })
  it('bodyweight holds when heavy', () => {
    expect(suggest(R, last([{ reps: 8 }], 'tungt')).reps).toBe(8)
  })
  it('time +5 seconds, capped at 90', () => {
    expect(suggest(T, null).seconds).toBe(20)
    expect(suggest(T, last([{ seconds: 30 }])).seconds).toBe(35)
    expect(suggest(T, last([{ seconds: 90 }])).seconds).toBe(90)
  })
})

describe('history helpers', () => {
  const sessions = [
    { id: 's1', started_at: '2026-11-01T10:00:00Z', date: '2026-11-01' },
    { id: 's2', started_at: '2026-11-03T10:00:00Z', date: '2026-11-03' },
    { id: 's3', started_at: '2026-11-05T10:00:00Z', date: '2026-11-05' },
  ]
  const sets = [
    { id: 'a', session_id: 's1', exercise_id: 'w', set_no: 1, reps: 10, weight_kg: 4 },
    { id: 'b', session_id: 's2', exercise_id: 'w', set_no: 1, reps: 12, weight_kg: 5, effort: 'lett' },
    { id: 'c', session_id: 's2', exercise_id: 'w', set_no: 2, reps: 11, weight_kg: 5, effort: 'lett' },
    { id: 'd', session_id: 's3', exercise_id: 'other', set_no: 1, reps: 10, weight_kg: 3 },
  ]

  it('finds the last session containing the exercise', () => {
    const l = lastPerformance('w', sets, sessions)
    expect(l.session.id).toBe('s2')
    expect(l.sets.map(s => s.id)).toEqual(['b', 'c'])
    expect(l.effort).toBe('lett')
  })
  it('can exclude the current session', () => {
    expect(lastPerformance('w', sets, sessions, 's2').session.id).toBe('s1')
  })
  it('returns null with no history', () => {
    expect(lastPerformance('none', sets, sessions)).toBeNull()
  })
  it('builds history oldest first', () => {
    expect(exerciseHistory(W, sets, sessions).map(h => h.v)).toEqual([4, 5])
  })
  it('finds personal record and detects new ones', () => {
    expect(personalRecord(W, sets).id).toBe('b')
    expect(isNewRecord(W, { id: 'x', reps: 8, weight_kg: 6 }, sets)).toBe(true)
    expect(isNewRecord(W, { id: 'x', reps: 12, weight_kg: 5 }, sets)).toBe(false)
  })
  it('formats sets', () => {
    expect(formatSets(W, [{ reps: 10, weight_kg: 5.5 }, { reps: 9, weight_kg: 5.5 }])).toBe('2 × 10/9 · 5,5 kg')
  })
})

describe('program', () => {
  it('every referenced exercise exists in the catalog', () => {
    const ids = new Set(EXERCISES.map(e => e.id))
    for (const r of Object.values(ROUTINES)) for (const s of r.slots) for (const v of s.variants) expect(ids.has(v)).toBe(true)
    const p = buildPlan('A', 0, 0)
    for (const id of [...p.warmup, ...p.core.map(c => c.exerciseId)]) expect(EXERCISE_BY_ID[id]).toBeTruthy()
  })
  it('main exercises are dumbbell or bodyweight only', () => {
    for (const r of Object.values(ROUTINES)) for (const s of r.slots) for (const v of s.variants)
      expect(['weight', 'reps']).toContain(EXERCISE_BY_ID[v].kind)
  })
  it('alternates A and B', () => {
    expect(nextRoutine([])).toBe('A')
    expect(nextRoutine([{ routine: 'A', finished_at: 'x', started_at: '1' }])).toBe('B')
    expect(nextRoutine([{ routine: 'A', finished_at: 'x', started_at: '1' }, { routine: 'B', finished_at: 'x', started_at: '2' }])).toBe('A')
    expect(nextRoutine([{ routine: 'A', finished_at: null, started_at: '3' }, { routine: 'B', finished_at: 'x', started_at: '2' }])).toBe('A')
  })
  it('switches block every 4 weeks', () => {
    expect(getBlock('2026-11-01', '2026-11-28')).toBe(0)
    expect(getBlock('2026-11-01', '2026-11-29')).toBe(1)
    expect(getBlock('2026-11-01', '2026-12-27')).toBe(0)
    expect(getBlockWeek('2026-11-01', '2026-11-08')).toBe(2)
  })
  it('uses block variants and rotates warm-up and core', () => {
    expect(buildPlan('A', 0, 0).main[1].exerciseId).toBe('gulvpress')
    expect(buildPlan('A', 1, 0).main[1].exerciseId).toBe('hantelpress-benk')
    expect(buildPlan('A', 0, 0).core).not.toEqual(buildPlan('A', 0, 1).core)
    expect(buildPlan('A', 0, 0).warmup[0]).toBe('marsj')
  })
})

describe('safety', () => {
  it('core rotation has no plank-position exercises', async () => {
    const { CORE_POOL } = await import('../constants/program')
    for (const id of ['planke', 'sideplanke', 'pushups']) expect(CORE_POOL).not.toContain(id)
  })
})

describe('related variants (cross-learning)', () => {
  const sessions = [{ id: 's1', started_at: '2026-11-10T10:00:00Z' }, { id: 's2', started_at: '2026-11-20T10:00:00Z' }]
  const sets = [
    { id: 'a', session_id: 's1', exercise_id: 'gulvpress', set_no: 1, reps: 10, weight_kg: 6 },
    { id: 'b', session_id: 's2', exercise_id: 'gulvpress', set_no: 1, reps: 12, weight_kg: 8 },
    { id: 'c', session_id: 's2', exercise_id: 'gulvpress', set_no: 2, reps: 11, weight_kg: 8 },
  ]
  it('finds sibling variants from the same slot', () => {
    expect(siblingIds('hantelpress-benk')).toEqual(['gulvpress'])
    expect(siblingIds('dead-bug')).toEqual([])
  })
  it('uses the most recent sibling performance', () => {
    const r = relatedPerformance('hantelpress-benk', sets, sessions)
    expect(r.fromId).toBe('gulvpress')
    expect(r.session.id).toBe('s2')
  })
  it('returns null when no sibling has history', () => {
    expect(relatedPerformance('arnold-press', sets, sessions)).toBeNull()
    expect(relatedPerformance('dead-bug', sets, sessions)).toBeNull()
  })
  it('suggests one increment lighter at repMin', () => {
    const rel = relatedPerformance('hantelpress-benk', sets, sessions)
    const s = suggestFromRelated(EXERCISE_BY_ID['hantelpress-benk'], rel)
    expect(s.weight).toBe(7)
    expect(s.reps).toBe(8)
    expect(s.note).toMatch(/gulvpress/i)
  })
  it('every routine variant has a sibling that exists in the catalog', () => {
    for (const r of Object.values(ROUTINES)) for (const slot of r.slots) for (const v of slot.variants) {
      expect(EXERCISE_BY_ID[v]).toBeTruthy()
      expect(siblingIds(v).length).toBeGreaterThan(0)
    }
  })
})

describe('blood pressure safety', () => {
  const weights = EXERCISES.filter(e => e.kind === 'weight')
  it('no weighted exercise starts below 8 reps (no few reps with very heavy loads)', () => {
    for (const e of weights) expect(e.repMin).toBeGreaterThanOrEqual(8)
  })
  it('suggestions never go below 8 reps on weighted exercises', () => {
    for (const e of weights) {
      for (const effort of ['lett', 'passe', 'tungt']) for (const reps of [8, e.repMax]) {
        const last = { effort, sets: [{ reps, weight_kg: 10 }, { reps, weight_kg: 10 }] }
        expect(suggest(e, last).reps).toBeGreaterThanOrEqual(8)
      }
      const rel = suggestFromRelated(e, { fromId: e.id, sets: [{ reps: 8, weight_kg: 10 }] })
      expect(rel.reps).toBeGreaterThanOrEqual(8)
    }
  })
})

describe('exercise preferences', () => {
  const now = new Date('2026-12-20T12:00:00Z')
  it('dislikes expire, likes do not', () => {
    const rows = [
      { exercise_id: 'a', pref: 'dislike', updated_at: '2026-12-01T00:00:00Z' },
      { exercise_id: 'b', pref: 'dislike', updated_at: '2026-10-01T00:00:00Z' },
      { exercise_id: 'c', pref: 'like', updated_at: '2026-01-01T00:00:00Z' },
    ]
    expect(activePrefs(rows, now)).toEqual({ a: 'dislike', c: 'like' })
    expect(DISLIKE_DAYS).toBe(56)
  })
  it('picks the liked variant over the block default, and skips a disliked default', () => {
    const slot = ROUTINES.A.slots[1] // gulvpress / hantelpress-benk
    expect(pickVariant(slot, 0, {})).toBe('gulvpress')
    expect(pickVariant(slot, 0, { 'hantelpress-benk': 'like' })).toBe('hantelpress-benk')
    expect(pickVariant(slot, 0, { gulvpress: 'dislike' })).toBe('hantelpress-benk')
    expect(pickVariant(slot, 1, { gulvpress: 'like' })).toBe('gulvpress')
    expect(pickVariant(slot, 0, { gulvpress: 'dislike', 'hantelpress-benk': 'dislike' })).toBe('gulvpress')
  })
  it('leaves disliked core and warm-up out, with no repeats', () => {
    for (let n = 0; n < 14; n++) {
      const plan = buildPlan('A', 0, n, { 'dead-bug': 'dislike', 'tåhev': 'dislike' })
      expect(plan.core.map(c => c.exerciseId)).not.toContain('dead-bug')
      expect(plan.warmup).not.toContain('tåhev')
      expect(new Set(plan.core.map(c => c.exerciseId)).size).toBe(3)
      expect(new Set(plan.warmup).size).toBe(plan.warmup.length)
    }
  })
  it('liked core exercises come up more often', () => {
    const count = (prefs, id) => Array.from({ length: 28 }, (_, n) => rotatePref(CORE_POOL, n * 3, 3, prefs)).filter(p => p.includes(id)).length
    expect(count({ 'bird-dog': 'like' }, 'bird-dog')).toBeGreaterThan(count({}, 'bird-dog'))
  })
  it('still fills the plan if everything is disliked', () => {
    const all = Object.fromEntries(CORE_POOL.map(id => [id, 'dislike']))
    expect(rotatePref(CORE_POOL, 0, 3, all)).toHaveLength(3)
  })
  it('without preferences the plan is unchanged', () => {
    expect(buildPlan('B', 1, 5, {})).toEqual(buildPlan('B', 1, 5))
    expect(WARMUP_POOL.length).toBeGreaterThan(4)
  })
})
