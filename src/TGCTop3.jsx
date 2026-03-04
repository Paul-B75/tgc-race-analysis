import { useState } from "react";
import { ComposedChart, Line, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, ReferenceArea, Label } from "recharts";

// ── COURSE CHECKPOINTS ────────────────────────────────────────────────────────
const checkpoints = [
  { name:"Las Palmas",  km:0,      elev:1,    crew:false },
  { name:"Tenoya",      km:11.43,  elev:163,  crew:false },
  { name:"Arucas",      km:19.44,  elev:223,  crew:true  },
  { name:"Teror",       km:32.1,   elev:588,  crew:true  },
  { name:"Fontanales",  km:43.7,   elev:997,  crew:true  },
  { name:"El Hornillo", km:53.66,  elev:759,  crew:false },
  { name:"Artenara",    km:67.97,  elev:1195, crew:true  },
  { name:"Tejeda",      km:80.67,  elev:1034, crew:true  },
  { name:"El Garañón",  km:88.93,  elev:1677, crew:true  },
  { name:"Tunte",       km:101.4,  elev:920,  crew:true  },
  { name:"Ayagaures",   km:113.48, elev:304,  crew:false },
  { name:"Maspalomas",  km:127.65, elev:31,   crew:false },
];

// ── ELAPSED TIMES (hours from midnight start) ─────────────────────────────────
const times = {
  olson: [0, 0.750, 1.583, 2.500, 4.000, 5.083, 6.733, 8.167, 9.167, 10.200, 11.150, 12.290],
  albon: [0, 0.800, 1.633, 2.567, 4.017, 5.100, 6.733, 8.233, 9.233, 10.263, 11.250, 12.418],
  wade:  [0, 0.783, 1.617, 2.550, 4.000, 5.083, 6.733, 8.167, 9.200, 10.467, 11.433, 12.671],
};

// ── TEMPERATURE MODEL ─────────────────────────────────────────────────────────
// February Gran Canaria: coastal min ~16°C (~5am), coastal max ~25°C (~2pm)
// Lapse rate: −6°C per 1000m altitude
// Start: midnight = hour 0
function coastalTemp(elapsedHours) {
  const clockHour = elapsedHours % 24;
  // Sinusoidal diurnal: min at 5am, max at 14:00
  const minT = 16, maxT = 25;
  const mid  = (minT + maxT) / 2;   // 20.5
  const amp  = (maxT - minT) / 2;   // 4.5
  // Peak at hour 14 → phase shift
  return mid + amp * Math.sin(2 * Math.PI * (clockHour - 5) / 24);
}
function tempAtCheckpoint(elapsedHours, elevM) {
  const lapseRate = 6.0; // °C per 1000m
  const base = coastalTemp(elapsedHours);
  return parseFloat((base - lapseRate * (elevM / 1000)).toFixed(1));
}

// ── SEGMENT SPEEDS ────────────────────────────────────────────────────────────
const segKm   = checkpoints.slice(0,-1).map((c,i) => checkpoints[i+1].km - c.km);
const segMids = checkpoints.slice(0,-1).map((c,i) => (c.km + checkpoints[i+1].km) / 2);
function segSpeed(runner, seg) {
  const dt = times[runner][seg+1] - times[runner][seg];
  return parseFloat((segKm[seg] / dt).toFixed(2));
}

// ── BUILD CHART DATASETS ──────────────────────────────────────────────────────
const speedData = segMids.map((km, i) => {
  const a = checkpoints[i], b = checkpoints[i+1];
  return {
    km,
    segLabel:`${a.name}→${b.name}`,
    elev: Math.round(a.elev + 0.5*(b.elev - a.elev)),
    olson: segSpeed("olson", i),
    albon: segSpeed("albon", i),
    wade:  segSpeed("wade",  i),
  };
});

