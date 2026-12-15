import { useState, useEffect } from "react"
import axios from "axios"

const API = "http://localhost:3001"
const GATE_BACKTEST = 20
const GATE_LIVE = 10
const PATTERN_MIN = 5

// ─── MATH ────────────────────────────────────────────────────────────────────
function core(trades) {
  const wins   = trades.filter(t => parseFloat(t.pips) > 0)
  const losses = trades.filter(t => parseFloat(t.pips) < 0)
  const wr     = trades.length ? (wins.length / trades.length) * 100 : 0
  const avgW   = wins.length   ? wins.reduce((s,t)   => s + parseFloat(t.pips), 0) / wins.length   : 0
  const avgL   = losses.length ? losses.reduce((s,t) => s + Math.abs(parseFloat(t.pips)), 0) / losses.length : 0
  const exp    = (wr / 100) * avgW - (1 - wr / 100) * avgL
  const pnl    = trades.reduce((s,t) => s + (parseFloat(t.pnl) || 0), 0)
  const rrArr  = trades.filter(t => t.achieved_rr && parseFloat(t.achieved_rr) !== 0)
  const avgRR  = rrArr.length ? rrArr.reduce((s,t) => s + parseFloat(t.achieved_rr), 0) / rrArr.length : 0
  const gW     = wins.reduce((s,t) => s + (parseFloat(t.pnl) || 0), 0)
  const gL     = Math.abs(losses.reduce((s,t) => s + (parseFloat(t.pnl) || 0), 0))
  const pf     = gL > 0 ? gW / gL : gW > 0 ? 99 : 0
  return { wins, losses, wr, avgW, avgL, exp, pnl, avgRR, pf, total: trades.length }
}

function byGroup(trades, key, vals) {
  return vals.map(v => {
    const g    = trades.filter(t => t[key] === v)
    const w    = g.filter(t => parseFloat(t.pips) > 0)
    const pnl  = g.reduce((s,t) => s + (parseFloat(t.pnl) || 0), 0)
    const rr   = g.filter(t => t.achieved_rr && parseFloat(t.achieved_rr) !== 0)
    const avgRR  = rr.length ? (rr.reduce((s,t) => s + parseFloat(t.achieved_rr), 0) / rr.length).toFixed(2) : "—"
    const pr   = g.filter(t => t.planned_rr && parseFloat(t.planned_rr) > 0)
    const avgP = pr.length ? (pr.reduce((s,t) => s + parseFloat(t.planned_rr), 0) / pr.length).toFixed(2) : "—"
    return { name: v, n: g.length, w: w.length, wr: g.length ? (w.length / g.length) * 100 : 0, pnl, avgRR, avgP }
  }).filter(r => r.n > 0)
}

function moodBuckets(trades) {
  return [
    { label: "1–3", min: 1, max: 3,  color: "#CC4444" },
    { label: "4–6", min: 4, max: 6,  color: "#C9A84C" },
    { label: "7–10",min: 7, max: 10, color: "#3DAA6A" },
  ].map(b => {
    const g = trades.filter(t => { const m = parseInt(t.mood); return !isNaN(m) && m >= b.min && m <= b.max })
    const w = g.filter(t => parseFloat(t.pips) > 0)
    return { ...b, n: g.length, wr: g.length ? (w.length / g.length) * 100 : 0 }
  })
}

function dowStats(trades) {
  return ["Mon","Tue","Wed","Thu","Fri"].map(d => {
    const g   = trades.filter(t => t.date && new Date(t.date).toLocaleDateString("en-US", { weekday: "short" }) === d)
    const w   = g.filter(t => parseFloat(t.pips) > 0)
    const pnl = g.reduce((s,t) => s + (parseFloat(t.pnl) || 0), 0)
    return { d, n: g.length, w: w.length, wr: g.length ? (w.length / g.length) * 100 : 0, pnl }
  })
}

function emoSplit(trades) {
  const s = trades.filter(t => { try { return JSON.parse(t.execution_review || "[]").includes("STABLE") } catch { return false } })
  const e = trades.filter(t => { try { const r = JSON.parse(t.execution_review || "[]"); return r.some(x => ["FOMO","GREED","FEAR","FOGS"].includes(x)) } catch { return false } })
  const sw = s.filter(t => parseFloat(t.pips) > 0)
  const ew = e.filter(t => parseFloat(t.pips) > 0)
  return {
    s: { n: s.length, wr: s.length ? (sw.length / s.length) * 100 : 0, pnl: s.reduce((a,t) => a + (parseFloat(t.pnl)||0), 0) },
    e: { n: e.length, wr: e.length ? (ew.length / e.length) * 100 : 0, pnl: e.reduce((a,t) => a + (parseFloat(t.pnl)||0), 0) },
  }
}

function psychTags(trades) {
  const c = {}
  trades.forEach(t => { try { JSON.parse(t.execution_review || "[]").forEach(r => { c[r] = (c[r] || 0) + 1 }) } catch {} })
  return c
}

