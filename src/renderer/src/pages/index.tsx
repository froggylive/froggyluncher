import { useEffect, useMemo, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { api } from '../lib/api'
import type { AppBootstrap, DiagnosticResult, DownloadSummary, GameInstance, InstallProgress, JavaInstallation, MinecraftVersionManifestV2, PlayerProfile } from '@shared/types'
import {
  Play, FolderOpen, RefreshCw, Plus, Trash2, HardDrive, Cpu, Shield, Clock, Download, Package, CheckCircle2, AlertTriangle, XCircle, ExternalLink, Save, UserPlus, Monitor, Globe, Music2, Link2, Image as ImageIcon, Search, Server, Folder, Settings2, Gauge, Hammer, StopCircle, User
} from 'lucide-react'

export function ModsPage({ boot }: { boot: AppBootstrap | null }) {
  const [query, setQuery] = useState('sodium')
  const [hits, setHits] = useState<any[]>([])
  const [installed, setInstalled] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const inst = boot?.instances.find(i=>i.id===boot.activeInstanceId) || boot?.instances[0]
  const refreshInstalled = async () => { if(!inst) return setInstalled([]); try { setInstalled(await (api as any).modsListInstalled({ instanceId: inst.id })) } catch {} }
  const search = async () => { setLoading(true); setMsg(null); try { const r = await (api as any).modsSearch({ query, mcVersion: inst?.minecraftVersion, loader: inst?.loader === 'vanilla' ? undefined : inst?.loader }); setHits(r.hits||[]) } catch(e:any){ setMsg(e?.message||String(e)) } finally { setLoading(false) } }
  const install = async (slug:string) => { if(!inst) return setMsg('Select an instance first.'); setMsg(`Installing ${slug}...`); try { const r = await (api as any).modsInstall({ instanceId: inst.id, slug }); setMsg(`Installed: ${r.file}`); await refreshInstalled() } catch(e:any){ setMsg(`Install failed: ${e?.message||String(e)}`) } }
  const toggle = async (m:any) => { if(!inst) return; await (api as any).modsToggle({ instanceId: inst.id, fileName: m.name, enabled: !m.enabled }); await refreshInstalled() }
  const remove = async (m:any) => { if(!inst) return; if(!confirm(`Remove ${m.name}? A backup will be created.`)) return; await (api as any).modsRemove({ instanceId: inst.id, fileName: m.name }); await refreshInstalled() }
  useEffect(()=>{ void search(); void refreshInstalled() }, [inst?.id])
  return (
    <div>
      <div className="page-header"><div><div className="page-kicker">Library</div><h1 className="page-title">Mods</h1><p className="page-subtitle">Real Modrinth search/install plus installed-mod management for the active instance ({inst ? `${inst.name} · ${inst.minecraftVersion} · ${inst.loader}` : 'no instance selected'}).</p></div></div>
      {msg && <div className="notice" style={{marginBottom:16}}>{msg}</div>}
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header"><div style={{display:'flex', gap:10, width:'100%'}}><input className="input" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search mods..." /><button className="btn btn-primary" onClick={search} disabled={loading}><Search size={16}/> {loading?'Searching...':'Search'}</button></div></div>
          <div className="panel-body"><div className="list">
            {hits.map(h => (<div className="list-row" key={h.projectId}><div style={{width:40,height:40,borderRadius:10,overflow:'hidden',background:'#1a1a1a',border:'1px solid var(--panel-border)',flexShrink:0}}>{h.iconUrl ? <img src={h.iconUrl} alt="" style={{width:'100%',height:'100%',objectFit:'cover'}}/> : null}</div><div style={{flex:1,minWidth:0}}><div className="list-title">{h.title}</div><div className="list-sub" style={{whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{h.description}</div></div><button className="btn btn-sm" onClick={()=>install(h.slug)}><Download size={14}/> Install</button></div>))}
            {hits.length===0 && <div className="empty"><div className="empty-title">No results</div><div className="empty-sub">Search Modrinth mods for your active instance.</div></div>}
          </div></div>
        </div>
        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Installed Mods</h3><div className="panel-sub">{installed.length} file(s) in instance mods folder</div></div><button className="btn btn-sm" onClick={refreshInstalled}>Refresh</button></div>
          <div className="panel-body"><div className="list">
            {installed.map(m => (<div className="list-row" key={m.name}><div className="list-icon"><Package size={18}/></div><div style={{flex:1,minWidth:0}}><div className="list-title" style={{whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{m.name}</div><div className="list-sub">{m.enabled ? 'Enabled' : 'Disabled'}</div></div><button className="btn btn-sm" onClick={()=>toggle(m)}>{m.enabled?'Disable':'Enable'}</button><button className="btn btn-sm" onClick={()=>remove(m)}><Trash2 size={14}/></button></div>))}
            {installed.length===0 && <div className="empty"><div className="empty-title">No mods installed</div><div className="empty-sub">Install from Modrinth or add files to the mods folder.</div></div>}
          </div></div>
        </div>
      </div>
    </div>
  )
}


const RPC_PRESETS: any[] = [
  { id:'froggy-default', name:'FROGGY Default', config:{ applicationName:'FROGGY Launcher', details:'Playing Minecraft', state:'In FROGGY Launcher', largeImageKey:'froggy', largeImageText:'FROGGY Launcher', smallImageKey:'', smallImageText:'', showElapsedTime:true, startTimestampMode:'session', showServerInfo:true, hideServerIp:false, showWhenMinecraftClosed:true, buttons:[{label:'About FROGGY Launcher',url:'https://github.com/',enabled:false},{label:'Join FROGGY Discord',url:'https://discord.gg/',enabled:false}] } },
  { id:'survival', name:'Minecraft Survival', config:{ details:'Surviving in Minecraft', state:'Singleplayer Survival', largeImageKey:'froggy', largeImageText:'FROGGY Launcher', smallImageKey:'minecraft', smallImageText:'Minecraft', showElapsedTime:true, startTimestampMode:'session', showServerInfo:false, hideServerIp:true, showWhenMinecraftClosed:true, buttons:[{label:'About FROGGY Launcher',url:'https://github.com/',enabled:false},{label:'Join FROGGY Discord',url:'https://discord.gg/',enabled:false}] } },
  { id:'multiplayer', name:'Minecraft Multiplayer', config:{ details:'Playing Minecraft', state:'Multiplayer', largeImageKey:'froggy', largeImageText:'FROGGY Launcher', smallImageKey:'minecraft', smallImageText:'Minecraft', showElapsedTime:true, startTimestampMode:'session', showServerInfo:true, hideServerIp:false, showWhenMinecraftClosed:true, buttons:[{label:'About FROGGY Launcher',url:'https://github.com/',enabled:false},{label:'Join FROGGY Discord',url:'https://discord.gg/',enabled:false}] } },
  { id:'singleplayer', name:'Minecraft Singleplayer', config:{ details:'Playing Minecraft', state:'Singleplayer', largeImageKey:'froggy', largeImageText:'FROGGY Launcher', smallImageKey:'minecraft', smallImageText:'Minecraft', showElapsedTime:true, startTimestampMode:'session', showServerInfo:false, hideServerIp:true, showWhenMinecraftClosed:true, buttons:[{label:'About FROGGY Launcher',url:'https://github.com/',enabled:false},{label:'Join FROGGY Discord',url:'https://discord.gg/',enabled:false}] } },
  { id:'pvp', name:'FROGGY PvP', config:{ details:'PvP on Minecraft', state:'Dominating the arena', largeImageKey:'froggy', largeImageText:'FROGGY Launcher', smallImageKey:'minecraft', smallImageText:'PvP Mode', showElapsedTime:true, startTimestampMode:'session', showServerInfo:true, hideServerIp:true, showWhenMinecraftClosed:true, buttons:[{label:'About FROGGY Launcher',url:'https://github.com/',enabled:false},{label:'Join FROGGY Discord',url:'https://discord.gg/',enabled:false}] } },
  { id:'premium', name:'FROGGY Premium', config:{ details:'Using FROGGY Premium', state:'Playing Minecraft in style', largeImageKey:'froggy', largeImageText:'FROGGY Premium Launcher', smallImageKey:'minecraft', smallImageText:'Minecraft', showElapsedTime:true, startTimestampMode:'session', showServerInfo:true, hideServerIp:false, showWhenMinecraftClosed:true, buttons:[{label:'About FROGGY Launcher',url:'https://github.com/',enabled:false},{label:'Join FROGGY Discord',url:'https://discord.gg/',enabled:false}] } },
]

export function CustomRpcPage() {
  const [cfg, setCfg] = useState<any>(null)
  const [status, setStatus] = useState<any>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [savedPresets, setSavedPresets] = useState<any[]>(() => {
    try { return JSON.parse(localStorage.getItem('froggy.rpc.presets') || '[]') } catch { return [] }
  })
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => { (async()=>{ try { const r = await (api as any).rpcGet(); setCfg(r.config); setStatus(r.status) } catch(e:any){ setMsg(e?.message||String(e)) } })() }, [])
  useEffect(() => { const t = setInterval(()=> setElapsed(e=>e+1), 1000); return ()=>clearInterval(t) }, [])
  const saveLocalPresets = (list:any[]) => { setSavedPresets(list); localStorage.setItem('froggy.rpc.presets', JSON.stringify(list)) }
  const set = (patch:any) => setCfg((c:any)=>({ ...c, ...patch }))
  const setBtn = (i:number, patch:any) => setCfg((c:any)=>{ const buttons=[...(c.buttons||[])]; buttons[i]={...(buttons[i]||{label:'',url:'',enabled:false}), ...patch}; return { ...c, buttons } })
  const applyPreset = (p:any) => setCfg((c:any)=>({ ...c, ...p.config, presetId:p.id }))
  const saveProfile = async () => {
    try {
      setMsg(null)
      const r = await (api as any).rpcSave(cfg)
      setCfg(r.config); setStatus(r.status); setMsg('RPC profile saved and applied.')
    } catch(e:any){ setMsg(e?.message||String(e)) }
  }
  const applyNow = async () => {
    try { setMsg(null); const r = await (api as any).rpcApply(); setCfg(r.config); setStatus(r.status); setMsg('RPC applied.') } catch(e:any){ setMsg(e?.message||String(e)) }
  }
  const reconnect = async () => { try { setMsg(null); const r = await (api as any).rpcReconnect(); setStatus(r.status); setMsg('Reconnect attempted.') } catch(e:any){ setMsg(e?.message||String(e)) } }
  const saveAsPreset = () => {
    const name = prompt('Preset name?'); if (!name) return
    const p = { id: crypto.randomUUID(), name, config: { ...cfg } }
    saveLocalPresets([...savedPresets, p]); setMsg(`Preset "${name}" saved.`)
  }
  const exportPresets = async () => {
    const data = JSON.stringify(savedPresets, null, 2)
    await navigator.clipboard.writeText(data); setMsg('Presets copied to clipboard (JSON).')
  }
  const importPresets = () => {
    const raw = prompt('Paste presets JSON'); if (!raw) return
    try { const arr = JSON.parse(raw); if (!Array.isArray(arr)) throw new Error('JSON must be an array'); saveLocalPresets([...savedPresets, ...arr]); setMsg('Presets imported.') } catch(e:any){ setMsg(e?.message||String(e)) }
  }
  if (!cfg) return <div className="panel"><div className="panel-body">Loading RPC settings...</div></div>
  const previewStart = cfg.showElapsedTime ? (cfg.startTimestampMode === 'custom' && cfg.customStartTimestamp ? new Date(cfg.customStartTimestamp) : new Date(Date.now() - elapsed*1000)) : null
  const elapsedText = previewStart ? `${Math.floor((Date.now()-previewStart.getTime())/60000)}:${String(Math.floor(((Date.now()-previewStart.getTime())/1000)%60)).padStart(2,'0')} elapsed` : ''
  return (
    <div>
      <div className="page-header"><div><div className="page-kicker">Community</div><h1 className="page-title">Custom RPC</h1><p className="page-subtitle">Customize your Discord Rich Presence for FROGGY Launcher. Preview updates instantly; Apply/Save pushes it to Discord when connected.</p></div></div>
      {msg && <div className="notice" style={{marginBottom:16}}>{msg}</div>}
      <div className="grid-2">
        <div style={{display:'grid', gap:16}}>
          <div className="setting-card">
            <h3 className="setting-card-title">Discord Connection</h3>
            <p className="setting-card-sub">Uses official Discord RPC (local Discord desktop client). No Discord password or token is requested.</p>
            <div style={{display:'flex', gap:8, flexWrap:'wrap', alignItems:'center', marginBottom:12}}>
              <span className={`pill ${status?.ready ? 'ok' : 'warn'}`}>{status?.ready ? 'RPC CONNECTED' : 'RPC NOT CONNECTED'}</span>
              <span className="pill">{cfg.enabled ? 'ENABLED' : 'DISABLED'}</span>
              <span style={{color:'var(--text-muted)', fontSize:12}}>{status?.lastError ? `Error: ${status.lastError}` : 'Discord desktop app must be running.'}</span>
            </div>
            <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
              <button className="btn" onClick={reconnect}>Reconnect</button>
              <button className="btn" onClick={applyNow}>Apply RPC</button>
              <button className="btn btn-primary" onClick={saveProfile}><Save size={16}/> Save Profile</button>
            </div>
            <div className="toggle-row"><div><div className="toggle-label">Enable RPC</div><div className="toggle-desc">Turn Discord Rich Presence on/off.</div></div><label className="toggle"><input type="checkbox" checked={!!cfg.enabled} onChange={e=>set({enabled:e.target.checked})} /><span className="toggle-slider" /></label></div>
            <div className="toggle-row"><div><div className="toggle-label">Auto-connect on launcher startup</div><div className="toggle-desc">Connect RPC when FROGGY starts.</div></div><label className="toggle"><input type="checkbox" checked={!!cfg.autoConnectOnStartup} onChange={e=>set({autoConnectOnStartup:e.target.checked})} /><span className="toggle-slider" /></label></div>
            <div className="toggle-row"><div><div className="toggle-label">Auto-connect when Minecraft starts</div><div className="toggle-desc">Activate RPC on game launch.</div></div><label className="toggle"><input type="checkbox" checked={!!cfg.autoConnectOnMinecraft} onChange={e=>set({autoConnectOnMinecraft:e.target.checked})} /><span className="toggle-slider" /></label></div>
          </div>

          <div className="setting-card">
            <h3 className="setting-card-title">Presets</h3>
            <div className="field"><label>Preset</label>
              <select className="select" value={cfg.presetId || 'froggy-default'} onChange={e=>{ const p=[...RPC_PRESETS,...savedPresets].find(x=>x.id===e.target.value); if(p) applyPreset(p); else set({presetId:e.target.value}) }}>
                {RPC_PRESETS.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                {savedPresets.map(p=><option key={p.id} value={p.id}>{p.name} (Saved)</option>)}
              </select>
            </div>
            <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
              <button className="btn btn-sm" onClick={saveAsPreset}>Save as Preset</button>
              <button className="btn btn-sm" onClick={exportPresets}>Export (Copy JSON)</button>
              <button className="btn btn-sm" onClick={importPresets}>Import JSON</button>
              {savedPresets.find(p=>p.id===cfg.presetId) && <button className="btn btn-sm" onClick={()=>{ saveLocalPresets(savedPresets.filter(p=>p.id!==cfg.presetId)); setMsg('Preset deleted.') }}>Delete Preset</button>}
            </div>
          </div>

          <div className="setting-card">
            <h3 className="setting-card-title">Activity</h3>
            <div className="field"><label>Application Name (preview)</label><input className="input" value={cfg.applicationName} onChange={e=>set({applicationName:e.target.value})} /></div>
            <div className="field"><label>Details</label><input className="input" value={cfg.details} onChange={e=>set({details:e.target.value})} maxLength={128} /></div>
            <div className="field"><label>State</label><input className="input" value={cfg.state} onChange={e=>set({state:e.target.value})} maxLength={128} /></div>
            <div className="field"><label>Large Image Key / URL</label><input className="input" value={cfg.largeImageKey} onChange={e=>set({largeImageKey:e.target.value})} placeholder="froggy (Discord app asset key)" /></div>
            <div className="field"><label>Large Image Text</label><input className="input" value={cfg.largeImageText} onChange={e=>set({largeImageText:e.target.value})} /></div>
            <div className="field"><label>Small Image Key / URL</label><input className="input" value={cfg.smallImageKey} onChange={e=>set({smallImageKey:e.target.value})} placeholder="minecraft" /></div>
            <div className="field"><label>Small Image Text</label><input className="input" value={cfg.smallImageText} onChange={e=>set({smallImageText:e.target.value})} /></div>
            <div className="field-hint">Image keys must exist as assets in the configured Discord application (or supported mp: URLs). The preview shows your configured values.</div>
          </div>

          <div className="setting-card">
            <h3 className="setting-card-title">Time & Server</h3>
            <div className="toggle-row"><div><div className="toggle-label">Show elapsed time</div><div className="toggle-desc">Display session timer on Discord.</div></div><label className="toggle"><input type="checkbox" checked={!!cfg.showElapsedTime} onChange={e=>set({showElapsedTime:e.target.checked})} /><span className="toggle-slider" /></label></div>
            <div className="field"><label>Start timestamp mode</label><select className="select" value={cfg.startTimestampMode} onChange={e=>set({startTimestampMode:e.target.value})}><option value="session">Minecraft session / current session</option><option value="custom">Custom timestamp</option></select></div>
            {cfg.startTimestampMode==='custom' && <div className="field"><label>Custom start (ISO/local)</label><input className="input" type="datetime-local" value={cfg.customStartTimestamp ? new Date(cfg.customStartTimestamp).toISOString().slice(0,16) : ''} onChange={e=>set({customStartTimestamp: e.target.value ? new Date(e.target.value).getTime() : null})} /></div>}
            <div style={{marginBottom:10}}><button className="btn btn-sm" onClick={()=>{ set({startTimestampMode:'session', customStartTimestamp:null}); setElapsed(0) }}>Reset timer</button></div>
            <div className="toggle-row"><div><div className="toggle-label">Show server info</div><div className="toggle-desc">Show multiplayer/server state when detected.</div></div><label className="toggle"><input type="checkbox" checked={!!cfg.showServerInfo} onChange={e=>set({showServerInfo:e.target.checked})} /><span className="toggle-slider" /></label></div>
            <div className="toggle-row"><div><div className="toggle-label">Hide server IP (privacy)</div><div className="toggle-desc">Show "Multiplayer server" instead of IP/domain.</div></div><label className="toggle"><input type="checkbox" checked={!!cfg.hideServerIp} onChange={e=>set({hideServerIp:e.target.checked})} /><span className="toggle-slider" /></label></div>
            <div className="toggle-row"><div><div className="toggle-label">Show launcher status when Minecraft closed</div><div className="toggle-desc">When off, activity is cleared on close.</div></div><label className="toggle"><input type="checkbox" checked={!!cfg.showWhenMinecraftClosed} onChange={e=>set({showWhenMinecraftClosed:e.target.checked})} /><span className="toggle-slider" /></label></div>
          </div>

          <div className="setting-card">
            <h3 className="setting-card-title">Buttons (max 2)</h3>
            {[0,1].map(i => (
              <div key={i} style={{padding:'10px 0', borderBottom: i===0?'1px solid var(--panel-border)':'none'}}>
                <div className="toggle-row" style={{paddingTop:0}}><div><div className="toggle-label">Button {i+1} enabled</div></div><label className="toggle"><input type="checkbox" checked={!!cfg.buttons?.[i]?.enabled} onChange={e=>setBtn(i,{enabled:e.target.checked})} /><span className="toggle-slider" /></label></div>
                <div className="field"><label>Label</label><input className="input" value={cfg.buttons?.[i]?.label||''} onChange={e=>setBtn(i,{label:e.target.value})} maxLength={32} /></div>
                <div className="field"><label>URL (https://)</label><input className="input" value={cfg.buttons?.[i]?.url||''} onChange={e=>setBtn(i,{url:e.target.value})} placeholder="https://..." /></div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="panel" style={{position:'sticky', top:20}}>
            <div className="panel-header"><div><h3 className="panel-title">Live Preview</h3><div className="panel-sub">Local preview of your RPC card. Real Discord activity updates after Apply/Save when Discord is connected.</div></div></div>
            <div className="panel-body">
              <div style={{background:'#111214', border:'1px solid #2a2a2a', borderRadius:16, padding:16, maxWidth:360}}>
                <div style={{fontSize:12, color:'#b5bac1', fontWeight:700, marginBottom:10}}>Playing a game</div>
                <div style={{display:'flex', gap:12}}>
                  <div style={{position:'relative', width:72, height:72, flexShrink:0}}>
                    <div style={{width:72,height:72,borderRadius:12,background:'#1e1f22',border:'1px solid #333',display:'flex',alignItems:'center',justifyContent:'center',overflow:'hidden'}}>
                      {cfg.largeImageKey ? <img src={cfg.largeImageKey.startsWith('http') ? cfg.largeImageKey : ''} alt="" style={{width:'100%',height:'100%',objectFit:'cover'}} onError={(e:any)=>{e.currentTarget.style.display='none'}} /> : null}
                      {!cfg.largeImageKey?.startsWith('http') && <span style={{fontSize:10,color:'#aaa',padding:6,textAlign:'center'}}>{cfg.largeImageKey || 'large image'}</span>}
                    </div>
                    {cfg.smallImageKey ? <div style={{position:'absolute', right:-4, bottom:-4, width:28, height:28, borderRadius:999, background:'#1e1f22', border:'2px solid #111214', overflow:'hidden',display:'flex',alignItems:'center',justifyContent:'center'}}>
                      {cfg.smallImageKey.startsWith('http') ? <img src={cfg.smallImageKey} alt="" style={{width:'100%',height:'100%',objectFit:'cover'}} onError={(e:any)=>{e.currentTarget.style.display='none'}} /> : <span style={{fontSize:7,color:'#aaa'}}>{cfg.smallImageKey.slice(0,4)}</span>}
                    </div> : null}
                  </div>
                  <div style={{minWidth:0}}>
                    <div style={{fontWeight:700, color:'#f2f3f5', fontSize:14, marginBottom:2}}>{cfg.applicationName || 'FROGGY Launcher'}</div>
                    <div style={{fontSize:13, color:'#dbdee1'}}>{cfg.details || 'Playing Minecraft'}</div>
                    <div style={{fontSize:13, color:'#dbdee1'}}>{cfg.state || 'In FROGGY Launcher'}</div>
                    {cfg.showElapsedTime && <div style={{fontSize:12, color:'#b5bac1', marginTop:2}}>{elapsedText}</div>}
                  </div>
                </div>
                <div style={{display:'grid', gap:8, marginTop:14}}>
                  {(cfg.buttons||[]).filter((b:any)=>b.enabled && b.label).slice(0,2).map((b:any,i:number)=>(
                    <div key={i} style={{background:'#4e5058', color:'#fff', borderRadius:8, padding:'10px 12px', textAlign:'center', fontSize:13, fontWeight:600}}>{b.label}</div>
                  ))}
                  {(cfg.buttons||[]).filter((b:any)=>b.enabled && b.label).length===0 && <div style={{color:'#949ba4',fontSize:12}}>No buttons enabled.</div>}
                </div>
              </div>
              <div className="field-hint" style={{marginTop:12}}>Note: "Upload custom images" is limited by Discord RPC (app asset keys / supported URLs). Buttons and images appear on real Discord only when the configured Discord application supports them.</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
export function SimplePage({ title, kicker, subtitle, icon: Icon, actions }: { title: string; kicker: string; subtitle: string; icon: any; actions?: { label: string; to?: string; onClick?: () => void }[] }) {
  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-kicker">{kicker}</div>
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
        <div className="page-actions">
          {actions?.map((a) => a.to ? <NavLink key={a.label} to={a.to} className="btn btn-primary">{a.label}</NavLink> : <button key={a.label} className="btn btn-primary" onClick={a.onClick}>{a.label}</button>)}
        </div>
      </div>
      <div className="panel">
        <div className="panel-body">
          <div className="empty">
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14, color: 'var(--accent)' }}><Icon size={28} /></div>
            <div className="empty-title">{title} is planned in the FROGGY roadmap</div>
            <div className="empty-sub">This section is part of the product architecture and navigation. The foundation keeps it visible so features land in a stable, real UI instead of placeholder screens.</div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function HomePage({
  boot, manifest, manifestError, activeProfile, activeInstance, javas, diag, launchMessage, busyAction,
  onPlay, onInstall, onStop, onCreateInstance, onOpenGameDir, onRefreshManifest,
  installProgress, launchStatus, logs, logsEndRef, isRunning, isInstalling
}: any) {
  const latest = manifest?.latest.release
  const pct = installProgress?.percent ?? 0
  return (
    <div>
      <div className="hero">
        <div className="hero-bg" />
        <div className="hero-overlay" />
        <div className="hero-content">
          <div className="hero-badge"><span style={{ width: 6, height: 6, borderRadius: 99, background: 'var(--accent)', display: 'inline-block' }} /> FROGGY Phase 2</div>
          <h1 className="hero-title">MILLI<span>DA</span></h1>
          <p className="hero-desc">A premium Minecraft launcher with real installation, Java management, and a real launch engine. Install a version, then press Play.</p>
          <div className="hero-actions">
            {!isRunning ? (
              <button className="btn btn-primary play-btn" onClick={onPlay} disabled={busyAction === 'launch' || isInstalling}><Play size={18} fill="currentColor" /> {busyAction === 'launch' ? 'STARTING...' : 'PLAY'}</button>
            ) : (
              <button className="btn btn-primary play-btn" onClick={onStop}><StopCircle size={18} /> STOP GAME</button>
            )}
            <button className="btn" onClick={onInstall} disabled={busyAction === 'install' || isInstalling}><Hammer size={16} /> {isInstalling ? 'INSTALLING...' : 'INSTALL'}</button>
            <button className="btn" onClick={onCreateInstance}><Plus size={16} /> Quick Instance</button>
            <button className="btn btn-ghost" onClick={onOpenGameDir}><FolderOpen size={16} /> Game Folder</button>
          </div>
          <div className="hero-meta">
            <div className="hero-meta-item"><span className="k">Profile:</span> <strong>{activeProfile?.name || 'None'}</strong></div>
            <div className="hero-meta-item"><span className="k">Instance:</span> <strong>{activeInstance?.name || 'Not created'}</strong></div>
            <div className="hero-meta-item"><span className="k">Latest MC:</span> <strong>{latest || (manifestError ? 'Unavailable' : 'Loading...')}</strong></div>
          </div>
        </div>
        <div className="hero-side">
          <div className="hero-side-card">
            <div className="hero-side-label">Active Instance</div>
            <div className="hero-side-value">{activeInstance?.name || 'No instance yet'}</div>
            <div className="hero-side-sub">{activeInstance ? `${activeInstance.minecraftVersion} Â· ${activeInstance.loader}${activeInstance.installedVersionId ? ' Â· installed' : ' Â· not installed'}` : 'Create an instance to start.'}</div>
          </div>
          <div className="hero-side-card">
            <div className="hero-side-label">Java</div>
            <div className="hero-side-value">{javas[0] ? `Java ${javas[0].major || javas[0].version}` : 'Not detected'}</div>
            <div className="hero-side-sub">{javas[0] ? javas[0].path : 'FROGGY can auto-download a managed Java runtime when needed.'}</div>
          </div>
        </div>
      </div>

      {launchMessage && (<div className={`notice ${launchMessage.startsWith('Cannot launch') || launchMessage.startsWith('Install failed') ? 'warn' : ''}`} style={{ marginBottom: 20, whiteSpace: 'pre-wrap' }}><strong>Status:</strong> {launchMessage}</div>)}

      {installProgress && installProgress.stage !== 'idle' && (
        <div className="panel" style={{ marginBottom: 20 }}>
          <div className="panel-header"><div><h3 className="panel-title">Installation</h3><div className="panel-sub">{installProgress.message}</div></div><span className={`pill ${installProgress.stage === 'completed' ? 'ok' : installProgress.stage === 'failed' ? 'error' : installProgress.stage === 'cancelled' ? 'warn' : ''}`}>{installProgress.stage.toUpperCase()}</span></div>
          <div className="panel-body">
            <div style={{ height: 10, background: 'rgba(255,255,255,0.08)', borderRadius: 999, overflow: 'hidden' }}><div style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: '100%', background: 'linear-gradient(90deg, var(--accent-2), var(--accent))', transition: 'width 200ms ease' }} /></div>
            <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: 12 }}><span>{pct}%</span><span>{installProgress.download ? `${installProgress.download.completedCount}/${installProgress.download.tasks.length} files Â· ${(installProgress.download.speedBps/1024/1024).toFixed(2)} MB/s` : ''}</span></div>
          </div>
        </div>
      )}

      <div className="grid-2">
        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Game Console</h3><div className="panel-sub">Live Minecraft process output and launcher status.</div></div><span className={`pill ${launchStatus?.state === 'running' ? 'ok' : launchStatus?.state === 'crashed' ? 'error' : ''}`}>{(launchStatus?.state || 'idle').toUpperCase()}</span></div>
          <div className="panel-body" style={{ padding: 0 }}>
            <div style={{ height: 260, overflow: 'auto', padding: 16, fontFamily: 'Consolas, ui-monospace, monospace', fontSize: 12, lineHeight: 1.6, background: 'rgba(0,0,0,0.22)', borderRadius: '0 0 18px 18px' }}>
              {logs.length === 0 ? <div style={{ color: 'var(--text-muted)' }}>No logs yet. Press Play to start Minecraft.</div> : logs.map((l: string, i: number) => <div key={i} style={{ whiteSpace: 'pre-wrap', color: l.includes('[ERR]') || l.toLowerCase().includes('error') ? '#ffb0b8' : '#d4d4d4' }}>{l}</div>)}
              <div ref={logsEndRef} />
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Readiness</h3><div className="panel-sub">Real checks from your machine.</div></div><button className="btn btn-sm" onClick={onRefreshManifest}><RefreshCw size={14} /> Refresh catalog</button></div>
          <div className="panel-body">
            {manifestError && <div className="notice warn" style={{ marginBottom: 14 }}><strong>Manifest error:</strong> {manifestError}</div>}
            <div className="list">
              {(diag?.checks || []).map((c: any) => (
                <div className="list-row" key={c.id}>
                  <div className="list-icon">{c.status === 'ok' ? <CheckCircle2 size={18} /> : c.status === 'warn' ? <AlertTriangle size={18} /> : <XCircle size={18} />}</div>
                  <div style={{ minWidth: 0 }}><div className="list-title">{c.label}</div><div className="list-sub" style={{ whiteSpace: 'pre-wrap' }}>{c.message}</div></div>
                  <div className="list-meta"><span className={`pill ${c.status}`}>{c.status.toUpperCase()}</span></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function InstancesPage({ boot, manifest, refresh, installProgress, onInstall }: { boot: AppBootstrap | null; manifest: MinecraftVersionManifestV2 | null; refresh: () => Promise<any>; installProgress?: InstallProgress | null; onInstall?: (id: string) => Promise<void> }) {
  const [name, setName] = useState('')
  const [version, setVersion] = useState('')
  const [loader, setLoader] = useState<'vanilla'|'fabric'>('vanilla')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const versions = useMemo(() => (manifest?.versions || []).filter(v => v.type === 'release').slice(0, 80), [manifest])
  useEffect(() => { if (!version && manifest?.latest.release) setVersion(manifest.latest.release) }, [manifest, version])

  const create = async () => {
    if (!name.trim() || !version) { setMsg('Name and Minecraft version are required.'); return }
    setBusy(true); setMsg(null)
    try {
      await api.createInstance({ name: name.trim(), minecraftVersion: version, loader })
      setName(''); await refresh()
      setMsg('Instance created. Use Install to download Minecraft files, then Play.')
    } catch (e: any) { setMsg(e?.message || String(e)) }
    finally { setBusy(false) }
  }
  const remove = async (id: string) => { if (!confirm('Remove this instance from FROGGY? Files remain on disk for safety.')) return; await api.deleteInstance(id); await refresh() }
  const setActive = async (id: string) => { await api.setActiveInstance(id); await refresh() }
  const openFolder = async (id: string) => { await api.openInstanceFolder(id) }

  return (
    <div>
      <div className="page-header">
        <div><div className="page-kicker">Play</div><h1 className="page-title">Instances</h1><p className="page-subtitle">Create isolated Minecraft instances. Install downloads real Minecraft files (client, libraries, assets, natives) and prepares the instance for launch.</p></div>
      </div>
      {installProgress && installProgress.stage !== 'idle' && (
        <div className="notice" style={{ marginBottom: 16 }}><strong>Install:</strong> {installProgress.message} ({installProgress.percent}%)</div>
      )}
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Create Instance</h3><div className="panel-sub">Vanilla and Fabric are supported in this build.</div></div></div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field"><label>Instance name</label><input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Survival 1.21" /></div>
            <div className="field"><label>Minecraft version</label><select className="input" value={version} onChange={e => setVersion(e.target.value)}><option value="">{manifest ? 'Select a version...' : 'Loading versions...'}</option>{versions.map(v => <option key={v.id} value={v.id}>{v.id}</option>)}</select></div>
            <div className="field"><label>Loader</label><select className="input" value={loader} onChange={e => setLoader(e.target.value as any)}><option value="vanilla">Vanilla</option><option value="fabric">Fabric</option><option value="quilt" disabled>Quilt (coming next)</option><option value="forge" disabled>Forge (coming next)</option><option value="neoforge" disabled>NeoForge (coming next)</option></select></div>
            {msg && <div className="notice" style={{ whiteSpace: 'pre-wrap' }}>{msg}</div>}
            <div><button className="btn btn-primary" onClick={create} disabled={busy}><Plus size={16} /> {busy ? 'Creating...' : 'Create Instance'}</button></div>
          </div>
        </div>
        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Your Instances</h3><div className="panel-sub">{boot?.instances.length || 0} instance(s)</div></div></div>
          <div className="panel-body">
            {boot?.instances.length ? (
              <div className="list">
                {boot.instances.map(inst => (
                  <div className="list-row" key={inst.id}>
                    <div className="list-icon"><HardDrive size={18} /></div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="list-title">{inst.name}</div>
                      <div className="list-sub">{inst.minecraftVersion} Â· {inst.loader}{inst.loaderVersion ? ` (${inst.loaderVersion})` : ''} {inst.installedVersionId ? 'Â· installed' : 'Â· not installed'}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      {boot.activeInstanceId === inst.id ? <span className="pill ok">Active</span> : <button className="btn btn-sm" onClick={() => setActive(inst.id)}>Set Active</button>}
                      <button className="btn btn-sm" onClick={() => onInstall?.(inst.id)}><Hammer size={14} /> Install</button>
                      <button className="btn btn-sm" onClick={() => openFolder(inst.id)} title="Open folder"><FolderOpen size={14} /></button>
                      <button className="btn btn-sm" onClick={() => remove(inst.id)} title="Remove"><Trash2 size={14} /></button>
                    </div>
                  </div>
                ))}
              </div>
            ) : <div className="empty"><div className="empty-title">No instances yet</div><div className="empty-sub">Create your first instance, then install and play.</div></div>}
          </div>
        </div>
      </div>
    </div>
  )
}

export function VersionsPage({ manifest, manifestError, refreshManifest }: { manifest: MinecraftVersionManifestV2 | null; manifestError: string | null; refreshManifest: () => Promise<void> }) {
  const [filter, setFilter] = useState('')
  const [kind, setKind] = useState<'release' | 'snapshot' | 'all'>('release')
  const rows = useMemo(() => {
    const list = (manifest?.versions || []).filter(v => kind === 'all' ? true : v.type === kind)
    const q = filter.trim().toLowerCase()
    return (q ? list.filter(v => v.id.toLowerCase().includes(q)) : list).slice(0, 120)
  }, [manifest, filter, kind])

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-kicker">Play</div>
          <h1 className="page-title">Versions</h1>
          <p className="page-subtitle">Browse the official Minecraft version catalog from Mojang. Installation/download orchestration for selected versions is wired through the download manager in Phase 1 completion.</p>
        </div>
        <div className="page-actions">
          <button className="btn" onClick={refreshManifest}><RefreshCw size={16} /> Refresh</button>
        </div>
      </div>
      <div className="panel">
        <div className="panel-header">
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', width: '100%' }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <input className="input" placeholder="Search versions (e.g. 1.21)..." value={filter} onChange={e => setFilter(e.target.value)} />
            </div>
            <select className="input" style={{ width: 180 }} value={kind} onChange={e => setKind(e.target.value as any)}>
              <option value="release">Releases</option>
              <option value="snapshot">Snapshots</option>
              <option value="all">All types</option>
            </select>
          </div>
        </div>
        <div className="panel-body">
          {manifestError && <div className="notice warn" style={{ marginBottom: 14 }}><strong>Manifest error:</strong> {manifestError}</div>}
          {!manifest && !manifestError && <div className="empty"><div className="empty-title">Loading version catalog...</div><div className="empty-sub">Fetching from piston-meta.mojang.com.</div></div>}
          {manifest && (
            <div style={{ overflow: 'auto' }}>
              <table className="table">
                <thead><tr><th>Version</th><th>Type</th><th>Release Date</th><th>Source</th></tr></thead>
                <tbody>
                  {rows.map(v => (
                    <tr key={v.id}>
                      <td style={{ fontWeight: 650, color: 'var(--text)' }}>{v.id} {manifest.latest.release === v.id && <span className="pill ok" style={{ marginLeft: 8 }}>Latest</span>}</td>
                      <td><span className={`pill ${v.type === 'release' ? 'ok' : ''}`}>{v.type}</span></td>
                      <td style={{ color: 'var(--text-muted)' }}>{new Date(v.releaseTime).toLocaleDateString()}</td>
                      <td><button className="btn btn-sm" onClick={() => api.openExternal(v.url)}><ExternalLink size={13} /> Manifest</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ marginTop: 12, color: 'var(--text-muted)', fontSize: 12 }}>Showing {rows.length} of {manifest.versions.length} versions.</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function ResourcePacksPage({ boot }: { boot: AppBootstrap | null }) {
  const active = boot?.instances.find(i => i.id === boot?.activeInstanceId) || boot?.instances[0]
  const sep = active?.gameDirectory?.includes('\\') ? '\\' : '/'
  const openPacks = async () => {
    if (!active) return alert('Create/select an instance first.')
    await api.openPath(`${active.gameDirectory}${sep}resourcepacks`)
  }
  const openShaders = async () => {
    if (!active) return alert('Create/select an instance first.')
    await api.openPath(`${active.gameDirectory}${sep}shaderpacks`)
  }
  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-kicker">Library</div>
          <h1 className="page-title">Resource Packs & Shaders</h1>
          <p className="page-subtitle">Manage resource packs and shader packs for your active instance. Full in-app preview/import/enable-order management is being expanded in Phase 3; folder-level management works now.</p>
        </div>
        <div className="page-actions">
          <button className="btn" onClick={openPacks}><FolderOpen size={16} /> Open Resource Packs</button>
          <button className="btn" onClick={openShaders}><FolderOpen size={16} /> Open Shader Packs</button>
        </div>
      </div>
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Active Instance</h3><div className="panel-sub">Resource packs are scoped per instance for safety.</div></div></div>
          <div className="panel-body">
            {active ? (
              <div className="list">
                <div className="list-row"><div className="list-icon"><Package size={18} /></div><div><div className="list-title">{active.name}</div><div className="list-sub">{active.gameDirectory}</div></div></div>
                <div className="list-row"><div className="list-icon"><ImageIcon size={18} /></div><div><div className="list-title">Resource Packs Folder</div><div className="list-sub">{active.gameDirectory}\\resourcepacks</div></div><div className="list-meta"><button className="btn btn-sm" onClick={openPacks}>Open</button></div></div>
                <div className="list-row"><div className="list-icon"><PaletteIcon /></div><div><div className="list-title">Shader Packs Folder</div><div className="list-sub">{active.gameDirectory}\\shaderpacks</div></div><div className="list-meta"><button className="btn btn-sm" onClick={openShaders}>Open</button></div></div>
              </div>
            ) : <div className="empty"><div className="empty-title">No active instance</div><div className="empty-sub">Create an instance first, then manage its resource packs.</div></div>}
          </div>
        </div>
        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Coming in Phase 3</h3><div className="panel-sub">Planned real capabilities</div></div></div>
          <div className="panel-body">
            <div className="list">
              {['Modrinth/CurseForge pack browsing with supported APIs','Pack previews, metadata, and version compatibility','Enable/disable order and profile export','Shader loader detection (Iris/Oculus) and compatibility checks'].map(t => (
                <div className="list-row" key={t}><div className="list-icon"><CheckCircle2 size={18} /></div><div><div className="list-title">{t}</div></div></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function PaletteIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg> }

export function PerformancePage({ boot, updateSettings }: { boot: AppBootstrap | null; updateSettings: (patch: any) => Promise<void>; systemInfo?: any }) {
  const [sys, setSys] = useState<any>(null)
  const [minRam, setMinRam] = useState(boot?.settings.minecraft.defaultMinRamMb ?? 1024)
  const [maxRam, setMaxRam] = useState(boot?.settings.minecraft.defaultMaxRamMb ?? 4096)
  const [jvm, setJvm] = useState(boot?.settings.minecraft.jvmArgs ?? '')
  const [saved, setSaved] = useState('')

  useEffect(() => { api.getSystemInfo().then(setSys).catch(() => {}) }, [])
  useEffect(() => {
    if (!boot) return
    setMinRam(boot.settings.minecraft.defaultMinRamMb)
    setMaxRam(boot.settings.minecraft.defaultMaxRamMb)
    setJvm(boot.settings.minecraft.jvmArgs)
  }, [boot?.settings.minecraft.defaultMinRamMb, boot?.settings.minecraft.defaultMaxRamMb, boot?.settings.minecraft.jvmArgs])

  const save = async () => {
    const min = Math.max(512, Math.floor(Number(minRam) || 1024))
    const max = Math.max(min, Math.floor(Number(maxRam) || 2048))
    await updateSettings({ minecraft: { ...boot?.settings.minecraft, defaultMinRamMb: min, defaultMaxRamMb: max, jvmArgs: jvm } })
    setSaved('Performance settings saved.')
    setTimeout(() => setSaved(''), 2500)
  }

  const preset = async (name: string) => {
    const total = sys?.totalMemMb || 8192
    const map: Record<string, [number, number, string]> = {
      potato: [512, 1536, '-XX:+UseG1GC -XX:+UnlockExperimentalVMOptions -XX:MaxGCPauseMillis=50'],
      low: [1024, 2048, '-XX:+UseG1GC -XX:+UnlockExperimentalVMOptions -XX:MaxGCPauseMillis=50'],
      balanced: [1024, Math.min(4096, Math.max(2048, Math.floor(total * 0.35))), '-XX:+UseG1GC -XX:+UnlockExperimentalVMOptions -XX:G1NewSizePercent=20 -XX:G1ReservePercent=20'],
      high: [2048, Math.min(8192, Math.max(4096, Math.floor(total * 0.45))), '-XX:+UseG1GC -XX:+UnlockExperimentalVMOptions -XX:G1NewSizePercent=20 -XX:G1ReservePercent=20 -XX:MaxGCPauseMillis=50'],
      extreme: [4096, Math.min(16384, Math.max(8192, Math.floor(total * 0.6))), '-XX:+UseG1GC -XX:+UnlockExperimentalVMOptions -XX:G1NewSizePercent=30 -XX:G1ReservePercent=20 -XX:MaxGCPauseMillis=40']
    }
    const p = map[name]; if (!p) return
    setMinRam(p[0]); setMaxRam(p[1]); setJvm(p[2])
    await updateSettings({ minecraft: { ...boot?.settings.minecraft, defaultMinRamMb: p[0], defaultMaxRamMb: p[1], jvmArgs: p[2] } })
    setSaved(`Applied "${name}" preset.`); setTimeout(() => setSaved(''), 2500)
  }

  const memPct = sys ? Math.round((sys.usedMemMb / sys.totalMemMb) * 100) : 0
  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-kicker">Library</div>
          <h1 className="page-title">Performance</h1>
          <p className="page-subtitle">Real system metrics and launcher-side performance controls. These settings affect how FROGGY launches Minecraft instances.</p>
        </div>
        <div className="page-actions"><button className="btn btn-primary" onClick={save}><Save size={16} /> Save Settings</button></div>
      </div>
      {saved && <div className="notice" style={{ marginBottom: 18 }}>{saved}</div>}
      <div className="grid-4" style={{ marginBottom: 20 }}>
        <div className="stat-card"><div className="stat-label">CPU</div><div className="stat-value" style={{ fontSize: 18 }}>{sys?.cpuModel?.split(' ').slice(0, 4).join(' ') || '...'}</div><div className="stat-meta">{sys?.cpuCores || '?'} logical cores</div></div>
        <div className="stat-card"><div className="stat-label">System RAM</div><div className="stat-value">{sys ? `${sys.totalMemMb} MB` : '...'}</div><div className="stat-meta">{sys ? `${sys.freeMemMb} MB free` : ''}</div></div>
        <div className="stat-card"><div className="stat-label">Memory Usage</div><div className="stat-value">{sys ? `${memPct}%` : '...'}</div><div className="stat-meta">{sys ? `${sys.usedMemMb} / ${sys.totalMemMb} MB` : ''}</div></div>
        <div className="stat-card"><div className="stat-label">Platform</div><div className="stat-value" style={{ fontSize: 20 }}>{sys?.platform || boot?.platform || '...'}</div><div className="stat-meta">{sys?.arch || ''} Â· {sys?.release || ''}</div></div>
      </div>

      <div className="panel" style={{ marginBottom: 20 }}>
        <div className="panel-header"><div><h3 className="panel-title">FPS Boost Pack (Fabric)</h3><div className="panel-sub">Installs popular performance mods from Modrinth for the active Fabric instance (Sodium, Lithium, FerriteCore, Mod Menu).</div></div></div>
        <div className="panel-body" style={{ display:'flex', gap:10, alignItems:'center', flexWrap:'wrap' }}>
          <button className="btn btn-primary" onClick={async()=>{ try { const id = boot?.activeInstanceId; if(!id) return alert('Select an instance first.'); const r = await (api as any).installFpsPack({ instanceId: id }); alert(r.results.map((x:any)=>`${x.slug}: ${x.ok ? 'installed' : x.error}`).join('\n')) } catch(e:any){ alert(e?.message||String(e)) } }}>Install FPS Boost Mods</button>
          <span style={{color:'var(--text-muted)', fontSize:12}}>Requires a Fabric instance for the selected Minecraft version.</span>
        </div>
      </div>
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Memory Allocation</h3><div className="panel-sub">Applied to new launches (and used as defaults for new instances).</div></div></div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field"><label>Minimum RAM (MB)</label><input className="input" type="number" min={512} step={256} value={minRam} onChange={e => setMinRam(Number(e.target.value))} /></div>
            <div className="field"><label>Maximum RAM (MB)</label><input className="input" type="number" min={1024} step={256} value={maxRam} onChange={e => setMaxRam(Number(e.target.value))} /></div>
            <div className="field"><label>JVM Arguments</label><textarea className="input" rows={4} value={jvm} onChange={e => setJvm(e.target.value)} /></div>
            <div className="notice"><strong>Tip:</strong> Don't allocate all system RAM to Minecraft. Leave room for the OS, launcher, and mods.</div>
          </div>
        </div>
        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Presets</h3><div className="panel-sub">One-click profiles based on common system tiers.</div></div></div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[
              ['potato', 'Potato PC', '512 MB - 1.5 GB, conservative GC settings'],
              ['low', 'Low-End PC', '1-2 GB, stable for light modpacks'],
              ['balanced', 'Balanced', 'Scales with your RAM for most players'],
              ['high', 'High Performance', '4-8 GB for modded/shader gameplay'],
              ['extreme', 'Extreme', '8+ GB for heavy packs (only if you have RAM)']
            ].map(([key, label, desc]) => (
              <button key={key} className="btn" style={{ justifyContent: 'space-between' }} onClick={() => preset(key)}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Gauge size={16} /> {label}</span>
                <span style={{ color: 'var(--text-muted)', fontSize: 12, fontWeight: 500 }}>{desc}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function ServersPage() {
  const STORAGE_KEY = 'FROGGY.servers'
  type Srv = { id: string; name: string; address: string; notes?: string }
  const [servers, setServers] = useState<Srv[]>(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') } catch { return [] }
  })
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')

  const persist = (next: Srv[]) => { setServers(next); localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) }
  const add = () => {
    if (!name.trim() || !address.trim()) return
    persist([{ id: crypto.randomUUID(), name: name.trim(), address: address.trim(), notes: notes.trim() || undefined }, ...servers])
    setName(''); setAddress(''); setNotes('')
  }
  const remove = (id: string) => persist(servers.filter(s => s.id !== id))
  const copy = async (addr: string) => { await navigator.clipboard.writeText(addr) }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-kicker">Community</div>
          <h1 className="page-title">Servers</h1>
          <p className="page-subtitle">Keep your Minecraft servers organized. This local manager stores your server list now; live status pinging and Minecraft server protocol queries are added in Phase 5.</p>
        </div>
      </div>
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Add Server</h3><div className="panel-sub">Saved locally on this device.</div></div></div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field"><label>Server name</label><input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="My SMP" /></div>
            <div className="field"><label>Address</label><input className="input" value={address} onChange={e => setAddress(e.target.value)} placeholder="play.example.com" /></div>
            <div className="field"><label>Notes (optional)</label><input className="input" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Survival, whitelist, etc." /></div>
            <div><button className="btn btn-primary" onClick={add}><Plus size={16} /> Add Server</button></div>
          </div>
        </div>
        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Saved Servers</h3><div className="panel-sub">{servers.length} server(s)</div></div></div>
          <div className="panel-body">
            {servers.length ? (
              <div className="list">
                {servers.map(s => (
                  <div className="list-row" key={s.id}>
                    <div className="list-icon"><Server size={18} /></div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="list-title">{s.name}</div>
                      <div className="list-sub">{s.address}{s.notes ? ` Â· ${s.notes}` : ''}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn-sm" onClick={() => copy(s.address)}>Copy</button>
                      <button className="btn btn-sm" onClick={() => remove(s.id)}><Trash2 size={14} /></button>
                    </div>
                  </div>
                ))}
              </div>
            ) : <div className="empty"><div className="empty-title">No servers saved</div><div className="empty-sub">Add your favorite Minecraft servers for quick access.</div></div>}
          </div>
        </div>
      </div>
    </div>
  )
}

export function MusicPage({ boot, updateSettings }: { boot?: AppBootstrap | null; updateSettings?: (patch: any) => Promise<void> }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [current, setCurrent] = useState<{ id: string; title: string; channel?: string } | null>(null)
  const [urlInput, setUrlInput] = useState('')
  const [mini, setMini] = useState(true)
  const apiKey = (boot as any)?.settings?.youtube?.apiKey || ''

  const parseVideoId = (input: string) => {
    const t = input.trim()
    if (!t) return null
    const m = t.match(/[?&]v=([^&]+)/) || t.match(/youtu\.be\/([^?&]+)/) || t.match(/youtube\.com\/embed\/([^?&]+)/)
    if (m) return m[1]
    if (/^[a-zA-Z0-9_-]{8,15}$/.test(t)) return t
    return null
  }
  const playVideo = async (id: string, title: string, channel?: string) => {
    setCurrent({ id, title, channel })
    setError(null)
    try { await api.discordSetListening({ title, artist: channel || 'YouTube' }) } catch {}
  }
  const playFromInput = async () => {
    const id = parseVideoId(urlInput)
    if (!id) { setError('Paste a valid YouTube URL or video ID.'); return }
    await playVideo(id, 'YouTube Video')
  }
  const search = async () => {
    if (!query.trim()) return
    setLoading(true); setError(null)
    try {
      const res = await api.youtubeSearch({ query: query.trim(), apiKey })
      setResults(res.items || [])
      if ((res.items || []).length === 0) setError('No results found.')
    } catch (e: any) { setError(e?.message || String(e)) }
    finally { setLoading(false) }
  }
  const saveApiKey = async (v: string) => {
    if (!updateSettings || !boot) return
    await updateSettings({ youtube: { ...(boot as any).settings.youtube, apiKey: v || null } })
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-kicker">Community</div>
          <h1 className="page-title">YouTube / Music</h1>
          <p className="page-subtitle">Play supported YouTube videos inside FROGGY. Search uses the official YouTube Data API when configured. Some videos may not allow embedding due to YouTube restrictions.</p>
        </div>
      </div>
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Player</h3><div className="panel-sub">{current ? current.title : 'No video selected'}</div></div>{current && <span className="pill ok">Playing in FROGGY</span>}</div>
          <div className="panel-body">
            {current ? (
              <div style={{ width: '100%', aspectRatio: '16/9', borderRadius: 14, overflow: 'hidden', border: '1px solid var(--panel-border)', background: '#000' }}>
                <iframe title={current.title} width="100%" height="100%" src={`https://www.youtube.com/embed/${encodeURIComponent(current.id)}?autoplay=1&rel=0&modestbranding=1&color=white`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen style={{ border: 0 }} />
              </div>
            ) : (
              <div className="empty"><div className="empty-title">No video playing</div><div className="empty-sub">Paste a YouTube URL/ID or search below to play inside FROGGY.</div></div>
            )}
            <div style={{ marginTop: 14, display:'flex', gap:10 }}>
              <input className="input" placeholder="Paste YouTube URL or video ID..." value={urlInput} onChange={e => setUrlInput(e.target.value)} />
              <button className="btn btn-primary" onClick={playFromInput}><Play size={16} /> Play</button>
            </div>
            {error && <div className="notice warn" style={{ marginTop: 12 }}><strong>Note:</strong> {error}</div>}
          </div>
        </div>
        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Search (Official YouTube Data API)</h3><div className="panel-sub">Configure an API key to search real YouTube results.</div></div></div>
          <div className="panel-body" style={{ display:'flex', flexDirection:'column', gap:12 }}>
            <div className="field">
              <label>YouTube Data API key</label>
              <input className="input" value={apiKey} placeholder="AIza..." onChange={e => saveApiKey(e.target.value)} />
              <div className="field-hint">Saved locally in FROGGY settings. Needed for real search results. Playback uses embeddable videos only.</div>
            </div>
            <div style={{ display:'flex', gap:10 }}>
              <input className="input" placeholder="Search songs or videos..." value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void search() }} />
              <button className="btn" onClick={search} disabled={loading}><Search size={16} /> {loading ? 'Searching...' : 'Search'}</button>
            </div>
            <div className="list" style={{ maxHeight: 340, overflow: 'auto' }}>
              {results.map((r) => (
                <div className="list-row" key={r.id}>
                  <div style={{ width: 72, height: 42, borderRadius: 8, overflow:'hidden', background:'#111', border:'1px solid var(--panel-border)', flexShrink:0 }}>
                    {r.thumbnail ? <img src={r.thumbnail} alt="" style={{ width:'100%', height:'100%', objectFit:'cover' }} /> : null}
                  </div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div className="list-title" style={{ whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{r.title}</div>
                    <div className="list-sub">{r.channel}</div>
                  </div>
                  <button className="btn btn-sm" onClick={() => playVideo(r.id, r.title, r.channel)}><Play size={14} /> Play</button>
                </div>
              ))}
              {results.length === 0 && <div style={{ color:'var(--text-muted)', fontSize:13, padding:'10px 0' }}>No results yet. Enter an API key and search.</div>}
            </div>
          </div>
        </div>
      </div>
      {current && mini && (
        <div style={{ position:'fixed', right:24, bottom:24, width:360, background:'rgba(18,18,18,0.96)', border:'1px solid var(--panel-border)', borderRadius:16, boxShadow:'var(--shadow)', padding:14, zIndex:50, backdropFilter:'blur(16px)' }}>
          <div style={{ display:'flex', justifyContent:'space-between', gap:10, alignItems:'center' }}>
            <div style={{ minWidth:0 }}>
              <div style={{ fontSize:12, color:'var(--text-muted)', marginBottom:4 }}>Now playing</div>
              <div style={{ fontSize:13, fontWeight:700, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{current.title}</div>
              <div style={{ fontSize:12, color:'var(--text-muted)' }}>{current.channel || 'YouTube'}</div>
            </div>
            <button className="btn btn-sm" onClick={() => setMini(false)}>Hide</button>
          </div>
        </div>
      )}
      {current && !mini && <button className="btn" style={{ position:'fixed', right:24, bottom:24, zIndex:50 }} onClick={() => setMini(true)}>Show Mini Player</button>}
    </div>
  )
}

export function WardrobePage({ boot, refresh }: { boot: AppBootstrap | null; refresh: () => Promise<any> }) {
  const [name, setName] = useState('')
  const [skinUrl, setSkinUrl] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const active = boot?.profiles.find(p => p.id === boot?.activeProfileId) || boot?.profiles[0]

  useEffect(() => { setName(active?.name || ''); setSkinUrl(active?.skinUrl || '') }, [active?.id])

  const save = async () => {
    if (!active) return
    const next: PlayerProfile = { ...active, name: name.trim() || active.name, skinUrl: skinUrl.trim() || undefined, lastUsedAt: Date.now() }
    await api.saveProfile(next)
    await refresh()
    setMsg('Profile updated.')
    setTimeout(() => setMsg(''), 2000)
  }

  const createLocal = async () => {
    const p: PlayerProfile = { id: crypto.randomUUID(), name: 'New Player', type: 'offline', lastUsedAt: Date.now() }
    await api.saveProfile(p)
    await api.setActiveProfile(p.id)
    await refresh()
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-kicker">Community</div>
          <h1 className="page-title">Wardrobe</h1>
          <p className="page-subtitle">Manage local profile identity and skin references. Microsoft account skin sync and 3D skin/cape rendering are added in Phase 2+.</p>
        </div>
        <div className="page-actions"><button className="btn" onClick={createLocal}><UserPlus size={16} /> New Local Profile</button></div>
      </div>
      {msg && <div className="notice" style={{ marginBottom: 16 }}>{msg}</div>}
      <div className="grid-2">
        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Active Profile</h3><div className="panel-sub">{active?.type === 'microsoft' ? 'Microsoft account' : 'Local/offline profile'}</div></div></div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field"><label>Player name</label><input className="input" value={name} onChange={e => setName(e.target.value)} /></div>
            <div className="field"><label>Skin image (local upload)</label>
              <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
                <button className="btn" onClick={async()=>{ try { const r = await (api as any).pickSkin(); if (r?.dataUrl) { setSkinUrl(r.dataUrl); setMsg(`Loaded ${r.fileName}. Click Save Profile to keep it.`) } } catch(e:any){ setMsg(e?.message||String(e)) } }}><ImageIcon size={16}/> Upload Skin</button>
                {skinUrl && <button className="btn btn-sm" onClick={()=>setSkinUrl('')}>Remove</button>}
              </div>
            </div>
            <div className="field"><label>Skin URL (optional)</label><input className="input" value={skinUrl.startsWith('data:') ? '' : skinUrl} onChange={e => setSkinUrl(e.target.value)} placeholder="https://... (or use Upload Skin)" /></div>
            <div className="notice"><strong>Note:</strong> Local skin upload is stored in FROGGY for profile/preview. It does not change your official Minecraft/Mojang skin. Official online features require Microsoft authentication.</div>
            <div><button className="btn btn-primary" onClick={save}><Save size={16} /> Save Profile</button></div>
          </div>
        </div>
        <div className="panel">
          <div className="panel-header"><div><h3 className="panel-title">Preview</h3><div className="panel-sub">Simple skin image preview from URL.</div></div></div>
          <div className="panel-body" style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
            <div style={{ width: 140, height: 180, borderRadius: 18, background: 'rgba(255,255,255,0.04)', border: '1px solid var(--panel-border)', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
              {skinUrl ? <img src={skinUrl} alt="Skin preview" style={{ width: '100%', height: '100%', objectFit: 'contain', imageRendering: 'pixelated' }} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }} /> : <span style={{ color: 'var(--text-muted)', fontSize: 12, textAlign: 'center', padding: 12 }}>No skin URL</span>}
            </div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 750 }}>{name || active?.name || 'Player'}</div>
              <div style={{ color: 'var(--text-muted)', marginTop: 6 }}>{active?.type || 'offline'}</div>
              <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className="pill">{boot?.profiles.length || 0} profile(s)</span>
                <span className="pill ok">Local storage</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function DownloadsPage({ downloads, onRefresh, onClear }: { downloads?: DownloadSummary | null; onRefresh?: () => Promise<void>; onClear?: () => Promise<void> }) {
  const tasks = downloads?.tasks || []
  return (
    <div>
      <div className="page-header">
        <div><div className="page-kicker">System</div><h1 className="page-title">Downloads</h1><p className="page-subtitle">Real download queue for Minecraft files, Java runtimes, and future mod/modpack content. Progress, speed, and verification status are reported by the main process.</p></div>
        <div className="page-actions"><button className="btn" onClick={() => onRefresh?.()}><RefreshCw size={16} /> Refresh</button><button className="btn" onClick={() => onClear?.()}>Clear Finished</button></div>
      </div>
      <div className="grid-4" style={{ marginBottom: 20 }}>
        <div className="stat-card"><div className="stat-label">Active</div><div className="stat-value">{downloads?.activeCount ?? 0}</div></div>
        <div className="stat-card"><div className="stat-label">Queued</div><div className="stat-value">{downloads?.queuedCount ?? 0}</div></div>
        <div className="stat-card"><div className="stat-label">Completed</div><div className="stat-value">{downloads?.completedCount ?? 0}</div></div>
        <div className="stat-card"><div className="stat-label">Speed</div><div className="stat-value">{((downloads?.speedBps || 0) / 1024 / 1024).toFixed(2)} MB/s</div></div>
      </div>
      <div className="panel">
        <div className="panel-header"><div><h3 className="panel-title">Tasks</h3><div className="panel-sub">{tasks.length} task(s)</div></div></div>
        <div className="panel-body">
          {tasks.length === 0 ? (
            <div className="empty"><div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14, color: 'var(--accent)' }}><Download size={28} /></div><div className="empty-title">No downloads</div><div className="empty-sub">When you install Minecraft or Java, real download tasks will appear here.</div></div>
          ) : (
            <div className="list">
              {tasks.slice().reverse().slice(0, 100).map(t => (
                <div className="list-row" key={t.id}>
                  <div className="list-icon"><Download size={18} /></div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="list-title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.name}</div>
                    <div className="list-sub">{t.category} Â· {(t.bytesDownloaded/1024/1024).toFixed(2)} MB{t.totalBytes ? ` / ${(t.totalBytes/1024/1024).toFixed(2)} MB` : ''} {t.error ? `Â· ${t.error}` : ''}</div>
                  </div>
                  <span className={`pill ${t.status === 'completed' ? 'ok' : t.status === 'failed' ? 'error' : t.status === 'cancelled' ? 'warn' : ''}`}>{t.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}


function OfflineAccountCreate({ refresh, setMsg }: { refresh: () => Promise<any>; setMsg: (v:string|null)=>void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <div style={{ display:'flex', gap: 10, flexWrap:'wrap', alignItems:'end' }}>
      <div className="field" style={{ marginBottom:0, minWidth: 240, flex: 1 }}>
        <label>Offline username</label>
        <input className="input" value={name} onChange={e=>setName(e.target.value)} placeholder="Player123" maxLength={16} />
      </div>
      <button className="btn" disabled={busy} onClick={async()=>{
        setBusy(true)
        try { await (api as any).createOfflineAccount({ name }); setName(''); setMsg('Offline account created.'); await refresh() }
        catch(e:any){ setMsg(e?.message || String(e)) }
        finally { setBusy(false) }
      }}><UserPlus size={16}/> {busy ? 'Creating...' : 'Create Offline Account'}</button>
    </div>
  )
}

function AccountRow({ p, active, refresh }: { p: any; active: boolean; refresh: () => Promise<any> }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(p.name)
  const isOffline = p.type === 'offline'
  return (
    <div className="list-row">
      <div className="avatar" style={{ width:40, height:40 }}>{p.name?.slice(0,1)?.toUpperCase()}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
          {!editing ? <div className="list-title">{p.name}</div> : <input className="input" value={name} onChange={e=>setName(e.target.value)} style={{maxWidth:220}} maxLength={16} />}
          <span className={`pill ${isOffline ? '' : 'ok'}`} style={{fontSize:11}}>{isOffline ? 'OFFLINE' : 'MICROSOFT'}</span>
          {active && <span className="pill ok" style={{fontSize:11}}>Active</span>}
        </div>
        <div className="list-sub" style={{ wordBreak:'break-all' }}>
          {isOffline ? `Local profile${p.uuid ? ` · UUID ${p.uuid}` : ''}` : `Microsoft account${p.uuid ? ` · UUID ${p.uuid}` : ''}`}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap:'wrap' }}>
        {isOffline && !editing && <button className="btn btn-sm" onClick={()=>{ setName(p.name); setEditing(true) }}>Edit</button>}
        {isOffline && editing && <button className="btn btn-sm" onClick={async()=>{ await (api as any).updateOfflineAccount({ id:p.id, name }); setEditing(false); await refresh() }}>Save</button>}
        {isOffline && editing && <button className="btn btn-sm" onClick={()=>setEditing(false)}>Cancel</button>}
        {!active && <button className="btn btn-sm" onClick={async () => { await api.setActiveProfile(p.id); await refresh() }}>Use</button>}
        <button className="btn btn-sm" onClick={async () => { if (!confirm(`Remove account "${p.name}" from FROGGY?`)) return; await api.deleteProfile(p.id); await refresh() }}><Trash2 size={14} /></button>
      </div>
    </div>
  )
}

function FroggyAccountCard() {
  const [acc, setAcc] = useState<any>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const load = async () => { try { setAcc(await (api as any).getFroggyAccount()) } catch (e:any) { setMsg(e?.message||String(e)) } }
  useEffect(()=>{ void load() }, [])
  return (
    <div>
      {msg && <div className="notice warn" style={{ marginBottom: 12 }}>{msg}</div>}
      {acc?.error && <div className="notice warn" style={{ marginBottom: 12 }}>{acc.error}</div>}
      <div className="list-row">
        <div className="avatar" style={{width:40,height:40,overflow:'hidden'}}>{acc?.connected && acc?.avatarUrl ? <img src={acc.avatarUrl} alt="" style={{width:'100%',height:'100%',objectFit:'cover'}}/> : <User size={18}/>}</div>
        <div style={{flex:1}}>
          <div className="list-title">{acc?.connected ? (acc.profileName || 'FROGGY Account') : 'Not connected'}</div>
          <div className="list-sub">
            {acc?.connected
              ? `${acc.email ? acc.email + ' · ' : ''}Discord: ${acc.discordUsername || 'not linked'}${acc.discordId ? ` (${acc.discordId})` : ''}`
              : 'Connect via the FROGGY website. Sign in on the website, generate a one-time launcher code, then paste it here.'}
          </div>
        </div>
        <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
          {!acc?.connected ? (
            <button className="btn" onClick={async()=>{ try { setMsg(null); await (api as any).connectFroggyAccount(); setMsg('Opened FROGGY website connect page. After signing in, generate a one-time code and paste it below.') } catch(e:any){ setMsg(e?.message||String(e)) } }}>Open Website</button>
          ) : (
            <button className="btn" onClick={async()=>{ await (api as any).disconnectFroggyAccount(); setCode(''); await load() }}>Disconnect</button>
          )}
          <button className="btn btn-sm" onClick={load}>Refresh</button>
        </div>
      </div>
      {!acc?.connected && (
        <div style={{display:'flex', gap:10, marginTop:12, flexWrap:'wrap', alignItems:'end'}}>
          <div className="field" style={{marginBottom:0, flex:1, minWidth:220}}>
            <label>One-time launcher code</label>
            <input className="input" value={code} onChange={e=>setCode(e.target.value)} placeholder="Paste code from website" />
          </div>
          <button className="btn btn-primary" disabled={busy || !code.trim()} onClick={async()=>{
            setBusy(true); setMsg(null)
            try { await (api as any).exchangeFroggyCode({ code: code.trim() }); setCode(''); setMsg('FROGGY account connected.'); await load() }
            catch(e:any){ setMsg(e?.message || String(e)) }
            finally { setBusy(false) }
          }}>{busy ? 'Connecting...' : 'Connect Account'}</button>
        </div>
      )}
      <div className="field-hint" style={{marginTop:10}}>Security note: Discord OAuth2 and account tokens are handled by the website/backend. The launcher never asks for Discord passwords and never stores Discord tokens. Launcher session tokens are stored locally for sync.</div>
    </div>
  )
}
export function SettingsPage({ boot, updateSettings, javas, refreshJava, refresh }: { boot: AppBootstrap | null; updateSettings: (patch: any) => Promise<void>; javas: JavaInstallation[]; refreshJava: () => Promise<void>; refresh: () => Promise<any> }) {
  const [msg, setMsg] = useState<string | null>(null)
  const [tab, setTab] = useState<'appearance'|'minecraft'|'java'|'accounts'|'about'>('appearance')
  const [msLoading, setMsLoading] = useState(false)
  const [msCode, setMsCode] = useState<any>(null)
  const [msError, setMsError] = useState<string | null>(null)
  if (!boot) return <div className="empty"><div className="empty-title">Loading settings...</div></div>
  const s = boot.settings
  const save = async (patch: any) => { await updateSettings(patch); setMsg('Settings saved.'); setTimeout(() => setMsg(''), 1800) }
  const pickJava = async () => { const p = await api.selectFile({ title: 'Select Java executable', filters: [{ name: 'Java', extensions: ['exe', '*'] }] }); if (p) await save({ minecraft: { ...s.minecraft, javaPath: p } }) }
  const pickGameDir = async () => { const p = await api.selectFolder({ title: 'Select game directory' }); if (p) await save({ minecraft: { ...s.minecraft, gameDirectory: p } }) }
  const pickBg = async () => { const p = await api.selectFile({ title: 'Select background image', filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] }); if (p) await save({ appearance: { ...s.appearance, backgroundMode: 'custom-image', customBackgroundPath: p } }) }

  const NavBtn = ({ id, icon: Icon, label }: any) => (
    <button className={`settings-nav-btn ${tab===id?'active':''}`} onClick={() => setTab(id)}><Icon size={16} /> {label}</button>
  )

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-kicker">System</div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Configure FROGGY. Changes are saved locally and applied by the launcher.</p>
        </div>
      </div>
      {msg && <div className="notice" style={{ marginBottom: 16 }}>{msg}</div>}

      <div className="settings-layout">
        <div className="settings-nav">
          <NavBtn id="appearance" icon={PaletteIcon} label="Appearance" />
          <NavBtn id="minecraft" icon={HardDrive} label="Minecraft" />
          <NavBtn id="java" icon={Cpu} label="Java & Runtime" />
          <NavBtn id="accounts" icon={UserPlus} label="Accounts" />
          <NavBtn id="about" icon={Shield} label="About" />
        </div>

        <div className="settings-stack">
          {tab === 'appearance' && (
            <div className="setting-card">
              <h3 className="setting-card-title">Appearance</h3>
              <p className="setting-card-sub">Customize how FROGGY looks. The black-and-white theme keeps the launcher clean and premium.</p>
              <div className="field" style={{ marginBottom: 14 }}>
                <label>Theme</label>
                <select className="input" value={s.appearance.theme} onChange={e => save({ appearance: { ...s.appearance, theme: e.target.value } })}>
                  <option value="dark">Dark (Black & White)</option>
                  <option value="light">Light</option>
                </select>
                <div className="field-hint">Dark mode is recommended for the FROGGY look.</div>
              </div>
              <div className="field" style={{ marginBottom: 14 }}>
                <label>Accent</label>
                <select className="input" value={s.appearance.accent} onChange={e => save({ appearance: { ...s.appearance, accent: e.target.value } })}>
                  <option value="froggy-white">FROGGY White</option>
                  <option value="emerald">Monochrome</option>
                  <option value="sky">Silver</option>
                  <option value="violet">Graphite</option>
                </select>
                <div className="field-hint">Accent used for highlights and active states.</div>
              </div>
              <div className="field" style={{ marginBottom: 14 }}>
                <label>Background mode</label>
                <select className="input" value={s.appearance.backgroundMode} onChange={e => save({ appearance: { ...s.appearance, backgroundMode: e.target.value } })}>
                  <option value="animated-gradient">Animated Gradient</option>
                  <option value="image">Built-in Image</option>
                  <option value="custom-image">Custom Image</option>
                </select>
              </div>
              <div style={{ display:'flex', gap:10, marginBottom: 8 }}>
                <button className="btn" onClick={pickBg}><ImageIcon size={16} /> Choose Background Image</button>
              </div>
              <div className="toggle-row">
                <div><div className="toggle-label">Ambient motion</div><div className="toggle-desc">Show subtle animated background effects.</div></div>
                <label className="toggle"><input type="checkbox" checked={s.appearance.showParticles} onChange={e => save({ appearance: { ...s.appearance, showParticles: e.target.checked } })} /><span className="toggle-slider" /></label>
              </div>
            </div>
          )}

          {tab === 'minecraft' && (
            <div className="setting-card">
              <h3 className="setting-card-title">Minecraft</h3>
              <p className="setting-card-sub">Default game settings used when launching instances.</p>
              <div className="field" style={{ marginBottom: 14 }}>
                <label>Game directory</label>
                <div className="input-row">
                  <input className="input" value={s.minecraft.gameDirectory || ''} placeholder={boot.defaultGameDir} onChange={e => save({ minecraft: { ...s.minecraft, gameDirectory: e.target.value || null } })} />
                  <button className="btn" onClick={pickGameDir}>Browse</button>
                </div>
                <div className="field-hint">Where Minecraft versions/assets are stored.</div>
              </div>
              <div className="field" style={{ marginBottom: 14 }}>
                <label>Minecraft language</label>
                <select className="input" value={(s.minecraft as any).language || 'en_us'} onChange={e => save({ minecraft: { ...s.minecraft, language: e.target.value } })}>
                  <option value="en_us">English (US) - recommended</option>
                  <option value="en_gb">English (UK)</option>
                  <option value="es_es">Spanish</option>
                  <option value="fr_fr">French</option>
                  <option value="de_de">German</option>
                  <option value="pt_br">Portuguese (BR)</option>
                  <option value="ru_ru">Russian</option>
                  <option value="tr_tr">Turkish</option>
                  <option value="ar_sa">Arabic</option>
                  <option value="zh_cn">Chinese (Simplified)</option>
                  <option value="ja_jp">Japanese</option>
                  <option value="ko_kr">Korean</option>
                </select>
                <div className="field-hint">Sets Minecraft language in options.txt before launch. Choosing English keeps gameplay simple and avoids extra language packs.</div>
              </div>
              <div className="field" style={{ marginBottom: 14 }}>
                <label>Default JVM arguments</label>
                <input className="input" value={s.minecraft.jvmArgs} onChange={e => save({ minecraft: { ...s.minecraft, jvmArgs: e.target.value } })} />
                <div className="field-hint">Advanced users only. Leave default unless you know what you need.</div>
              </div>
              <div style={{ display:'flex', gap:10 }}>
                <button className="btn" onClick={() => api.openPath(s.minecraft.gameDirectory || boot.defaultGameDir)}><FolderOpen size={16} /> Open Game Dir</button>
              </div>
            </div>
          )}

          {tab === 'java' && (
            <div className="setting-card">
              <h3 className="setting-card-title">Java & Runtime</h3>
              <p className="setting-card-sub">FROGGY can detect system Java or download a managed runtime when needed.</p>
              <div className="field" style={{ marginBottom: 14 }}>
                <label>Java path (optional)</label>
                <div className="input-row">
                  <input className="input" value={s.minecraft.javaPath || ''} placeholder="Auto-detect" onChange={e => save({ minecraft: { ...s.minecraft, javaPath: e.target.value || null } })} />
                  <button className="btn" onClick={pickJava}>Browse</button>
                </div>
                <div className="field-hint">Leave empty to auto-detect the best compatible Java.</div>
              </div>
              <div style={{ display:'flex', gap:10, marginBottom: 16 }}>
                <button className="btn" onClick={refreshJava}><RefreshCw size={16} /> Detect Java</button>
              </div>
              <div className="notice">
                <strong>Detected Java runtimes</strong>
                <div style={{ marginTop: 8, whiteSpace: 'pre-wrap', color: 'var(--text-muted)' }}>{javas.length ? javas.map(j => `• Java ${j.version} (${j.major}) — ${j.path}`).join('\n') : 'No Java runtimes detected.'}</div>
              </div>
            </div>
          )}

          {tab === 'accounts' && (
            <div style={{ display:'grid', gap: 16 }}>
              <div className="setting-card">
                <h3 className="setting-card-title">Microsoft Account</h3>
                <p className="setting-card-sub">Official Microsoft sign-in (device code). FROGGY never asks for your password or Client ID. If sign-in is unavailable, the developer must configure FROGGY_MS_CLIENT_ID.</p>

                {msCode && (
                  <div className="notice" style={{ marginBottom: 14 }}>
                    <strong>Microsoft sign-in</strong>
                    <div style={{ marginTop: 8 }}>Code: <strong style={{ fontSize: 18, letterSpacing: 1 }}>{msCode.user_code}</strong></div>
                    <div style={{ marginTop: 6, color: 'var(--text-muted)' }}>{msCode.message || 'Open the verification page and enter the code.'}</div>
                    <div style={{ marginTop: 10, display:'flex', gap:8, flexWrap:'wrap' }}>
                      <button className="btn btn-sm" onClick={async()=>{ await navigator.clipboard.writeText(msCode.user_code); setMsg('Code copied.') }}>Copy Code</button>
                      <button className="btn btn-sm" onClick={()=>api.openExternal(msCode.verification_uri)}>Open Verification Page</button>
                    </div>
                  </div>
                )}
                {msError && <div className="notice warn" style={{ marginBottom: 14 }}><strong>Sign-in error:</strong> {msError}<div style={{marginTop:6,color:'var(--text-muted)'}}>If this mentions developer configuration, set FROGGY_MS_CLIENT_ID in your environment before starting FROGGY.</div></div>}

                <div style={{ display:'flex', gap: 10, flexWrap:'wrap', alignItems:'center' }}>
                  <button className="btn btn-primary" disabled={msLoading} onClick={async () => {
                    setMsError(null); setMsCode(null); setMsLoading(true)
                    try {
                      const start = await (api as any).microsoftAuthStart()
                      setMsCode(start)
                      const res = await (api as any).microsoftAuthComplete({ clientId: start.clientId, deviceCode: start.device_code, interval: start.interval, expiresIn: start.expires_in })
                      setMsg(`Signed in as ${res.profile?.name || 'Microsoft account'}.`)
                      setMsCode(null)
                      await refresh()
                    } catch (e:any) { setMsError(e?.message || String(e)) }
                    finally { setMsLoading(false) }
                  }}><Shield size={16} /> {msLoading ? 'Waiting for Microsoft...' : 'Sign in with Microsoft'}</button>
                  <span style={{ color:'var(--text-muted)', fontSize:12 }}>Official flow only. Minecraft ownership is verified.</span>
                </div>
              </div>

              <div className="setting-card">
                <h3 className="setting-card-title">Offline Account</h3>
                <p className="setting-card-sub">Create a local offline profile for testing/single-player. Offline profiles do not authenticate with Microsoft and cannot join servers that require official Minecraft authentication.</p>
                <OfflineAccountCreate refresh={refresh} setMsg={setMsg} />
              </div>

              <div className="setting-card">
                <h3 className="setting-card-title">FROGGY Website / Discord</h3>
                <p className="setting-card-sub">Connect your FROGGY website account (Discord login happens on the website via official OAuth2). No Discord password/token is ever entered in the launcher.</p>
                <FroggyAccountCard />
              </div>

              <div className="setting-card">
                <h3 className="setting-card-title">Saved Accounts</h3>
                <p className="setting-card-sub">Switch, edit offline usernames, or remove accounts. The active account is used for launching.</p>
                <div className="list">
                  {boot.profiles.map(p => (
                    <AccountRow key={p.id} p={p} active={boot.activeProfileId === p.id} refresh={refresh} />
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'about' && (
            <>
            <div className="setting-card">
              <h3 className="setting-card-title">About FROGGY</h3>
              <p className="setting-card-sub">Premium black-and-white Minecraft launcher.</p>
              <div className="list">
                <div className="list-row"><div className="list-title">Version</div><div className="list-meta"><span className="pill">{boot.appVersion}</span></div></div>
                <div className="list-row"><div className="list-title">Platform</div><div className="list-meta"><span className="pill">{boot.platform}</span></div></div>
                <div className="list-row"><div className="list-title">Default game directory</div><div className="list-meta" style={{fontSize:12,color:'var(--text-muted)'}}>{boot.defaultGameDir}</div></div>
              </div>
            </div>
            <div className="setting-card">
              <h3 className="setting-card-title">Discord Rich Presence</h3>
              <p className="setting-card-sub">Shows your FROGGY/Minecraft activity in Discord (Application ID 1541136144480084059). Discord must be running and Activity Privacy must allow sharing activity.</p>
              <div style={{display:'flex', gap:10, flexWrap:'wrap'}}>
                <button className="btn" onClick={async()=>{ try { const r = await (api as any).discordTest(); alert(r?.ready ? 'Discord RPC connected.' : `Discord RPC not connected: ${r?.lastError || 'Discord may be closed'}`) } catch(e:any){ alert(e?.message||String(e)) } }}>Test Discord RPC</button>
                <button className="btn" onClick={async()=>{ try { const r = await (api as any).discordStatus(); alert(JSON.stringify(r)) } catch(e:any){ alert(e?.message||String(e)) } }}>Check Status</button>
              </div>
            </div>
            <div className="setting-card">
              <h3 className="setting-card-title">Overlay Hotkey</h3>
              <p className="setting-card-sub">Global hotkey to open/close the FROGGY overlay (works while Minecraft is focused when the hotkey is supported by the OS). Default: F8.</p>
              <div className="field">
                <label>Hotkey</label>
                <div className="input-row">
                  <input className="input" value={(s as any).overlay?.hotkey || 'F8'} onChange={e => save({ overlay: { ...((s as any).overlay||{}), hotkey: e.target.value } })} placeholder="F8" />
                  <button className="btn" onClick={async()=>{ try { await (api as any).overlaySetHotkey((s as any).overlay?.hotkey || 'F8'); alert('Hotkey updated.') } catch(e:any){ alert(e?.message||String(e)) } }}>Apply</button>
                </div>
                <div className="field-hint">Examples: F8, CommandOrControl+Shift+O, Shift+F9. Some single-key combos may be reserved by OS/games.</div>
              </div>
            </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
