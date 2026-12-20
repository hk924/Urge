import { useState, useEffect, useMemo, lazy, Suspense } from 'react'
import { supabase } from './lib/supabase'
import { DEF_TRIGGERS, DEF_MILESTONES, DEF_COST, ST } from './constants/data'
import { ba, mn, TL } from './constants/theme'
import { td, gmq } from './utils/helpers'
import { calcCurrentStreak, calcBestStreak } from './utils/streak'
import { useTraining } from './lib/useTraining'

import Auth from './components/Auth'
import Onboarding from './components/Onboarding'
import Home from './components/Home'
import ResistFlow from './components/ResistFlow'
import SmellFlow from './components/SmellFlow'

const Stats = lazy(() => import('./components/Stats'))
const Log = lazy(() => import('./components/Log'))
const Body = lazy(() => import('./components/Body'))
const Settings = lazy(() => import('./components/Settings'))
const Training = lazy(() => import('./components/Training'))
const WorkoutSession = lazy(() => import('./components/WorkoutSession'))

export default function App() {
  const [user, sU] = useState(null)
  const [authEmail, sAE] = useState("")
  const [authName, sAN] = useState("")
  const [authStep, sAS] = useState("email")
  const [otpCode, sOTP] = useState("")
  const [authMsg, sAM] = useState("")
  const [loading, sL] = useState(true)
  const [dataReady, sDR] = useState(false)
  const [profile, sP] = useState(null)
  const [sc, sSc] = useState("home")
  const [err, sErr] = useState("")
  const [res, sRes] = useState([])
  const [sml, sSml] = useState([])
  const [chk, sChk] = useState([])
  const [wgt, sWgt] = useState([])
  const [wko, sWko] = useState([])
  const [srf, sSrf] = useState(false)
  const [rs, sRs] = useState("trigger")
  const [st2, sSt2] = useState(null)
  const [rq2, sRq2] = useState("")
  const [cf, sCf] = useState(false)
  const [ssr, sSsr] = useState(false)
  const [ssf, sSsf] = useState(false)
  const [sm, sSm] = useState({ trigger: "", feeling: "", what: "", cost: "" })
  const [stl, sStl] = useState("")
  const [sel, sSel] = useState(null)
  const [bt, sBt] = useState("vekt")
  const [wf, sWf] = useState(false)
  const [wef, sWef] = useState(false)
  const [wi, sWi] = useState({ kg: "", fat: "", muscle: "" })
  const [woi, sWoi] = useState({ type: "", duration: "" })
  const [cd, sCd] = useState(td())
  const [sdp, sSdp] = useState(false)
  const [lq, sLq] = useState("")
  const [hq, sHq] = useState("")
  const [obStep, sOb] = useState("goals")
  const [selG, sSG] = useState([])
  const [selW, sSW] = useState([])
  const [cGoal, sCG] = useState("")
  const [showSet, sSS] = useState(false)
  const [setTab, sSetTab] = useState("goals")
  const [eG, sEG] = useState([])
  const [eW, sEW] = useState([])
  const [eC, sEC] = useState("")
  const [eT, sET] = useState([])
  const [nT, sNT] = useState("")
  const [eM, sEM] = useState([])
  const [nMA, sNMA] = useState("")
  const [nML, sNML] = useState("")
  const [eCost, sECost] = useState("")
  const [wthC, sWthC] = useState(false)
  const [wthS, sWthS] = useState(false)
  const [wthE, sWthE] = useState("")
  const [wthLoaded, sWthLoaded] = useState(false)
  const [bodyGoals, sBodyGoals] = useState(null)
  const [workoutId, sWorkoutId] = useState(null)
  const training = useTraining(user, sErr)

  const goals = profile?.goals || null
  const cfg = profile?.config || null
  const triggers = cfg?.triggers || DEF_TRIGGERS
  const milestones = cfg?.milestones || DEF_MILESTONES
  const smellCost = cfg?.cost || DEF_COST

  useEffect(() => {
    let mounted = true

    // Check localStorage for an existing session — if present, stay in loading
    // state and let onAuthStateChange handle restoration (even if token refresh
    // is slow on PWA cold-start).
    const hasStoredSession = !!window.localStorage.getItem('urge-auth')

    // Safety timeout: only show login if there's no stored session hint.
    // With a stored session we give Supabase up to 30s to refresh the token.
    const timeout = setTimeout(() => {
      if (mounted && loading) sL(false)
    }, hasStoredSession ? 30000 : 5000)

    // Register listener FIRST so we never miss the INITIAL_SESSION event
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (ev, session) => {
      if (!mounted) return
      if ((ev === "INITIAL_SESSION" || ev === "SIGNED_IN" || ev === "TOKEN_REFRESHED") && session?.user) {
        sU(session.user); sAS("email"); sOTP(""); sL(false)
        loadData(session.user.id)
      }
      if (ev === "INITIAL_SESSION" && !session) {
        sL(false)
      }
      if (ev === "SIGNED_OUT") { sU(null); sP(null); sDR(false); sRes([]); sSml([]); sChk([]); sWgt([]); sWko([]) }
    })

    // Clean up URL fragments from OAuth redirects
    if (window.location.hash?.includes("access_token")) window.history.replaceState(null, "", window.location.pathname)

    // Handle Withings OAuth redirect
    const urlParams = new URLSearchParams(window.location.search)
    const wthParam = urlParams.get("withings")
    if (wthParam) {
      window.history.replaceState(null, "", window.location.pathname)
      if (wthParam === "connected") { sWthC(true); sWthE("") }
      else if (wthParam === "error") { sWthE("Tilkobling til Withings feilet. Prøv igjen.") }
    }

    return () => { mounted = false; clearTimeout(timeout); subscription.unsubscribe() }
  }, [])

  async function loadData(uid) {
    try {
      const [pf, r, s, c, w, wo] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
        supabase.from("resists").select("id,user_id,trigger_type,date,logged_at,note").eq("user_id", uid).order("logged_at", { ascending: false }),
        supabase.from("smells").select("id,user_id,trigger_text,feeling,what,cost,date,logged_at,trigger_type").eq("user_id", uid).order("logged_at", { ascending: false }),
        supabase.from("checkins").select("id,user_id,mood,mood_id,date").eq("user_id", uid).order("date", { ascending: false }),
        supabase.from("weights").select("id,user_id,kg,fat,muscle,date,source").eq("user_id", uid).order("date", { ascending: false }),
        supabase.from("workouts").select("id,user_id,type,duration,date").eq("user_id", uid).order("date", { ascending: false }),
      ])
      if (pf.error) console.error("Profile err:", pf.error)
      if (pf.data) sP({ goals: pf.data.goals, config: pf.data.config }); else sP(null)
      sRes(r.data || []); sSml(s.data || []); sChk(c.data || []); sWgt(w.data || []); sWko(wo.data || [])
      sDR(true)
    } catch (e) { console.error("Load:", e); sDR(true) }
    // body_goals loaded in the background — not needed for Home screen
    supabase.from("body_goals").select("*").eq("user_id", uid).maybeSingle()
      .then(bg => { if (bg.data) sBodyGoals(bg.data) })
      .catch(e => console.error("Body goals load:", e))
  }

  async function sendOTP() {
    sAS("loading"); sAM("")
    const email = authEmail.trim()
    const opts = authName.trim() ? { data: { name: authName.trim() } } : {}
    try {
      const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 15000))
      const { error } = await Promise.race([supabase.auth.signInWithOtp({ email, options: opts }), timeout])
      if (error) {
        console.error("sendOTP:", error)
        sAM(error.status === 429 ? "For mange forsøk. Vent litt og prøv igjen." : `Kunne ikke sende kode: ${error.message}`)
        sAS("email")
      } else sAS("otp")
    } catch (e) {
      console.error("sendOTP:", e)
      sAM(e.message === "timeout" ? "Det tok for lang tid. Sjekk nettet og prøv igjen." : "Noe gikk galt. Prøv igjen.")
      sAS("email")
    }
  }

  async function verifyOTP() {
    sAS("loading"); sAM("")
    const { data, error } = await supabase.auth.verifyOtp({ email: authEmail, token: otpCode, type: "email" })
    if (error) { sAM("Feil kode. Prøv igjen."); sAS("otp") }
  }

  async function saveProf(g, c) {
    const uid = user.id
    const pl = { id: uid, name: user.user_metadata?.name || authName || "", email: user.email, goals: g || goals, config: c || cfg }
    const { error } = await supabase.from("profiles").upsert(pl)
    if (error) {
      console.error("Save prof:", error)
      sErr("Kunne ikke lagre profil. Prøv igjen.")
      return false
    }
    sP({ goals: pl.goals, config: pl.config })
    return true
  }

  async function addResist(tr, note, date) {
    const { data, error } = await supabase.from("resists").insert({ user_id: user.id, trigger_type: tr, note: note || null, date: date || td() }).select().single()
    if (error) { console.error("Resist err:", error); sErr("Kunne ikke lagre. Prøv igjen."); return false }
    if (data) sRes(p => [data, ...p])
    return true
  }

  async function addSmell(m, date) {
    const { data, error } = await supabase.from("smells").insert({ user_id: user.id, trigger_text: m.trigger, feeling: m.feeling, what: m.what, cost: m.cost ? parseFloat(m.cost) : 0, date: date || td() }).select().single()
    if (error) { console.error("Smell err:", error); sErr("Kunne ikke lagre."); return false }
    if (data) sSml(p => [data, ...p])
    return true
  }

  async function addCheckin(d, mood, mid) {
    const { error: delErr } = await supabase.from("checkins").delete().eq("user_id", user.id).eq("date", d)
    if (delErr) { console.error("Checkin del err:", delErr); sErr("Kunne ikke lagre sjekk."); return }
    const { data, error } = await supabase.from("checkins").insert({ user_id: user.id, mood, mood_id: mid, date: d }).select().single()
    if (error) { console.error("Checkin err:", error); sErr("Kunne ikke lagre sjekk."); return }
    if (data) sChk(p => [data, ...p.filter(c => c.date !== d)])
  }

  async function addWeight(kg, fat, mus, date) {
    const d = date || td()
    const { error: delErr } = await supabase.from("weights").delete().eq("user_id", user.id).eq("date", d)
    if (delErr) { console.error("Weight del err:", delErr); sErr("Kunne ikke lagre vekt."); return }
    const { data, error } = await supabase.from("weights").insert({ user_id: user.id, kg, fat, muscle: mus, date: d }).select().single()
    if (error) { console.error("Weight err:", error); sErr("Kunne ikke lagre vekt."); return }
    if (data) sWgt(p => [data, ...p.filter(w => w.date !== d)])
  }

  async function addWorkout(ty, dur, date) {
    const { data, error } = await supabase.from("workouts").insert({ user_id: user.id, type: ty, duration: dur, date: date || td() }).select().single()
    if (error) { console.error("Workout err:", error); sErr("Kunne ikke lagre trening."); return }
    if (data) sWko(p => [data, ...p])
  }

  async function saveBodyGoals(data) {
    const payload = { ...data, user_id: user.id }
    let result
    if (bodyGoals?.id) {
      result = await supabase.from("body_goals").update(payload).eq("id", bodyGoals.id).select().single()
    } else {
      result = await supabase.from("body_goals").insert(payload).select().single()
    }
    if (result.error) { console.error("Save body_goals err:", result.error); sErr("Kunne ikke lagre kroppsmål."); return false }
    sBodyGoals(result.data)
    return true
  }

  async function connectWithings() {
    try {
      const { getWithingsAuthUrl } = await import('./lib/withings')
      const url = await getWithingsAuthUrl()
      window.location.href = url
    } catch (e) { console.error("Withings auth:", e); sWthE("Kunne ikke starte tilkobling.") }
  }

  async function syncWithingsData() {
    sWthS(true); sWthE("")
    try {
      const { syncWithings } = await import('./lib/withings')
      const result = await syncWithings()
      if (result.synced > 0) {
        await loadData(user.id)
        sWthE(`${result.synced} målinger synkronisert!`)
      } else {
        sWthE(result.message || "Ingen nye målinger")
      }
    } catch (e) {
      console.error("Withings sync:", e)
      sWthE(e.message || "Synkronisering feilet.")
      if (e.message?.includes("reconnect")) sWthC(false)
    }
    sWthS(false)
  }

  async function disconnectWithingsFlow() {
    try {
      const { disconnectWithings } = await import('./lib/withings')
      await disconnectWithings()
      sWthC(false); sWthE("")
    } catch (e) { console.error("Withings disconnect:", e); sWthE("Kunne ikke koble fra.") }
  }

  async function delResist(id) {
    const { error } = await supabase.from("resists").delete().eq("id", id)
    if (error) { console.error("Del resist err:", error); sErr("Kunne ikke slette."); return false }
    sRes(p => p.filter(r => r.id !== id))
    return true
  }

  async function delSmell(id) {
    const { error } = await supabase.from("smells").delete().eq("id", id)
    if (error) { console.error("Del smell err:", error); sErr("Kunne ikke slette."); return false }
    sSml(p => p.filter(s => s.id !== id))
    return true
  }

  async function delCheckin(id) {
    const { error } = await supabase.from("checkins").delete().eq("id", id)
    if (error) { console.error("Del checkin err:", error); sErr("Kunne ikke slette."); return false }
    sChk(p => p.filter(c => c.id !== id))
    return true
  }

  async function delWeight(id) {
    const { error } = await supabase.from("weights").delete().eq("id", id)
    if (error) { console.error("Del weight err:", error); sErr("Kunne ikke slette."); return false }
    sWgt(p => p.filter(w => w.id !== id))
    return true
  }

  async function delWorkout(id) {
    const { error } = await supabase.from("workouts").delete().eq("id", id)
    if (error) { console.error("Del workout err:", error); sErr("Kunne ikke slette."); return false }
    sWko(p => p.filter(w => w.id !== id))
    return true
  }

  useEffect(() => {
    if ((sc === "body" || showSet) && user && !wthLoaded) {
      sWthLoaded(true)
      import('./lib/withings').then(({ getWithingsStatus }) =>
        getWithingsStatus().then(c => sWthC(c))
      ).catch(() => {})
    }
  }, [sc, showSet, user, wthLoaded])

  const tR = res.length
  const tS = sml.length
  const ms = tR * smellCost
  const nm = milestones.find(m => m.a > ms) || milestones[milestones.length - 1]
  const mp = nm ? Math.min((ms / nm.a) * 100, 100) : 100

  const curS = useMemo(() => calcCurrentStreak(sml, res, chk), [sml, res, chk])
  const besS = useMemo(() => calcBestStreak(sml, res, chk, curS), [sml, res, chk, curS])

  const tc = useMemo(() => triggers.map(t => ({ ...t, rc: res.filter(r => r.trigger_type === t.id).length, sc: sml.filter(s => s.trigger_type === t.id).length })), [triggers, res, sml])

  const weekData = useMemo(() => {
    const today = new Date()
    const mon = new Date(today)
    mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7))
    mon.setHours(0, 0, 0, 0)
    const days = ["Ma", "Ti", "On", "To", "Fr", "Lø", "Sø"]
    return days.map((day, i) => {
      const d = new Date(mon)
      d.setDate(d.getDate() + i)
      const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const isToday = ds === td()
      const isFuture = d > today
      const hasResist = res.some(r => r.date === ds)
      const hasCheckin = chk.some(c => c.date === ds)
      const hasSmell = sml.some(s => s.date === ds)
      return { day, date: ds, hasResist, hasCheckin, hasSmell, isToday, isFuture }
    })
  }, [res, sml, chk])

  useEffect(() => { if (goals) sHq(gmq(goals.goals || [], goals.whys || [], "")) }, [goals])

  function openSettings() {
    sET([...triggers]); sEM([...milestones]); sECost(String(smellCost))
    sEG([...(goals?.goals || [])]); sEW([...(goals?.whys || [])]); sEC(goals?.customGoal || "")
    sSetTab("goals")
    sSS(true)
  }

  function closeSettings() {
    sSS(false)
    sET([]); sEM([]); sEG([]); sEW([]); sEC(""); sECost("")
    sNT(""); sNMA(""); sNML("")
  }

  // Loading
  if (loading) return (
    <div style={{ ...ba, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16 }}>
      <div style={{ fontSize: 14, fontFamily: mn, color: TL, animation: "pulse 1.5s infinite" }}>Laster...</div>
    </div>
  )

  // Auth
  if (!user) return (
    <Auth
      authEmail={authEmail} setAuthEmail={sAE}
      authName={authName} setAuthName={sAN}
      authStep={authStep} setAuthStep={sAS}
      otpCode={otpCode} setOtpCode={sOTP}
      authMsg={authMsg} setAuthMsg={sAM}
      sendOTP={sendOTP} verifyOTP={verifyOTP}
    />
  )

  // Onboarding — only show after profile has been fetched to avoid flash
  if (user && dataReady && !goals) return (
    <Onboarding
      obStep={obStep} setObStep={sOb}
      selG={selG} setSelG={sSG}
      selW={selW} setSelW={sSW}
      cGoal={cGoal} setCGoal={sCG}
      saveProf={saveProf} cfg={cfg}
      err={err} setErr={sErr}
    />
  )

  const lazyFallback = <div style={{ ...ba, display: "flex", alignItems: "center", justifyContent: "center" }}><div style={{ fontSize: 14, fontFamily: mn, color: TL }}>Laster...</div></div>

  // Settings
  if (showSet) {
    return (
      <Suspense fallback={lazyFallback}><Settings
        goals={goals} cfg={cfg} triggers={triggers} milestones={milestones} smellCost={smellCost} user={user}
        eG={eG} setEG={sEG} eW={eW} setEW={sEW} eC={eC} setEC={sEC}
        eT={eT} setET={sET} nT={nT} setNT={sNT}
        eM={eM} setEM={sEM} nMA={nMA} setNMA={sNMA} nML={nML} setNML={sNML}
        eCost={eCost} setECost={sECost}
        setTab={setTab} setTab2={sSetTab} saveProf={saveProf}
        onClose={closeSettings}
        err={err} setErr={sErr}
        wthC={wthC} wthE={wthE} connectWithings={connectWithings} disconnectWithings={disconnectWithingsFlow}
        bodyGoals={bodyGoals} saveBodyGoals={saveBodyGoals} wgt={wgt}
      /></Suspense>
    )
  }

  // Active workout
  const workout = workoutId && training.sessions.find(s => s.id === workoutId)
  if (workout) return (
    <Suspense fallback={lazyFallback}><WorkoutSession
      session={workout} training={training}
      onExit={() => { sWorkoutId(null); sSc("training"); window.scrollTo(0, 0) }}
    /></Suspense>
  )

  // Resist flow
  if (srf) return (
    <ResistFlow
      rs={rs} setRs={sRs} st2={st2} setSt2={sSt2}
      cf={cf} setCf={sCf} rq2={rq2} setRq2={sRq2}
      lq={lq} setLq={sLq}
      triggers={triggers} goals={goals} addResist={addResist}
      curS={curS} ms={ms} nm={nm} mp={mp}
      err={err} setErr={sErr}
      onClose={() => { sSrf(false); sRs("trigger"); sSt2(null) }}
    />
  )

  // Smell flow
  if (ssr || ssf) return (
    <SmellFlow
      ssr={ssr} setSsr={sSsr} ssf={ssf} setSsf={sSsf}
      stl={stl} sm={sm} setSm={sSm}
      tR={tR} ms={ms} addSmell={addSmell}
    />
  )

  // Main screens
  if (sc === "home") return (
    <Home
      user={user} goals={goals} curS={curS} besS={besS}
      ms={ms} tR={tR} tS={tS} nm={nm} mp={mp} chk={chk}
      hq={hq} setHq={sHq} cd={cd} setCd={sCd}
      sdp={sdp} setSdp={sSdp}
      addCheckin={addCheckin} delCheckin={delCheckin} err={err} setErr={sErr}
      setScreen={sSc} sc={sc}
      onResist={() => sSrf(true)}
      onSmell={() => { sStl(ST[Math.floor(Math.random() * ST.length)]); sSsr(true) }}
      onOpenSettings={openSettings}
    />
  )

  if (sc === "stats") return (
    <Suspense fallback={lazyFallback}><Stats curS={curS} besS={besS} tR={tR} tS={tS} ms={ms} smellCost={smellCost} milestones={milestones} tc={tc} weekData={weekData} sc={sc} setScreen={sSc} /></Suspense>
  )

  if (sc === "training") return (
    <Suspense fallback={lazyFallback}><Training
      training={training} sc={sc} setScreen={sSc}
      onStart={async (routine, block, plan) => { const s = await training.startSession(routine, block, plan); if (s) { sWorkoutId(s.id); window.scrollTo(0, 0) } }}
      onResume={s => { sWorkoutId(s.id); window.scrollTo(0, 0) }}
    /></Suspense>
  )

  if (sc === "log") return (
    <Suspense fallback={lazyFallback}><Log sml={sml} res={res} triggers={triggers} sel={sel} setSel={sSel} delResist={delResist} delSmell={delSmell} sc={sc} setScreen={sSc} /></Suspense>
  )

  if (sc === "body") return (
    <Suspense fallback={lazyFallback}><Body
      wgt={wgt} wi={wi} setWi={sWi}
      addWeight={addWeight} delWeight={delWeight}
      sc={sc} setScreen={sSc}
      bodyGoals={bodyGoals}
      wthC={wthC} wthS={wthS} wthE={wthE}
      connectWithings={connectWithings} syncWithings={syncWithingsData} disconnectWithings={disconnectWithingsFlow}
    /></Suspense>
  )

  return null
}