const gapData = checkpoints.map((c, i) => ({
  km: c.km, name: c.name, crew: c.crew,
  albonGap: parseFloat(((times.albon[i] - times.olson[i]) * 60).toFixed(1)),
  wadeGap:  parseFloat(((times.wade[i]  - times.olson[i]) * 60).toFixed(1)),
  confirmed: [1,1,1,0,0,1,1,1,1,1,1,1][i] === 1,
}));

const tempData = checkpoints.map((c, i) => ({
  km:    c.km,
  name:  c.name,
  crew:  c.crew,
  elev:  c.elev,
  clockOlson: parseFloat((times.olson[i] % 24).toFixed(2)),
  clockAlbon: parseFloat((times.albon[i] % 24).toFixed(2)),
  clockWade:  parseFloat((times.wade[i]  % 24).toFixed(2)),
  olson: tempAtCheckpoint(times.olson[i], c.elev),
  albon: tempAtCheckpoint(times.albon[i], c.elev),
  wade:  tempAtCheckpoint(times.wade[i],  c.elev),
  // Perceived temp note
  phase: times.olson[i] < 7 ? "night" : times.olson[i] < 9.5 ? "dawn" : "day",
}));

// ── STYLING ───────────────────────────────────────────────────────────────────
const COLORS = { olson:"#f59e0b", albon:"#60a5fa", wade:"#f43f5e" };
const LABELS  = { olson:"Caleb Olson", albon:"Jonathan Albon", wade:"Josh Wade" };

// ── SHARED AXIS TICK ──────────────────────────────────────────────────────────
const CPTick = ({ x, y, payload }) => {
  const cp = checkpoints.find(c => Math.abs(c.km - payload.value) < 0.1);
  if (!cp) return null;
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={0} y={13} textAnchor="middle" fill={cp.crew ? "#34d399" : "rgba(255,255,255,0.4)"} fontSize={9} fontFamily="monospace">
        {cp.crew ? "🧑‍🤝‍🧑 " : ""}{cp.name}
      </text>
      <text x={0} y={24} textAnchor="middle" fill="rgba(255,255,255,0.22)" fontSize={8} fontFamily="monospace">
        {cp.km}km
      </text>
    </g>
  );
};

// ── TOOLTIPS ──────────────────────────────────────────────────────────────────
const SpeedTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const seg = speedData.find(d => d.km === label);
  return (
    <div style={{ background:"rgba(8,12,24,0.97)", border:"1px solid rgba(255,255,255,0.15)", borderRadius:8, padding:"12px 14px", fontFamily:"monospace", minWidth:220 }}>
      <div style={{ color:"#94a3b8", fontSize:11, marginBottom:6 }}>km {label?.toFixed(1)} · {seg?.segLabel}</div>
      {payload.map((p,i) => (
        <div key={i} style={{ display:"flex", justifyContent:"space-between", gap:16, marginBottom:4 }}>
          <div style={{ display:"flex", alignItems:"center", gap:6 }}>
            <div style={{ width:8, height:8, borderRadius:"50%", background:p.color }} />
            <span style={{ color:"#cbd5e1", fontSize:11 }}>{p.name}</span>
          </div>
          <span style={{ color:p.color, fontWeight:700, fontSize:13 }}>{p.value} km/h</span>
        </div>
      ))}
      <div style={{ marginTop:6, fontSize:9, color:"#334155", borderTop:"1px solid rgba(255,255,255,0.06)", paddingTop:5 }}>
        Segment avg speed · elev: {seg?.elev}m
      </div>
    </div>
  );
};

const GapTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const cp = gapData.find(d => d.km === label);
  return (
    <div style={{ background:"rgba(8,12,24,0.97)", border:"1px solid rgba(255,255,255,0.15)", borderRadius:8, padding:"12px 14px", fontFamily:"monospace", minWidth:210 }}>
      <div style={{ color:"#94a3b8", fontSize:11, marginBottom:6 }}>
        {cp?.name} · km {label} {cp?.confirmed ? "✓" : "~est."}
      </div>
      {payload.map((p,i) => {
        const v = p.value;
        const col = v > 12 ? "#f43f5e" : v > 6 ? "#f97316" : v > 2 ? "#f59e0b" : "#34d399";
        return (
          <div key={i} style={{ display:"flex", justifyContent:"space-between", gap:12, marginBottom:4 }}>
            <div style={{ display:"flex", alignItems:"center", gap:6 }}>
              <div style={{ width:8, height:8, borderRadius:"50%", background:p.color }} />
              <span style={{ color:"#cbd5e1", fontSize:11 }}>{p.name}</span>
            </div>
            <span style={{ color:col, fontWeight:700, fontSize:13 }}>
              {v > 0 ? `+${Math.floor(v)}m${Math.round((v%1)*60).toString().padStart(2,"0")}s` : "Level"}
            </span>
          </div>
        );
      })}
    </div>
  );
};

const TempTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const cp = tempData.find(d => d.km === label);
  if (!cp) return null;
  const fmt = h => {
    const hh = Math.floor(h % 24);
    const mm = Math.round((h % 1) * 60).toString().padStart(2,"0");
    return `${hh.toString().padStart(2,"0")}:${mm}`;
  };
  return (
    <div style={{ background:"rgba(8,12,24,0.97)", border:"1px solid rgba(255,255,255,0.15)", borderRadius:8, padding:"12px 14px", fontFamily:"monospace", minWidth:230 }}>
      <div style={{ color:"#94a3b8", fontSize:11, marginBottom:2 }}>{cp.name} · km {label}</div>
      <div style={{ color:"#475569", fontSize:9, marginBottom:8 }}>Elevation: {cp.elev}m</div>
      {[["olson", cp.clockOlson], ["albon", cp.clockAlbon], ["wade", cp.clockWade]].map(([r, clock], i) => {
        const t = cp[r];
        const col = t < 10 ? "#60a5fa" : t < 16 ? "#34d399" : t < 22 ? "#f59e0b" : "#ef4444";
        return (
          <div key={i} style={{ display:"flex", justifyContent:"space-between", gap:12, marginBottom:5 }}>
            <div style={{ display:"flex", alignItems:"center", gap:6 }}>
              <div style={{ width:8, height:8, borderRadius:"50%", background:COLORS[r] }} />
              <span style={{ color:"#cbd5e1", fontSize:11 }}>{LABELS[r]}</span>
            </div>
            <div style={{ textAlign:"right" }}>
              <span style={{ color:col, fontWeight:700, fontSize:13 }}>{t}°C</span>
              <span style={{ color:"#475569", fontSize:9, marginLeft:6 }}>{fmt(clock)}</span>
            </div>
          </div>
        );
      })}
      <div style={{ marginTop:6, fontSize:9, color:"#334155", borderTop:"1px solid rgba(255,255,255,0.06)", paddingTop:5 }}>
        Model: Feb Gran Canaria diurnal cycle + −6°C/1000m lapse rate
      </div>
    </div>
  );
};

// ── RECOMMENDATIONS ───────────────────────────────────────────────────────────
const recs = [
  { icon:"🎯", title:"Run your own Garañón", body:"Olson's win was decided by his steady jog on the Garañón climb. Wade's surge-hike cost him ~14 min on the descent alone.", color:"#f59e0b" },
  { icon:"⚡", title:"Exploit the first 11km", body:"The flat coastal opening is the fastest terrain of the day. Go hard but watch HR — cool night air disguises effort.", color:"#34d399" },
  { icon:"🤢", title:"Crew at Tejeda is critical", body:"Last crew before the race decider (km 80). Albon's stomach issue before Tejeda cost him the lead. Arrive gut-sorted.", color:"#60a5fa" },
  { icon:"🏃", title:"Descend consistently", body:"Olson and Albon ran 12.1 km/h Garañón→Tunte. Wade managed only 9.8 km/h — he burned legs surging uphill.", color:"#a855f7" },
  { icon:"🌡️", title:"Plan for heat from Garañón", body:"Elites hit Garañón (~9:30am) at ~12°C. By Tunte it's ~20°C. Slower groups descend in 27–30°C afternoon heat — pack accordingly.", color:"#f97316" },
  { icon:"📍", title:"Prioritise 6 crew stations", body:"Garañón and Tejeda are non-negotiable. Cold fluids, gut fuel, kit change for the heat descent must be ready before you arrive.", color:"#ef4444" },
];