function patterns(trades) {
  const m = {}
  trades.forEach(t => {
    const k = `${t.session}||${t.grade}`
    if (!m[k]) m[k] = { session: t.session, grade: t.grade, n: 0, w: 0 }
    m[k].n++
    if (parseFloat(t.pips) > 0) m[k].w++
  })
  return Object.values(m)
    .filter(p => p.n >= PATTERN_MIN)
    .map(p => ({ ...p, wr: (p.w / p.n) * 100 }))
    .sort((a,b) => b.wr - a.wr)
}

// ─── SVG CHARTS ──────────────────────────────────────────────────────────────

function EquityCurve({ trades }) {
  if (trades.length < 2) return (
    <div className="flex items-center justify-center h-24 text-[#333333] text-sm">
      Not enough data to draw curve
    </div>
  )
  const cumul = trades.slice().reverse().reduce((acc, t, i) => {
    acc.push((acc[i-1] || 0) + (parseFloat(t.pnl) || 0))
    return acc
  }, [])
  const mn  = Math.min(...cumul, 0)
  const mx  = Math.max(...cumul, 0.01)
  const rng = mx - mn || 1
  const W = 100, H = 52, pad = 2
  const pts = cumul.map((v, i) => {
    const x = pad + (i / (cumul.length - 1)) * (W - pad * 2)
    const y = pad + (1 - (v - mn) / rng) * (H - pad * 2)
    return [x, y]
  })
  const line = pts.map(p => p.join(",")).join(" ")
  const fill = `${pad},${H - pad} ${line} ${pts[pts.length-1][0]},${H - pad}`
  const last = cumul[cumul.length - 1]
  const color = last >= 0 ? "#3DAA6A" : "#CC4444"

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: "100%", height: 80 }}>
      <defs>
        <linearGradient id="curveGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.25" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <polygon points={fill} fill="url(#curveGrad)" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="0.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={pts[pts.length-1][0]} cy={pts[pts.length-1][1]} r="1.2" fill={color} />
    </svg>
  )
}

function MiniBar({ value, max, color, height = 8 }) {
  const pct = max > 0 ? Math.min((Math.abs(value) / max) * 100, 100) : 0
  return (
    <div className="w-full bg-[#1A1A1A] rounded overflow-hidden" style={{ height }}>
      <div className="h-full rounded transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: color }} />
    </div>
  )
}

function WRRing({ wr, n, size = 56 }) {
  const color  = n < PATTERN_MIN ? "#886600" : wr >= 50 ? "#3DAA6A" : "#CC4444"
  const r      = (size - 6) / 2
  const circ   = 2 * Math.PI * r
  const dash   = (Math.min(wr, 100) / 100) * circ
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)", display: "block" }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#1A1A1A" strokeWidth={6} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={6}
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <span style={{ fontSize: 11, fontWeight: 700, color }}>{n > 0 ? `${wr.toFixed(0)}%` : "—"}</span>
      </div>
    </div>
  )
}

function DOWBars({ data }) {
  const maxA = Math.max(...data.map(d => Math.abs(d.pnl)), 0.01)
  return (
    <div className="flex items-end gap-1.5" style={{ height: 64 }}>
      {data.map(d => {
        const h     = d.n > 0 ? Math.max((Math.abs(d.pnl) / maxA) * 52, 4) : 4
        const color = d.pnl > 0 ? "#3DAA6A" : d.pnl < 0 ? "#CC4444" : "#222222"
        return (
          <div key={d.d} className="flex flex-col items-center justify-end flex-1 gap-1">
            {d.n > 0 && <span style={{ fontSize: 9, color, fontWeight: 700 }}>{d.wr.toFixed(0)}%</span>}
            <div style={{ width: "100%", height: h, backgroundColor: color, borderRadius: 2, opacity: 0.85 }} />
            <span style={{ fontSize: 9, color: "#444444" }}>{d.d}</span>
          </div>
        )
      })}
    </div>
  )
}

// ─── UI ATOMS ────────────────────────────────────────────────────────────────

function Section({ title, children }) {
  return (
    <div className="bg-[#111111] border border-[#222222] rounded p-5">
      {title && (
        <div className="flex items-center gap-2 mb-4">
          <div className="w-0.5 h-3.5 bg-[#C9A84C] rounded" />
          <span className="text-[#C9A84C] text-xs font-bold uppercase tracking-wider">{title}</span>
        </div>
      )}
      {children}
    </div>
  )
}

function StatRow({ label, value, color = "#CCCCCC", sub }) {
  return (
    <div className="flex justify-between items-center py-2.5 border-b border-[#1A1A1A] last:border-0">
      <span className="text-[#555555] text-sm">{label}</span>
      <div className="text-right">
        <span className="text-sm font-bold" style={{ color }}>{value}</span>
        {sub && <div className="text-xs text-[#444444] mt-0.5">{sub}</div>}
      </div>
    </div>
  )
}

function BigStat({ label, value, color = "#C9A84C", sub, badge }) {
  return (
    <div className="bg-[#0D0D0D] border border-[#1E1E1E] rounded p-4">
      <div className="text-[#444444] text-xs uppercase tracking-wider mb-2">{label}</div>
      <div className="text-2xl font-bold mb-1" style={{ color }}>{value}</div>
      {sub && <div className="text-xs text-[#444444]">{sub}</div>}
      {badge && <div className="mt-2">{badge}</div>}
    </div>
  )
}