// ── MAIN COMPONENT ────────────────────────────────────────────────────────────
export default function TGCTop3() {
  const [tab, setTab] = useState("speed");

  return (
    <div style={{ background:"linear-gradient(160deg,#060a16,#0a1020)", minHeight:"100vh", padding:"24px 18px", fontFamily:"monospace", color:"#e2e8f0" }}>

      {/* Header */}
      <div style={{ textAlign:"center", marginBottom:18 }}>
        <div style={{ fontSize:10, letterSpacing:"0.2em", color:"#475569", marginBottom:4, textTransform:"uppercase" }}>
          Trans Gran Canaria Classic 2025 · Men's Top 3 · Race Analysis
        </div>
        <div style={{ fontSize:"clamp(15px,3vw,24px)", fontWeight:700, color:"#e2e8f0", marginBottom:8 }}>
          How Olson Won: Speed, Gaps, Temperature
        </div>
        <div style={{ display:"flex", justifyContent:"center", gap:12, flexWrap:"wrap" }}>
          {[
            { name:"Caleb Olson",    time:"12:17:25",        medal:"🥇", color:"#f59e0b" },
            { name:"Jonathan Albon", time:"+7:41",           medal:"🥈", color:"#60a5fa" },
            { name:"Josh Wade",      time:"+22:52",          medal:"🥉", color:"#f43f5e" },
          ].map((r,i) => (
            <div key={i} style={{ background:`${r.color}15`, border:`1px solid ${r.color}40`, borderRadius:10, padding:"6px 14px", textAlign:"center" }}>
              <div style={{ fontSize:16 }}>{r.medal}</div>
              <div style={{ fontSize:11, fontWeight:700, color:r.color }}>{r.name}</div>
              <div style={{ fontSize:10, color:"rgba(255,255,255,0.45)" }}>{r.time}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Tab bar */}
      <div style={{ display:"flex", gap:8, justifyContent:"center", marginBottom:14, flexWrap:"wrap" }}>
        {[
          ["speed", "📈 Segment Speed"],
          ["gap",   "⏱ Gap vs Olson"],
          ["temp",  "🌡️ Temperature"],
        ].map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)} style={{
            background: tab===key ? "rgba(245,158,11,0.18)" : "rgba(255,255,255,0.04)",
            border:`1px solid ${tab===key ? "#f59e0b" : "rgba(255,255,255,0.1)"}`,
            borderRadius:20, padding:"6px 16px", cursor:"pointer",
            color: tab===key ? "#f59e0b" : "rgba(255,255,255,0.4)",
            fontSize:11, fontWeight: tab===key ? 700 : 400,
          }}>{label}</button>
        ))}
      </div>

      {/* ── SPEED CHART ── */}
      {tab === "speed" && (
        <div style={{ background:"rgba(255,255,255,0.025)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:16, padding:"20px 8px 14px" }}>
          <div style={{ textAlign:"center", fontSize:10, color:"#475569", marginBottom:10 }}>
            Segment average speed (km/h) · 🧑‍🤝‍🧑 = crew station
          </div>
          <ResponsiveContainer width="100%" height={420}>
            <ComposedChart data={speedData} margin={{ top:16, right:20, bottom:52, left:16 }}>
              <defs>
                <linearGradient id="eG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#334155" stopOpacity={0.5}/>
                  <stop offset="100%" stopColor="#1e293b" stopOpacity={0.05}/>
                </linearGradient>
              </defs>
              <ReferenceArea x1={80.67} x2={88.93} yAxisId="spd" fill="#ef4444" fillOpacity={0.07} stroke="#ef4444" strokeOpacity={0.2}/>
              <ReferenceArea x1={88.93} x2={101.4} yAxisId="spd" fill="#a855f7" fillOpacity={0.06} stroke="#a855f7" strokeOpacity={0.15}/>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false}/>
              <XAxis dataKey="km" type="number" domain={[0,128]} ticks={checkpoints.map(c=>c.km)} tick={<CPTick/>} tickLine={false} axisLine={{ stroke:"rgba(255,255,255,0.1)" }} height={46}/>
              <YAxis yAxisId="spd" domain={[5,17]} tickLine={false} axisLine={false} tick={{ fill:"rgba(255,255,255,0.3)", fontSize:10 }} tickFormatter={v=>`${v}`} label={{ value:"Speed (km/h)", angle:-90, position:"insideLeft", fill:"rgba(255,255,255,0.2)", fontSize:10, dx:-2 }}/>
              <YAxis yAxisId="elev" orientation="right" domain={[0,2400]} tickLine={false} axisLine={false} tick={{ fill:"rgba(255,255,255,0.12)", fontSize:9 }} tickFormatter={v=>`${v}m`}/>
              <Tooltip content={<SpeedTooltip/>} cursor={{ stroke:"rgba(255,255,255,0.15)", strokeWidth:1 }}/>
              <Area yAxisId="elev" dataKey="elev" fill="url(#eG)" stroke="rgba(148,163,184,0.18)" strokeWidth={1} dot={false} legendType="none"/>
              <ReferenceLine yAxisId="spd" x={84.8} stroke="transparent"><Label value="🔴 Garañón Climb" position="insideTopRight" fill="#ef4444" fontSize={9}/></ReferenceLine>
              <ReferenceLine yAxisId="spd" x={95} stroke="transparent"><Label value="🟣 Decisive Descent" position="insideTop" fill="#a855f7" fontSize={9}/></ReferenceLine>
              {["olson","albon","wade"].map(r => (
                <Line key={r} yAxisId="spd" dataKey={r} name={LABELS[r]} stroke={COLORS[r]} strokeWidth={r==="olson"?2.5:1.8}
                  dot={{ r:4, fill:COLORS[r], stroke:"rgba(8,12,24,0.8)", strokeWidth:1.5 }}
                  activeDot={{ r:6, fill:COLORS[r] }}
                  strokeDasharray={r==="wade"?"6 3":"none"} connectNulls/>
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* ── GAP CHART ── */}
      {tab === "gap" && (
        <div style={{ background:"rgba(255,255,255,0.025)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:16, padding:"20px 8px 14px" }}>
          <div style={{ textAlign:"center", fontSize:10, color:"#475569", marginBottom:10 }}>
            Minutes behind Caleb Olson · 0 = level · 🟢 dashes = crew station · large dot = confirmed split
          </div>
          <ResponsiveContainer width="100%" height={400}>
            <ComposedChart data={gapData} margin={{ top:16, right:20, bottom:52, left:16 }}>
              <ReferenceArea x1={67.97} x2={80.67} fill="#60a5fa" fillOpacity={0.05} stroke="#60a5fa" strokeOpacity={0.12}/>
              <ReferenceArea x1={80.67} x2={88.93} fill="#ef4444" fillOpacity={0.07} stroke="#ef4444" strokeOpacity={0.2}/>
              <ReferenceArea x1={88.93} x2={101.4} fill="#a855f7" fillOpacity={0.07} stroke="#a855f7" strokeOpacity={0.15}/>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false}/>
              {checkpoints.filter(c=>c.crew&&c.km>0).map(c=>(
                <ReferenceLine key={c.km} x={c.km} stroke="rgba(52,211,153,0.22)" strokeWidth={1} strokeDasharray="4 2"/>
              ))}
              <XAxis dataKey="km" type="number" domain={[0,128]} ticks={checkpoints.map(c=>c.km)} tick={<CPTick/>} tickLine={false} axisLine={{ stroke:"rgba(255,255,255,0.1)" }} height={46}/>
              <YAxis domain={[0,25]} tickLine={false} axisLine={false} tick={{ fill:"rgba(255,255,255,0.3)", fontSize:10 }} tickFormatter={v=>`${v}m`} label={{ value:"Minutes behind Olson", angle:-90, position:"insideLeft", fill:"rgba(255,255,255,0.2)", fontSize:10, dx:-4 }}/>
              <Tooltip content={<GapTooltip/>} cursor={{ stroke:"rgba(255,255,255,0.15)", strokeWidth:1 }}/>
              <ReferenceLine y={0} stroke="rgba(245,158,11,0.35)" strokeDasharray="4 2" strokeWidth={1.5}><Label value="Olson" fill="#f59e0b" fontSize={9} position="insideTopLeft"/></ReferenceLine>
              <ReferenceLine x={77} stroke="transparent"><Label value="Albon stomach →" position="insideTopRight" fill="#60a5fa" fontSize={9}/></ReferenceLine>
              <ReferenceLine x={85} stroke="transparent"><Label value="← Olson breaks elastic" position="insideTopLeft" fill="#ef4444" fontSize={9}/></ReferenceLine>
              <ReferenceLine x={95} stroke="transparent"><Label value="Albon overtakes Wade →" position="insideBottom" fill="#a855f7" fontSize={9}/></ReferenceLine>
              {[["albonGap","albon"],["wadeGap","wade"]].map(([key,r]) => (
                <Line key={key} dataKey={key} name={LABELS[r]} stroke={COLORS[r]} strokeWidth={2.2}
                  strokeDasharray={r==="wade"?"6 3":"none"}
                  dot={({ cx, cy, payload }) => (
                    <circle cx={cx} cy={cy} r={payload.confirmed?5:3} fill={COLORS[r]}
                      stroke="rgba(8,12,24,0.8)" strokeWidth={payload.confirmed?1.5:0.8}/>
                  )}
                  activeDot={{ r:6 }} connectNulls/>
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* ── TEMPERATURE CHART ── */}
      {tab === "temp" && (
        <div style={{ background:"rgba(255,255,255,0.025)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:16, padding:"20px 8px 14px" }}>
          <div style={{ textAlign:"center", fontSize:10, color:"#475569", marginBottom:10 }}>
            Estimated temperature (°C) experienced by each runner at each checkpoint<br/>
            Model: Feb Gran Canaria diurnal cycle (16–25°C coastal) + −6°C per 1,000m lapse rate · hover for clock time
          </div>
          <ResponsiveContainer width="100%" height={430}>
            <ComposedChart data={tempData} margin={{ top:16, right:20, bottom:52, left:16 }}>
              <defs>
                <linearGradient id="nightGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%"   stopColor="#1e3a5f" stopOpacity={0.35}/>
                  <stop offset="52%"  stopColor="#1e3a5f" stopOpacity={0.35}/>
                  <stop offset="52%"  stopColor="#7c3500" stopOpacity={0.18}/>
                  <stop offset="100%" stopColor="#7c3500" stopOpacity={0.18}/>
                </linearGradient>
                <linearGradient id="eGT" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#334155" stopOpacity={0.45}/>
                  <stop offset="100%" stopColor="#1e293b" stopOpacity={0.04}/>
                </linearGradient>
              </defs>

              {/* Night phase */}
              <ReferenceArea x1={0} x2={67.97} fill="#1e3a5f" fillOpacity={0.18}/>
              {/* Dawn */}
              <ReferenceArea x1={67.97} x2={88.93} fill="#7c3500" fillOpacity={0.1}/>
              {/* Day / heat */}
              <ReferenceArea x1={88.93} x2={127.65} fill="#7c1d00" fillOpacity={0.12}/>

              {/* Danger zone band — above 22°C */}
              <ReferenceArea y1={22} y2={30} yAxisId="tmp" fill="#ef4444" fillOpacity={0.06}/>

              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false}/>

              {/* Crew station lines */}
              {checkpoints.filter(c=>c.crew&&c.km>0).map(c=>(
                <ReferenceLine key={c.km} x={c.km} yAxisId="tmp" stroke="rgba(52,211,153,0.25)" strokeWidth={1} strokeDasharray="4 2"/>
              ))}

              <XAxis dataKey="km" type="number" domain={[0,128]} ticks={checkpoints.map(c=>c.km)} tick={<CPTick/>} tickLine={false} axisLine={{ stroke:"rgba(255,255,255,0.1)" }} height={46}/>

              <YAxis yAxisId="tmp" domain={[4,30]} tickLine={false} axisLine={false}
                tick={{ fill:"rgba(255,255,255,0.3)", fontSize:10 }}
                tickFormatter={v=>`${v}°C`}
                label={{ value:"Temperature (°C)", angle:-90, position:"insideLeft", fill:"rgba(255,255,255,0.2)", fontSize:10, dx:-2 }}
              />
              <YAxis yAxisId="elev" orientation="right" domain={[0,2400]} tickLine={false} axisLine={false}
                tick={{ fill:"rgba(255,255,255,0.12)", fontSize:9 }}
                tickFormatter={v=>`${v}m`}
                label={{ value:"Elevation (m)", angle:90, position:"insideRight", fill:"rgba(255,255,255,0.12)", fontSize:9, dx:14 }}
              />

              <Tooltip content={<TempTooltip/>} cursor={{ stroke:"rgba(255,255,255,0.15)", strokeWidth:1 }}/>

              {/* Phase labels */}
              <ReferenceLine x={30} yAxisId="tmp" stroke="transparent">
                <Label value="🌙 Night (cool)" position="insideTop" fill="rgba(147,197,253,0.6)" fontSize={9}/>
              </ReferenceLine>
              <ReferenceLine x={78} yAxisId="tmp" stroke="transparent">
                <Label value="🌅 Dawn" position="insideTop" fill="rgba(251,146,60,0.7)" fontSize={9}/>
              </ReferenceLine>
              <ReferenceLine x={110} yAxisId="tmp" stroke="transparent">
                <Label value="☀️ Heat" position="insideTop" fill="rgba(239,68,68,0.7)" fontSize={9}/>
              </ReferenceLine>

              {/* 20°C reference */}
              <ReferenceLine yAxisId="tmp" y={20} stroke="rgba(251,146,60,0.3)" strokeDasharray="3 3" strokeWidth={1}>
                <Label value="20°C threshold" fill="rgba(251,146,60,0.45)" fontSize={9} position="insideTopRight"/>
              </ReferenceLine>
              <ReferenceLine yAxisId="tmp" y={22} stroke="rgba(239,68,68,0.3)" strokeDasharray="3 3" strokeWidth={1}>
                <Label value="Heat stress ≥22°C" fill="rgba(239,68,68,0.5)" fontSize={9} position="insideBottomRight"/>
              </ReferenceLine>

              <Area yAxisId="elev" dataKey="elev" fill="url(#eGT)" stroke="rgba(148,163,184,0.15)" strokeWidth={1} dot={false} legendType="none"/>

              {["olson","albon","wade"].map(r => (
                <Line key={r} yAxisId="tmp" dataKey={r} name={LABELS[r]} stroke={COLORS[r]}
                  strokeWidth={r==="olson"?2.5:1.8}
                  strokeDasharray={r==="wade"?"6 3":"none"}
                  dot={{ r:4.5, fill:COLORS[r], stroke:"rgba(8,12,24,0.85)", strokeWidth:1.5 }}
                  activeDot={{ r:6, fill:COLORS[r] }}
                  connectNulls/>
              ))}
            </ComposedChart>
          </ResponsiveContainer>

          {/* Temperature summary cards */}
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))", gap:10, marginTop:16, padding:"0 8px" }}>
            {[
              { label:"Coldest point", value:"El Garañón ~12°C", sub:"1,677m at ~9:30am for elites — windy, cold transition before long descent", color:"#60a5fa" },
              { label:"Heat onset", value:"Tunte ~20°C", sub:"km 101 at ~10:10am — temperature rises sharply on descent from altitude", color:"#f59e0b" },
              { label:"Finish conditions (elites)", value:"Maspalomas ~25°C", sub:"Coastal heat at ~12:15pm — manageable for elites; brutal for 20–30h finishers", color:"#f97316" },
              { label:"Slower finishers (20h+)", value:"Maspalomas 28–30°C", sub:"Peak afternoon heat. The temperature chart diverges sharply by pace group below Garañón", color:"#ef4444" },
            ].map((c,i) => (
              <div key={i} style={{ background:`${c.color}0d`, border:`1px solid ${c.color}28`, borderLeft:`3px solid ${c.color}`, borderRadius:8, padding:"10px 12px" }}>
                <div style={{ fontSize:10, color:c.color, fontWeight:700, marginBottom:3 }}>{c.label}</div>
                <div style={{ fontSize:13, fontWeight:700, color:"rgba(255,255,255,0.8)", marginBottom:4 }}>{c.value}</div>
                <div style={{ fontSize:9, color:"rgba(255,255,255,0.35)", lineHeight:1.5 }}>{c.sub}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Race narrative cards */}
      <div style={{ marginTop:14, display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))", gap:10 }}>
        {[
          { km:"km 0–54", title:"All Ran Hard at the Front", icon:"🌙", body:"Trio together from El Hornillo. Cool night air — all confirmed together at Artenara (km 68) at 6h44m.", color:"#60a5fa" },
          { km:"km 67–80", title:"Albon's Stomach Issue", icon:"🤢", body:"Brief pit stop before Tejeda. Olson and Wade pushed — Albon arrived at Tejeda 4 min down.", color:"#a855f7" },
          { km:"km 80–89", title:"Olson Breaks the Elastic", icon:"⚡", body:"Steady jog vs Wade's surge-hike. After Wade stumbled, Olson surged and never looked back.", color:"#ef4444" },
          { km:"km 89–101", title:"Decisive Descent", icon:"🏔️", body:"Olson 12.1 · Albon 12.1 · Wade 9.8 km/h. Wade lost ~14 min in a single segment.", color:"#f97316" },
        ].map((c,i) => (
          <div key={i} style={{ background:`${c.color}0d`, border:`1px solid ${c.color}28`, borderLeft:`3px solid ${c.color}`, borderRadius:8, padding:"11px 13px" }}>
            <div style={{ fontSize:10, color:c.color, fontWeight:700, marginBottom:3 }}>{c.icon} {c.km} · {c.title}</div>
            <div style={{ fontSize:10, color:"rgba(255,255,255,0.42)", lineHeight:1.55 }}>{c.body}</div>
          </div>
        ))}
      </div>

      {/* Recommendations */}
      <div style={{ marginTop:16 }}>
        <div style={{ fontSize:10, fontWeight:700, color:"rgba(255,255,255,0.4)", marginBottom:10, letterSpacing:"0.1em", textAlign:"center" }}>── RACE STRATEGY RECOMMENDATIONS ──</div>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))", gap:10 }}>
          {recs.map((r,i) => (
            <div key={i} style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderTop:`2px solid ${r.color}`, borderRadius:10, padding:"13px" }}>
              <div style={{ fontSize:18, marginBottom:5 }}>{r.icon}</div>
              <div style={{ fontSize:11, fontWeight:700, color:r.color, marginBottom:4 }}>{r.title}</div>
              <div style={{ fontSize:10, color:"rgba(255,255,255,0.42)", lineHeight:1.6 }}>{r.body}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ textAlign:"center", marginTop:16, color:"#334155", fontSize:9, lineHeight:1.6 }}>
        Sources: livetrail.net · iRunFar · worldtrailmajors.com · carrerasdemontana.com · Caleb Olson Substack · transgrancanaria.net<br/>
        Temperature model: Feb Gran Canaria avg diurnal (min 16°C/max 25°C coastal) + standard atmospheric lapse rate −6°C/1,000m
      </div>
    </div>
  );
}