function Badge({ label, color, bg }) {
  return (
    <span className="inline-block px-2 py-0.5 rounded text-xs font-bold"
      style={{ color, backgroundColor: bg, border: `1px solid ${color}33` }}>
      {label}
    </span>
  )
}

function WRCell({ wr, n }) {
  if (!n) return <span className="text-[#333333] text-sm">—</span>
  const color = n < PATTERN_MIN ? "#886600" : wr >= 50 ? "#3DAA6A" : "#CC4444"
  return (
    <span className="text-sm font-bold" style={{ color }}>
      {wr.toFixed(1)}%{n < PATTERN_MIN && <span className="text-[#886600] ml-1 text-xs">⚠</span>}
    </span>
  )
}

function GBar({ label, n, req }) {
  const done = n >= req
  return (
    <div className="mb-3">
      <div className="flex justify-between text-xs mb-1.5">
        <span className="text-[#555555]">{label}</span>
        <span className="font-bold" style={{ color: done ? "#3DAA6A" : "#C9A84C" }}>
          {n} / {req} {done ? "✓" : `— ${req - n} more`}
        </span>
      </div>
      <div className="h-1 bg-[#1A1A1A] rounded overflow-hidden">
        <div className="h-full rounded transition-all duration-500"
          style={{ width: `${Math.min((n / req) * 100, 100)}%`, backgroundColor: done ? "#3DAA6A" : "#C9A84C" }} />
      </div>
    </div>
  )
}

const GC = { "A+": "#C9A84C", "A": "#3DAA6A", "B": "#886600" }

// ─── MAIN ────────────────────────────────────────────────────────────────────
export default function Analysis() {
  const [live,      setLive]      = useState([])
  const [bt,        setBt]        = useState([])
  const [loading,   setLoading]   = useState(true)
  const [tab,       setTab]       = useState("live")
  const [aiReport,  setAiReport]  = useState("")
  const [aiLoading, setAiLoading] = useState(false)

  useEffect(() => {
    Promise.all([
      axios.get(`${API}/api/trades`),
      axios.get(`${API}/api/backtest`)
    ]).then(([l, b]) => { setLive(l.data); setBt(b.data) })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const lv      = core(live)
  const bv      = core(bt)
  const cleanBT = bt.filter(t => !t.hindsight_bias)
  const cleanWR = core(cleanBT).wr
  const hind    = bt.filter(t => t.hindsight_bias === 1 || t.hindsight_bias === true).length
  const wTake   = bt.filter(t => t.would_take_live === 1 || t.would_take_live === true).length
  const gate    = bt.length >= GATE_BACKTEST && live.length >= GATE_LIVE

  const lvG   = byGroup(live, "grade",   ["A+","A","B"])
  const lvS   = byGroup(live, "session", ["OPEN","MIDDAY","CLOSE","EXTENDED"]).filter(r => r.n > 0)
  const lvP   = byGroup(live, "pair",    [...new Set(live.map(t=>t.pair))]).filter(r => r.n > 0)
  const lvPat = patterns(live)
  const lvDow = dowStats(live)
  const lvMod = moodBuckets(live)
  const lvEmo = emoSplit(live)
  const lvPsy = psychTags(live)

  const btG   = byGroup(bt, "grade",   ["A+","A","B"])
  const btS   = byGroup(bt, "session", ["OPEN","MIDDAY","CLOSE","EXTENDED"]).filter(r => r.n > 0)
  const btPat = patterns(bt)

  async function runBoss() {
    if (!gate) return
    setAiLoading(true); setAiReport(""); setTab("boss")
    try {
      const r = await axios.post(`${API}/api/ai`, {
        system: "You are a senior stock trading mentor. Direct, experienced, no filler. Reference exact numbers only. Only confirm patterns with 5+ trades. End with exactly ONE directive — the single most important thing this trader must focus on right now.",
        prompt: `LIVE (${live.length} trades)\nWR:${lv.wr.toFixed(1)}% Expectancy:${lv.exp.toFixed(2)}% PF:${lv.pf.toFixed(2)} AvgRR:${lv.avgRR.toFixed(2)} PnL(mixed currencies):${lv.pnl.toFixed(0)}\nGrades:${JSON.stringify(lvG)}\nSessions:${JSON.stringify(lvS)}\nConfirmed patterns(5+):${JSON.stringify(lvPat)}\nPsychology:${JSON.stringify(lvPsy)}\n\nBACKTEST (${bt.length} trades)\nWR:${bv.wr.toFixed(1)}% CleanWR:${cleanWR.toFixed(1)}% Hindsight:${hind} WouldTake:${wTake}\nGrades:${JSON.stringify(btG)}\n\nExecution gap: WR ${(bv.wr - lv.wr).toFixed(1)}% RR ${(bv.avgRR - lv.avgRR).toFixed(2)}\n\nTell me exactly what you see. Brutal and direct. ONE directive at the end.`
      })
      setAiReport(r.data.response)
    } catch { setAiReport("Analysis failed. Check backend is running.") }
    finally  { setAiLoading(false) }
  }

  if (loading) return (
    <div className="flex items-center justify-center h-full">
      <div className="text-[#444444] text-sm">Loading analysis...</div>
    </div>
  )

  const TABS = [
    { key: "live",     label: "Live Trading" },
    { key: "backtest", label: "Backtest"      },
    { key: "psych",    label: "Psychology"    },
    { key: "boss",     label: "👑 Final Boss" },
  ]

  return (
    <div className="p-6 max-w-5xl">

      {/* ── HEADER ── */}
      <div className="flex justify-between items-start mb-6">
        <div>
          <h2 className="text-[#C9A84C] text-2xl font-bold">Analysis</h2>
          <p className="text-[#444444] text-sm mt-1">{live.length} live trades · {bt.length} backtests</p>
        </div>
        {gate ? (
          <button onClick={runBoss} disabled={aiLoading}
            className="px-5 py-2.5 bg-[#C9A84C] text-[#0D0D0D] rounded text-sm font-bold hover:bg-[#E0BC5C] disabled:opacity-50 flex items-center gap-2">
            {aiLoading ? <><span className="animate-pulse">👑</span> Analyzing...</> : <><span>👑</span> Final Boss</>}
          </button>
        ) : (
          <button onClick={() => setTab("boss")}
            className="px-5 py-2.5 bg-[#1A1A1A] border border-[#333333] text-[#444444] rounded text-sm font-bold hover:border-[#555555]">
            👑 Final Boss — Locked
          </button>
        )}
      </div>

      {/* ── TABS ── */}
      <div className="flex gap-2 mb-6">
        {TABS.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded text-xs font-bold uppercase tracking-wider transition-all ${
              tab === t.key ? "bg-[#C9A84C] text-[#0D0D0D]" : "bg-[#1A1A1A] text-[#666666] hover:text-[#999999]"
            }`}>{t.label}
          </button>
        ))}
      </div>

      {/* ════════════ LIVE TAB ════════════════════════════════════════════════ */}
      {tab === "live" && (
        live.length === 0
          ? <div className="text-center py-16 text-[#333333]"><div className="text-4xl mb-3">📊</div><p className="text-sm">No live trades yet.</p></div>
          : <div className="space-y-4">

              {live.length < GATE_LIVE && (
                <div className="bg-[#1A1000] border border-[#886600] rounded px-4 py-2">
                  <p className="text-[#886600] text-xs font-bold">⚠ Only {live.length} live trades — {GATE_LIVE - live.length} more needed before patterns are reliable.</p>
                </div>
              )}

              {/* EQUITY CURVE + TOP STATS */}
              <div className="bg-[#111111] border border-[#C9A84C] rounded p-5">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <div className="text-[#555555] text-xs uppercase tracking-wider mb-1">Cumulative P&L</div>
                    <div className="text-3xl font-bold" style={{ color: lv.pnl >= 0 ? "#3DAA6A" : "#CC4444" }}>
                      {lv.pnl >= 0 ? "+" : "−"}{Math.abs(lv.pnl).toFixed(0)}
                    </div>
                  </div>
                  <div className="flex gap-6 text-right">
                    {[
                      { label:"Win Rate",      value:`${lv.wr.toFixed(1)}%`,              color: lv.wr >= 50 ? "#3DAA6A" : "#CC4444" },
                      { label:"Expectancy",    value:`${lv.exp > 0 ? "+" : ""}${lv.exp.toFixed(1)}%`, color: lv.exp > 0 ? "#3DAA6A" : "#CC4444" },
                      { label:"Profit Factor", value: isFinite(lv.pf) ? lv.pf.toFixed(2) : "∞",     color: lv.pf >= 1.5 ? "#3DAA6A" : lv.pf >= 1 ? "#C9A84C" : "#CC4444" },
                      { label:"Avg RR",        value: lv.avgRR.toFixed(2),                color:"#C9A84C" },
                    ].map(s => (
                      <div key={s.label}>
                        <div className="text-[#444444] text-xs uppercase tracking-wider mb-1">{s.label}</div>
                        <div className="text-lg font-bold" style={{ color: s.color }}>{s.value}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <EquityCurve trades={live} />
              </div>

              {/* 6 KPI GRID */}
              <div className="grid grid-cols-6 gap-3">
                {[
                  { label:"Trades",     value: live.length,              color:"#CCCCCC" },
                  { label:"Wins",       value: lv.wins.length,           color:"#3DAA6A" },
                  { label:"Losses",     value: lv.losses.length,         color:"#CC4444" },
                  { label:"Avg win %",  value:`+${lv.avgW.toFixed(1)}`,  color:"#3DAA6A" },
                  { label:"Avg loss %",  value:`-${lv.avgL.toFixed(1)}`,  color:"#CC4444" },
                  { label:"Expectancy", value:`${lv.exp > 0 ? "+" : ""}${lv.exp.toFixed(2)}`,
                    color: lv.exp > 5 ? "#3DAA6A" : lv.exp > 0 ? "#C9A84C" : "#CC4444" },
                ].map(k => (
                  <div key={k.label} className="bg-[#0D0D0D] border border-[#1E1E1E] rounded p-3 text-center">
                    <div className="text-[#444444] text-xs uppercase tracking-wider mb-1.5">{k.label}</div>
                    <div className="text-xl font-bold" style={{ color: k.color }}>{k.value}</div>
                  </div>
                ))}
              </div>

              {/* GRADE PERFORMANCE */}
              <Section title="Performance by Grade">
                <div className="space-y-3">
                  {lvG.map(g => {
                    const color = GC[g.name] || "#888888"
                    const maxPnl = Math.max(...lvG.map(x => Math.abs(x.pnl)), 0.01)
                    return (
                      <div key={g.name}>
                        <div className="flex items-center gap-4 mb-1.5">
                          <span className="text-sm font-bold w-6" style={{ color }}>{g.name}</span>
                          <span className="text-[#444444] text-xs w-12">{g.n} trades</span>
                          <WRRing wr={g.wr} n={g.n} size={44} />
                          <div className="flex-1">
                            <div className="flex justify-between text-xs mb-1">
                              <span className="text-[#555555]">RR achieved {g.avgRR} · planned {g.avgP}</span>
                              <span className="font-bold" style={{ color: g.pnl >= 0 ? "#3DAA6A" : "#CC4444" }}>
                                {g.pnl >= 0 ? "+" : ""}{g.pnl.toFixed(0)}
                              </span>
                            </div>
                            <MiniBar value={Math.abs(g.pnl)} max={maxPnl} color={g.pnl >= 0 ? "#3DAA6A" : "#CC4444"} height={5} />
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
                <p className="text-[#333333] text-xs mt-3">⚠ = fewer than {PATTERN_MIN} trades — not statistically reliable</p>
              </Section>

              {/* SESSION + PAIR */}
              <div className="grid grid-cols-2 gap-4">
                <Section title="Performance by Session">
                  <div className="space-y-3">
                    {lvS.map(s => {
                      const maxWR = Math.max(...lvS.map(x => x.wr), 0.01)
                      return (
                        <div key={s.name}>
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-sm text-[#CCCCCC]">{s.name}</span>
                            <div className="flex gap-3 text-xs">
                              <span className="text-[#444444]">{s.n}t</span>
                              <WRCell wr={s.wr} n={s.n} />
                              <span className="font-bold" style={{ color: s.pnl >= 0 ? "#3DAA6A" : "#CC4444" }}>
                                {s.pnl >= 0 ? "+" : ""}{s.pnl.toFixed(0)}
                              </span>
                            </div>
                          </div>
                          <MiniBar value={s.wr} max={maxWR} color={s.wr >= 50 ? "#3DAA6A" : "#CC4444"} height={4} />
                        </div>
                      )
                    })}
                  </div>
                </Section>

                <Section title="Performance by Pair">
                  <div className="space-y-4">
                    {lvP.map(p => (
                      <div key={p.name} className="flex items-center gap-4">
                        <WRRing wr={p.wr} n={p.n} size={52} />
                        <div className="flex-1">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-sm font-bold text-[#CCCCCC]">{p.name}</span>
                            <span className="text-xs font-bold" style={{ color: p.pnl >= 0 ? "#3DAA6A" : "#CC4444" }}>
                              {p.pnl >= 0 ? "+" : ""}{p.pnl.toFixed(0)}
                            </span>
                          </div>
                          <div className="text-xs text-[#444444]">{p.n} trades · avg RR {p.avgRR}</div>
                          <div className="mt-1.5">
                            <MiniBar value={p.wr} max={100} color={p.wr >= 50 ? "#3DAA6A" : "#CC4444"} height={4} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </Section>
              </div>

              {/* DOW + MOOD */}
              <div className="grid grid-cols-2 gap-4">
                <Section title="Day of Week">
                  <DOWBars data={lvDow} />
                  <div className="flex gap-3 mt-3 flex-wrap">
                    {lvDow.filter(d => d.n > 0).map(d => (
                      <div key={d.d} className="text-xs text-[#444444]">
                        {d.d}: <span className="font-bold" style={{ color: d.pnl >= 0 ? "#3DAA6A" : "#CC4444" }}>{d.pnl >= 0 ? "+" : ""}{d.pnl.toFixed(0)}</span>
                      </div>
                    ))}
                  </div>
                </Section>

                <Section title="Win Rate by Mood">
                  <div className="space-y-4">
                    {lvMod.map(m => (
                      <div key={m.label}>
                        <div className="flex justify-between items-center mb-1.5">
                          <span className="text-sm text-[#888888]">Mood {m.label}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-[#444444]">{m.n} trades</span>
                            <span className="text-sm font-bold" style={{ color: m.color }}>{m.n > 0 ? `${m.wr.toFixed(0)}%` : "—"}</span>
                          </div>
                        </div>
                        <MiniBar value={m.wr} max={100} color={m.color} height={5} />
                      </div>
                    ))}
                  </div>
                </Section>
              </div>

              {/* CONFIRMED EDGE */}
              {lvPat.length > 0 && (
                <Section title={`Confirmed Edge — ${PATTERN_MIN}+ trades only`}>
                  <div className="grid grid-cols-3 gap-3">
                    {lvPat.map(p => {
                      const color = p.wr >= 60 ? "#3DAA6A" : p.wr >= 50 ? "#C9A84C" : "#CC4444"
                      return (
                        <div key={`${p.session}${p.grade}`}
                          className="bg-[#0D0D0D] border border-[#1E1E1E] rounded p-3 flex justify-between items-center">
                          <div>
                            <div className="text-xs text-[#555555]">{p.session}</div>
                            <div className="text-sm font-bold" style={{ color: GC[p.grade] || "#888888" }}>{p.grade}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-xl font-bold" style={{ color }}>{p.wr.toFixed(0)}%</div>
                            <div className="text-xs text-[#444444]">{p.n} trades</div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </Section>
              )}
            </div>
      )}

      {/* ════════════ BACKTEST TAB ════════════════════════════════════════════ */}
      {tab === "backtest" && (
        bt.length === 0
          ? <div className="text-center py-16 text-[#333333]"><div className="text-4xl mb-3">🔬</div><p className="text-sm">No backtests yet. Need {GATE_BACKTEST} to unlock Final Boss.</p></div>
          : <div className="space-y-4">

              {/* KPIs */}
              <div className="grid grid-cols-5 gap-3">
                {[
                  { label:"Backtests",    value: bt.length,                    color:"#CCCCCC" },
                  { label:"Win Rate",     value:`${bv.wr.toFixed(1)}%`,        color: bv.wr >= 50 ? "#3DAA6A" : "#CC4444" },
                  { label:"Clean WR",     value:`${cleanWR.toFixed(1)}%`,      color: cleanWR >= 50 ? "#3DAA6A" : "#CC4444", sub:"excl. hindsight" },
                  { label:"Avg RR",       value: bv.avgRR.toFixed(2),          color:"#C9A84C" },
                  { label:"Expectancy",   value:`${bv.exp > 0 ? "+" : ""}${bv.exp.toFixed(1)}%`, color: bv.exp > 0 ? "#3DAA6A" : "#CC4444" },
                ].map(k => (
                  <div key={k.label} className="bg-[#111111] border border-[#222222] rounded p-4">
                    <div className="text-[#444444] text-xs uppercase tracking-wider mb-2">{k.label}</div>
                    <div className="text-2xl font-bold" style={{ color: k.color }}>{k.value}</div>
                    {k.sub && <div className="text-xs text-[#444444] mt-1">{k.sub}</div>}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="bg-[#111111] border border-[#222222] rounded p-4">
                  <div className="text-[#444444] text-xs uppercase tracking-wider mb-2">Hindsight Bias</div>
                  <div className="text-2xl font-bold mb-1" style={{ color: hind > 0 ? "#CC4444" : "#3DAA6A" }}>{hind}</div>
                  {hind > 0 && <p className="text-[#CC4444] text-xs">Real WR: {cleanWR.toFixed(1)}% not {bv.wr.toFixed(1)}%</p>}
                </div>
                <div className="bg-[#111111] border border-[#222222] rounded p-4">
                  <div className="text-[#444444] text-xs uppercase tracking-wider mb-2">Would Take Live</div>
                  <div className="text-2xl font-bold text-[#C9A84C] mb-1">{wTake}</div>
                  <p className="text-[#444444] text-xs">{bt.length > 0 ? ((wTake / bt.length) * 100).toFixed(0) : 0}% of backtests</p>
                </div>
                <div className="bg-[#111111] border border-[#222222] rounded p-4">
                  <div className="text-[#444444] text-xs uppercase tracking-wider mb-2">Profit Factor</div>
                  <div className="text-2xl font-bold mb-1" style={{ color: bv.pf >= 1.5 ? "#3DAA6A" : bv.pf >= 1 ? "#C9A84C" : "#CC4444" }}>
                    {isFinite(bv.pf) ? bv.pf.toFixed(2) : "∞"}
                  </div>
                  <p className="text-[#444444] text-xs">{bv.pf >= 1.5 ? "Strong edge" : bv.pf >= 1 ? "Marginal" : "Losing money"}</p>
                </div>
              </div>

              {hind > 0 && (
                <div className="bg-[#1A0A0A] border border-[#CC4444] rounded px-4 py-3">
                  <p className="text-[#CC4444] text-xs font-bold">⚠ {hind} hindsight-biased trades — grade your setup BEFORE seeing the result</p>
                </div>
              )}

              {/* Grade */}
              <Section title="Backtest Win Rate by Grade">
                <div className="space-y-3">
                  {btG.map(g => {
                    const color = GC[g.name] || "#888888"
                    return (
                      <div key={g.name} className="flex items-center gap-4">
                        <span className="text-sm font-bold w-6" style={{ color }}>{g.name}</span>
                        <span className="text-[#444444] text-xs w-12">{g.n} trades</span>
                        <WRRing wr={g.wr} n={g.n} size={44} />
                        <div className="flex-1">
                          <div className="flex justify-between text-xs mb-1">
                            <WRCell wr={g.wr} n={g.n} />
                            <span className="text-[#444444]">avg RR {g.avgRR}</span>
                          </div>
                          <MiniBar value={g.wr} max={100} color={g.wr >= 50 ? "#3DAA6A" : "#CC4444"} height={4} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Section>

              {/* Session */}
              <Section title="Backtest Win Rate by Session">
                <div className="space-y-3">
                  {btS.map(s => (
                    <div key={s.name}>
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-sm text-[#CCCCCC]">{s.name}</span>
                        <div className="flex gap-3 text-xs">
                          <span className="text-[#444444]">{s.n}t</span>
                          <WRCell wr={s.wr} n={s.n} />
                          <span className="text-[#555555]">RR {s.avgRR}</span>
                        </div>
                      </div>
                      <MiniBar value={s.wr} max={100} color={s.wr >= 50 ? "#3DAA6A" : "#CC4444"} height={4} />
                    </div>
                  ))}
                </div>
              </Section>

              {/* Patterns */}
              {btPat.length > 0 && (
                <Section title={`Confirmed Backtest Edge — ${PATTERN_MIN}+ trades only`}>
                  <div className="grid grid-cols-3 gap-3">
                    {btPat.map(p => {
                      const color = p.wr >= 60 ? "#3DAA6A" : p.wr >= 50 ? "#C9A84C" : "#CC4444"
                      return (
                        <div key={`${p.session}${p.grade}`}
                          className="bg-[#0D0D0D] border border-[#1E1E1E] rounded p-3 flex justify-between items-center">
                          <div>
                            <div className="text-xs text-[#555555]">{p.session}</div>
                            <div className="text-sm font-bold" style={{ color: GC[p.grade] || "#888888" }}>{p.grade}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-xl font-bold" style={{ color }}>{p.wr.toFixed(0)}%</div>
                            <div className="text-xs text-[#444444]">{p.n} trades</div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </Section>
              )}

              {/* Gate */}
              <Section title="Progress to Final Boss">
                <GBar label="Backtests required"   n={bt.length}   req={GATE_BACKTEST} />
                <GBar label="Live trades required" n={live.length} req={GATE_LIVE} />
              </Section>
            </div>
      )}

      {/* ════════════ PSYCHOLOGY TAB ══════════════════════════════════════════ */}
      {tab === "psych" && (
        live.length === 0
          ? <div className="text-center py-16 text-[#333333]"><div className="text-4xl mb-3">🧠</div><p className="text-sm">No psychology data yet.</p></div>
          : <div className="space-y-4">

              {/* Stable vs Emotional */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-[#0A1A0A] border border-[#3DAA6A] rounded p-5">
                  <div className="text-[#3DAA6A] text-xs font-bold uppercase tracking-wider mb-3">Stable Trades</div>
                  <div className="text-4xl font-bold text-[#3DAA6A] mb-2">{lvEmo.s.wr.toFixed(1)}%</div>
                  <div className="flex justify-between text-sm">
                    <span className="text-[#446644]">{lvEmo.s.n} trades</span>
                    <span className="font-bold" style={{ color: lvEmo.s.pnl >= 0 ? "#3DAA6A" : "#CC4444" }}>
                      {lvEmo.s.pnl >= 0 ? "+" : ""}{lvEmo.s.pnl.toFixed(0)} P&L
                    </span>
                  </div>
                  <div className="mt-3"><MiniBar value={lvEmo.s.wr} max={100} color="#3DAA6A" height={4} /></div>
                </div>
                <div className="bg-[#1A0A0A] border border-[#CC4444] rounded p-5">
                  <div className="text-[#CC4444] text-xs font-bold uppercase tracking-wider mb-3">Emotional Trades</div>
                  <div className="text-4xl font-bold text-[#CC4444] mb-2">{lvEmo.e.wr.toFixed(1)}%</div>
                  <div className="flex justify-between text-sm">
                    <span className="text-[#884444]">{lvEmo.e.n} trades</span>
                    <span className="font-bold" style={{ color: lvEmo.e.pnl >= 0 ? "#3DAA6A" : "#CC4444" }}>
                      {lvEmo.e.pnl >= 0 ? "+" : ""}{lvEmo.e.pnl.toFixed(0)} P&L
                    </span>
                  </div>
                  <div className="mt-3"><MiniBar value={lvEmo.e.wr} max={100} color="#CC4444" height={4} /></div>
                </div>
              </div>

              {/* Tags + Mood */}
              <div className="grid grid-cols-2 gap-4">
                <Section title="Execution Tag Frequency">
                  {(() => {
                    const tags  = Object.entries(lvPsy).sort((a,b) => b[1] - a[1])
                    const total = tags.reduce((s,[,v]) => s + v, 0) || 1
                    const tc    = { STABLE:"#3DAA6A", FOGS:"#CC4444", FOMO:"#CC4444", GREED:"#CC4444", FEAR:"#CC4444", "Method mistake":"#886600", "Psychological mistake":"#886600", "Wrong side of probability":"#886600" }
                    return tags.length === 0
                      ? <p className="text-[#333333] text-sm">No tags logged.</p>
                      : <div className="space-y-3">
                          {tags.map(([tag, count]) => {
                            const color = tc[tag] || "#888888"
                            const pct   = (count / total) * 100
                            return (
                              <div key={tag}>
                                <div className="flex justify-between items-center mb-1">
                                  <span className="text-sm font-bold" style={{ color }}>{tag}</span>
                                  <span className="text-xs text-[#444444]">{count}× · {pct.toFixed(0)}%</span>
                                </div>
                                <MiniBar value={pct} max={100} color={color} height={4} />
                              </div>
                            )
                          })}
                        </div>
                  })()}
                </Section>

                <Section title="Win Rate by Mood">
                  <div className="space-y-4">
                    {lvMod.map(m => (
                      <div key={m.label} className="flex items-center gap-4">
                        <WRRing wr={m.n > 0 ? m.wr : 0} n={m.n} size={52} />
                        <div className="flex-1">
                          <div className="flex justify-between mb-1.5">
                            <span className="text-sm text-[#888888]">Mood {m.label}</span>
                            <span className="text-xs text-[#444444]">{m.n} trades</span>
                          </div>
                          <MiniBar value={m.wr} max={100} color={m.color} height={4} />
                        </div>
                      </div>
                    ))}
                  </div>
                </Section>
              </div>
            </div>
      )}

      {/* ════════════ FINAL BOSS TAB ══════════════════════════════════════════ */}
      {tab === "boss" && (
        !gate
          ? <div className="bg-[#111111] border border-[#333333] rounded p-8 max-w-lg mx-auto mt-6">
              <div className="text-center mb-8">
                <div className="text-5xl mb-4">👑</div>
                <h3 className="text-[#C9A84C] font-bold text-lg mb-2">Final Boss — Locked</h3>
                <p className="text-[#555555] text-sm leading-relaxed">A mentor doesn't speak until they've seen enough to say something true.</p>
              </div>
              <GBar label="Backtests required"   n={bt.length}   req={GATE_BACKTEST} />
              <GBar label="Live trades required" n={live.length} req={GATE_LIVE} />
            </div>
          : <div className="space-y-4">

              {/* Execution gap */}
              <div className="bg-[#0D0D0D] border border-[#C9A84C] rounded p-5">
                <div className="text-[#C9A84C] text-xs font-bold uppercase tracking-wider mb-4">Execution Gap — Backtest vs Live</div>
                <div className="grid grid-cols-4 gap-4 mb-4">
                  {[
                    { label:"Live Win Rate",     value:`${lv.wr.toFixed(1)}%`,  color: lv.wr >= 50 ? "#3DAA6A" : "#CC4444" },
                    { label:"Backtest Win Rate", value:`${bv.wr.toFixed(1)}%`,  color: bv.wr >= 50 ? "#3DAA6A" : "#CC4444" },
                    { label:"Live Avg RR",       value: lv.avgRR.toFixed(2),    color:"#C9A84C" },
                    { label:"Backtest Avg RR",   value: bv.avgRR.toFixed(2),    color:"#C9A84C" },
                  ].map(item => (
                    <div key={item.label}>
                      <div className="text-[#444444] text-xs uppercase tracking-wider mb-2">{item.label}</div>
                      <div className="text-2xl font-bold" style={{ color: item.color }}>{item.value}</div>
                    </div>
                  ))}
                </div>
                {(() => {
                  const gap = (bv.wr - lv.wr).toFixed(1)
                  if (gap > 10) return <p className="text-[#CC4444] text-xs font-bold">⚠ {gap}% gap — strategy works in backtest, not live. This is a psychology problem.</p>
                  if (gap > 0)  return <p className="text-[#886600] text-xs font-bold">↑ {gap}% gap — small difference. Could be normal variance.</p>
                  return <p className="text-[#3DAA6A] text-xs font-bold">✓ Live matches or exceeds backtest. You are executing well.</p>
                })()}
              </div>

              {aiLoading && (
                <div className="bg-[#111111] border border-[#222222] rounded p-12 text-center">
                  <div className="text-4xl mb-4 animate-pulse">👑</div>
                  <p className="text-[#C9A84C] font-bold">Reading your data...</p>
                  <p className="text-[#444444] text-sm mt-2">Live · Backtest · Psychology · Patterns · Gap</p>
                </div>
              )}

              {!aiLoading && aiReport && (
                <div className="bg-[#111111] border border-[#222222] rounded p-6">
                  <div className="flex items-center gap-2 mb-4 border-b border-[#222222] pb-3">
                    <span className="text-lg">👑</span>
                    <div className="text-[#C9A84C] text-xs font-bold uppercase tracking-wider">Final Boss Report</div>
                  </div>
                  <div className="text-[#CCCCCC] text-sm leading-relaxed whitespace-pre-wrap">{aiReport}</div>
                </div>
              )}

              {!aiLoading && !aiReport && (
                <div className="text-center py-12">
                  <div className="text-5xl mb-4">👑</div>
                  <p className="text-[#444444] text-sm mb-6">Gate is open. Ready when you are.</p>
                  <button onClick={runBoss}
                    className="px-6 py-3 bg-[#C9A84C] text-[#0D0D0D] rounded text-sm font-bold hover:bg-[#E0BC5C]">
                    👑 Run Final Boss Analysis
                  </button>
                </div>
              )}
            </div>
      )}
    </div>
  )
}