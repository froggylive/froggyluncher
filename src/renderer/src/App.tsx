import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  Home, Boxes, Package, Layers, Palette, Gauge, Users, Server, Clapperboard, Music2, Shirt, Download, Settings as SettingsIcon,
  Minus, Square, X, Library, Play, FolderOpen, RefreshCw, CheckCircle2, AlertTriangle, XCircle, Clock, SquareTerminal, Hammer, StopCircle, Sparkles
} from 'lucide-react'
import { api } from './lib/api'
import logoUrl from './assets/logo.png'
import type { AppBootstrap, DiagnosticResult, DownloadSummary, InstallProgress, JavaInstallation, LaunchStatus, MinecraftVersionManifestV2, PlayerProfile, GameInstance } from '@shared/types'
import { HomePage, InstancesPage, VersionsPage, ResourcePacksPage, PerformancePage, ServersPage, MusicPage, WardrobePage, DownloadsPage, SettingsPage, SimplePage, ModsPage, CustomRpcPage } from './pages'

type PageMeta = { path: string; label: string; icon: any; section: 'play' | 'library' | 'community' | 'system'; badge?: string }

const NAV: PageMeta[] = [
  { path: '/', label: 'Home', icon: Home, section: 'play' },
  { path: '/instances', label: 'Instances', icon: Boxes, section: 'play' },
  { path: '/versions', label: 'Versions', icon: Library, section: 'play' },
  { path: '/mods', label: 'Mods', icon: Package, section: 'library', badge: 'Phase 3' },
  { path: '/modpacks', label: 'Modpacks', icon: Layers, section: 'library', badge: 'Phase 3' },
  { path: '/resource-packs', label: 'Resource Packs', icon: Palette, section: 'library' },
  { path: '/performance', label: 'Performance', icon: Gauge, section: 'library' },
  { path: '/friends', label: 'Friends', icon: Users, section: 'community', badge: 'Phase 5' },
  { path: '/servers', label: 'Servers', icon: Server, section: 'community' },
  { path: '/studio', label: 'FROGGY Studio', icon: Clapperboard, section: 'community', badge: 'Phase 7' },
  { path: '/music', label: 'Music', icon: Music2, section: 'community', badge: 'Phase 6' },
  { path: '/wardrobe', label: 'Wardrobe', icon: Shirt, section: 'community' },
  { path: '/downloads', label: 'Downloads', icon: Download, section: 'system' },
  { path: '/settings', label: 'Settings', icon: SettingsIcon, section: 'system' }
]

function useClock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t) }, [])
  return now
}

function Section({ title, items }: { title: string; items: PageMeta[] }) {
  return (
    <div className="nav-section">
      <div className="nav-section-label">{title}</div>
      <div className="nav-list">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <NavLink key={item.path} to={item.path} end={item.path === '/'} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Icon className="nav-icon" />
              <span className="nav-label">{item.label}</span>
              {item.badge ? <span className="nav-badge">{item.badge}</span> : null}
            </NavLink>
          )
        })}
      </div>
    </div>
  )
}

function RestoreIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="10" height="10" rx="2" />
      <path d="M7 15H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

function OverlayView() {
  const [boot, setBoot] = useState<AppBootstrap | null>(null)
  const [stats, setStats] = useState<any>(null)
  const [bridge, setBridge] = useState<any>(null)
  useEffect(() => { const load=()=>{ api.bootstrap().then(setBoot).catch(()=>{}); api.overlayGetStats().then(setStats).catch(()=>{}); (api as any).bridgeStatus().then(setBridge).catch(()=>{}) }; load(); const t=setInterval(load, 2000); return ()=>clearInterval(t) }, [])
  const s:any = boot?.settings
  const inst = boot?.instances.find((i:any)=>i.id===boot.activeInstanceId) || boot?.instances[0]
  const toggle = async (key:string) => {
    if (!boot) return
    const next = { overlay: { ...((boot.settings as any).overlay||{}), [key]: !(((boot.settings as any).overlay||{})[key]) } }
    const settings = await api.updateSettings(next as any)
    setBoot({ ...boot, settings } as any)
  }
  const sendBridge = async (cmd:any) => { try { await (api as any).bridgeCommand(cmd) } catch(e:any){ alert(e?.message||String(e)) } }
  const connected = !!bridge?.connected
  return (
    <div style={{ height:'100%', background:'#111', color:'#f5f5f5', padding:16, fontFamily:'Segoe UI, sans-serif', overflow:'auto' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14, ...( { WebkitAppRegion:'drag' } as any ) }}>
        <div style={{display:'flex', alignItems:'center', gap:10}}>
          <img src={logoUrl} alt="" style={{width:22,height:22,imageRendering:'pixelated'}} />
          <div><div style={{fontWeight:800, letterSpacing:'0.12em', fontSize:13}}>FROGGY OVERLAY</div><div style={{fontSize:11,color:'#a3a3a3'}}>{connected ? 'Minecraft connected' : 'Minecraft not connected'}</div></div>
        </div>
        <button className="btn btn-sm" style={{ ...( { WebkitAppRegion:'no-drag' } as any ) }} onClick={()=>api.overlayHide()}>Close</button>
      </div>
      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:14}}>
        <div className="stat-card"><div className="stat-label">CPU</div><div className="stat-value" style={{fontSize:18}}>{stats?.cpuCores || '?'} cores</div><div className="stat-meta">{(stats?.cpuModel||'').split(' ').slice(0,3).join(' ')}</div></div>
        <div className="stat-card"><div className="stat-label">RAM</div><div className="stat-value" style={{fontSize:18}}>{stats ? `${stats.usedMemMb}/${stats.totalMemMb} MB` : '...'}</div><div className="stat-meta">System memory</div></div>
        <div className="stat-card"><div className="stat-label">FPS</div><div className="stat-value" style={{fontSize:18}}>{connected && bridge?.fps != null ? bridge.fps : 'N/A'}</div><div className="stat-meta">{connected ? 'Live from mod' : 'Needs integration mod'}</div></div>
        <div className="stat-card"><div className="stat-label">Session</div><div className="stat-value" style={{fontSize:18}}>{connected && bridge?.sessionSeconds != null ? `${Math.floor(bridge.sessionSeconds/60)}m` : 'N/A'}</div><div className="stat-meta">{connected ? 'In-game session' : 'Not connected'}</div></div>
      </div>
      <div className="setting-card" style={{marginBottom:12}}>
        <div className="toggle-row"><div><div className="toggle-label">Fullbright</div><div className="toggle-desc">{connected ? 'Toggle in-game fullbright.' : 'Unavailable (needs integration mod).'}</div></div><button className="btn btn-sm" onClick={()=>connected ? sendBridge({type:'toggle_fullbright'}) : alert('Fullbright needs the FROGGY integration mod installed and running.')}>{connected ? (bridge?.fullbright ? 'ON' : 'OFF') : 'Unavailable'}</button></div>
        <div className="toggle-row"><div><div className="toggle-label">Discord Rich Presence</div><div className="toggle-desc">Show activity in Discord.</div></div><label className="toggle"><input type="checkbox" checked={!!s?.overlay?.showDiscord} onChange={()=>toggle('showDiscord')} /><span className="toggle-slider" /></label></div>
        <div className="toggle-row"><div><div className="toggle-label">Performance Mode</div><div className="toggle-desc">Use performance-focused settings.</div></div><label className="toggle"><input type="checkbox" checked={!!s?.overlay?.showPerformance} onChange={()=>toggle('showPerformance')} /><span className="toggle-slider" /></label></div>
        <div className="toggle-row"><div><div className="toggle-label">Overlay Enabled</div><div className="toggle-desc">Enable/disable hotkey overlay.</div></div><label className="toggle"><input type="checkbox" checked={!!s?.overlay?.enabled} onChange={()=>toggle('enabled')} /><span className="toggle-slider" /></label></div>
      </div>
      <div className="setting-card" style={{marginBottom:12}}>
        <div style={{fontWeight:700, marginBottom:8}}>Game Stats</div>
        <div style={{fontSize:13, color:'#d4d4d4', lineHeight:1.8}}>
          <div>Instance: <strong style={{color:'#fff'}}>{inst?.name || 'None'}</strong></div>
          <div>Version: <strong style={{color:'#fff'}}>{connected ? (bridge?.mcVersion || inst?.minecraftVersion || '-') : (inst?.minecraftVersion || '-')}</strong></div>
          <div>Biome: <strong style={{color:'#fff'}}>{connected ? (bridge?.biome || 'Unknown') : 'Unavailable (needs mod)'}</strong></div>
          <div>Coords: <strong style={{color:'#fff'}}>{connected && bridge?.x!=null ? `${Math.round(bridge.x)} ${Math.round(bridge.y)} ${Math.round(bridge.z)}` : 'Unavailable (needs mod)'}</strong></div>
          <div>Health/Food: <strong style={{color:'#fff'}}>{connected && bridge?.health!=null ? `${bridge.health} / ${bridge.food ?? '-'}` : 'Unavailable (needs mod)'}</strong></div>
          <div>Server/World: <strong style={{color:'#fff'}}>{connected ? (bridge?.serverName || bridge?.worldName || 'Singleplayer') : 'Unavailable (needs mod)'}</strong></div>
        </div>
      </div>
      <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
        <button className="btn btn-sm" onClick={()=>api.overlayShowMain()}>Open Launcher</button>
        <button className="btn btn-sm" onClick={()=>inst && api.openInstanceFolder(inst.id)}>Instance Folder</button>
        <button className="btn btn-sm" onClick={()=>inst && api.stopLaunch(inst.id)}>Stop Minecraft</button>
      </div>
      <div style={{marginTop:12, fontSize:11, color:'#a3a3a3'}}>Hotkey: {s?.overlay?.hotkey || 'RightShift'} (F8 fallback). Bridge: localhost:32145.</div>
    </div>
  )
}


function UpdateModal() {
  const [info, setInfo] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [progress, setProgress] = useState<any>(null)
  const [show, setShow] = useState(false)
  useEffect(() => { (async()=>{ try { const r = await (api as any).updatesCheck(); if (r?.updateAvailable) { setInfo(r); setShow(true) } } catch {} })() }, [])
  useEffect(() => { const off = (api as any).onUpdatesProgress?.((p:any)=>setProgress(p)); return () => { try{ off?.() }catch{} } }, [])
  if (!show || !info?.latest) return null
  const l = info.latest
  return (
    <div style={{position:'fixed', inset:0, background:'rgba(0,0,0,.6)', display:'grid', placeItems:'center', zIndex:9999}}>
      <div className="panel" style={{width:'min(860px, calc(100% - 32px))', maxHeight:'calc(100% - 32px)', overflow:'auto'}}>
        <div className="panel-header"><div><h3 className="panel-title">Update Available</h3><div className="panel-sub">Current {info.current} → Latest {l.version}</div></div><button className="btn btn-sm" onClick={()=>setShow(false)}>Later</button></div>
        <div className="panel-body">
          {msg && <div className="notice" style={{marginBottom:12}}>{msg}</div>}
          <div style={{fontSize:20, fontWeight:800, marginBottom:8}}>{l.title}</div>
          <div style={{whiteSpace:'pre-wrap', color:'var(--text-muted)', marginBottom:14}}>{l.notes || 'No release notes provided.'}</div>
          {Array.isArray(l.screenshot_urls) && l.screenshot_urls.length>0 && (
            <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))', gap:10, marginBottom:14}}>
              {l.screenshot_urls.map((u:string,i:number)=>(<a key={i} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" style={{width:'100%', borderRadius:12, border:'1px solid var(--panel-border)'}}/></a>))}
            </div>
          )}
          {progress && <div className="notice" style={{marginBottom:12}}>Downloading: {progress.percent || 0}% ({Math.round((progress.downloaded||0)/1024/1024)} MB)</div>}
          <div style={{display:'flex', gap:10, flexWrap:'wrap'}}>
            <button className="btn btn-primary" disabled={busy} onClick={async()=>{
              setBusy(true); setMsg(null)
              try {
                setMsg('Downloading update...')
                const dl = await (api as any).updatesDownload({ url: l.download_url, sha256: l.sha256 || null })
                setMsg('Download complete. Launching installer...')
                await (api as any).updatesInstall({ path: dl.path })
              } catch(e:any) { setMsg(e?.message || String(e)) }
              finally { setBusy(false) }
            }}>{busy ? 'Updating...' : 'Download & Install Update'}</button>
            <button className="btn" onClick={()=> (api as any).openExternal?.(l.download_url)}>Download Manually</button>
          </div>
        </div>
      </div>
    </div>
  )
}
export default function App() {
  const location = useLocation()
  const [boot, setBoot] = useState<AppBootstrap | null>(null)
  const [loading, setLoading] = useState(true)
  const [isMaximized, setIsMaximized] = useState(false)
  const [splashStatus, setSplashStatus] = useState('Initializing FROGGY...')
  const [manifest, setManifest] = useState<MinecraftVersionManifestV2 | null>(null)
  const [manifestError, setManifestError] = useState<string | null>(null)
  const [javas, setJavas] = useState<JavaInstallation[]>([])
  const [diag, setDiag] = useState<DiagnosticResult | null>(null)
  const [lockOpen, setLockOpen] = useState(false)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [launchMessage, setLaunchMessage] = useState<string | null>(null)
  const [installProgress, setInstallProgress] = useState<InstallProgress | null>(null)
  const [launchStatus, setLaunchStatus] = useState<LaunchStatus | null>(null)
  const [logs, setLogs] = useState<string[]>([])
  const [downloads, setDownloads] = useState<DownloadSummary | null>(null)
  const logsEndRef = useRef<HTMLDivElement | null>(null)
  const now = useClock()

  if (location.pathname === '/overlay') return <OverlayView />

  const activeProfile = useMemo(() => boot?.profiles.find((p) => p.id === boot.activeProfileId) || boot?.profiles[0] || null, [boot])
  const activeInstance = useMemo(() => boot?.instances.find((i) => i.id === boot.activeInstanceId) || boot?.instances[0] || null, [boot])

  async function refreshBootstrap() { const b = await api.bootstrap(); setBoot(b); return b }

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        setSplashStatus('Loading settings and profiles...')
        const b = await api.bootstrap()
        if (!mounted) return
        setBoot(b)
        setSplashStatus('Detecting Java runtimes...')
        const [javaList, diagnostics] = await Promise.all([api.detectJava().catch(() => []), api.diagnostics().catch(() => null)])
        if (!mounted) return
        setJavas(javaList); setDiag(diagnostics)
        setSplashStatus('Fetching Minecraft version catalog...')
        try { const m = await api.getVersionManifest(); if (mounted) setManifest(m) } catch (e: any) { if (mounted) setManifestError(e?.message || 'Failed to fetch version manifest') }
        try { const d = await api.getDownloads(); if (mounted) setDownloads(d) } catch {}
        setSplashStatus('Ready')
      } finally { if (mounted) setTimeout(() => setLoading(false), 700) }
    })()
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    const offP = api.onInstallProgress((p) => {
      setInstallProgress(p)
      if (p.stage === 'completed' || p.stage === 'failed' || p.stage === 'cancelled') {
        void refreshBootstrap()
      }
    })
    const offS = api.onLaunchStatus((s) => {
      setLaunchStatus(s)
      if (s.state === 'exited' || s.state === 'crashed' || s.state === 'error') void refreshBootstrap()
    })
    const offL = api.onLaunchLog((e) => {
      setLogs((prev) => {
        const next = [...prev, e.line]
        return next.length > 600 ? next.slice(next.length - 600) : next
      })
    })
    const offD = api.onDownloadsUpdate((s) => setDownloads(s))
    return () => { offP(); offS(); offL(); offD() }
  }, [])

  useEffect(() => { logsEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [logs.length])
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setLockOpen(false) }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey) }, [])
  useEffect(() => { if (!boot) return; document.documentElement.setAttribute('data-theme', boot.settings.appearance.theme === 'light' ? 'light' : 'dark') }, [boot?.settings.appearance.theme])
  useEffect(() => {
    api.windowIsMaximized().then(setIsMaximized).catch(() => {})
    const off = api.onWindowMaximizedChanged(setIsMaximized)
    return () => { off() }
  }, [])

  const onContextMenu = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement
    if (target.closest('input, textarea, select, button, a, .no-lock')) return
    e.preventDefault(); setLockOpen(true)
  }

  const updateSettings = async (patch: any) => { const next = await api.updateSettings(patch); setBoot((prev) => (prev ? { ...prev, settings: next } : prev)) }

  const createQuickInstance = async () => {
    if (!manifest) { setLaunchMessage('Version catalog is not loaded yet. Open Versions and refresh the catalog.'); return }
    setBusyAction('create-instance')
    try {
      const inst = await api.createInstance({ name: `FROGGY ${manifest.latest.release}`, minecraftVersion: manifest.latest.release, loader: 'vanilla' })
      await refreshBootstrap()
      setLaunchMessage(`Instance "${inst.name}" created. Click Install to download Minecraft files, then Play.`)
    } finally { setBusyAction(null) }
  }

  const handleInstall = async () => {
    const instance = activeInstance
    if (!instance) { setLaunchMessage('No instance selected. Create an instance first.'); return }
    if (busyAction === 'install') return
    setBusyAction('install'); setLaunchMessage(`Installing ${instance.minecraftVersion} for "${instance.name}"...`); setLogs([])
    void api.installVersion({ instanceId: instance.id }).then(async () => {
      await refreshBootstrap()
      setLaunchMessage(`Minecraft ${instance.minecraftVersion} installed for "${instance.name}". You can now press Play.`)
    }).catch((e: any) => {
      setLaunchMessage(`Install failed: ${e?.message || String(e)}`)
    }).finally(() => { setBusyAction(null) })
  }

  const handlePlay = async () => {
    if (!boot) return
    setBusyAction('launch'); setLaunchMessage(null); setLogs([])
    try {
      let instance = activeInstance
      const profile = activeProfile
      if (!profile) { setLaunchMessage('No profile selected. Create or select a profile in Settings.'); return }
      if (!instance) {
        if (!manifest) { setLaunchMessage('No instance exists and version catalog is unavailable.'); return }
        const created = await api.createInstance({ name: `FROGGY ${manifest.latest.release}`, minecraftVersion: manifest.latest.release, loader: 'vanilla' })
        instance = created
        await refreshBootstrap()
        setLaunchMessage(`Created instance "${created.name}". Installing before launch...`)
        await api.installVersion({ instanceId: created.id })
        await refreshBootstrap()
      }
      const inst = instance!
      const plan = await api.prepareLaunch({ instanceId: inst.id, profileId: profile.id })
      if (!plan.ok) {
        const needsInstall = plan.issues.some((i: string) => i.toLowerCase().includes('not installed'))
        const needsJava = plan.issues.some((i: string) => i.toLowerCase().includes('java'))
        if (needsInstall) {
          setLaunchMessage('Minecraft is not installed yet. Installing now...')
          await api.installVersion({ instanceId: inst.id })
          await refreshBootstrap()
        } else if (needsJava) {
          setLaunchMessage('Required Java runtime is missing. FROGGY will install it automatically...')
          // continue to startLaunch which auto-installs managed Java
        } else {
          setLaunchMessage(`Cannot launch yet:\n- ${plan.issues.join('\n- ')}`)
          return
        }
      }
      const status = await api.startLaunch({ instanceId: instance!.id, profileId: profile.id })
      setLaunchStatus(status)
      setLaunchMessage(`Minecraft started (PID ${status.pid ?? 'unknown'}). Logs are shown below.`)
    } catch (e: any) {
      setLaunchMessage(e?.message || String(e))
    } finally { setBusyAction(null) }
  }

  const handleStop = async () => {
    if (!activeInstance) return
    await api.stopLaunch(activeInstance.id)
  }

  const openGameDir = async () => { if (!boot) return; await api.openPath(boot.settings.minecraft.gameDirectory || boot.defaultGameDir) }
  const theme = boot?.settings.appearance.theme === 'light' ? 'light' : 'dark'
  const isRunning = launchStatus?.state === 'running' || launchStatus?.state === 'launching' || launchStatus?.state === 'preparing' || launchStatus?.state === 'java'
  const isInstalling = installProgress?.stage === 'resolving' || installProgress?.stage === 'downloading' || installProgress?.stage === 'verifying' || installProgress?.stage === 'extracting' || installProgress?.stage === 'finalizing'

  return (
    <div className="app-root" data-theme={theme} onContextMenu={onContextMenu}>
      <UpdateModal />
      <div className="ambient" aria-hidden><div className="ambient-orb a" /><div className="ambient-orb b" /><div className="ambient-orb c" /></div>
      <div className={`splash ${loading ? '' : 'hidden'}`}>
        <img src={logoUrl} alt="FROGGY" style={{ width: 84, height: 84, imageRendering: 'pixelated', marginBottom: 18, filter: 'drop-shadow(0 0 30px rgba(255,255,255,0.12))' }} />
        <div className="splash-logo">FROGGY</div>
        <div className="splash-sub">Minecraft Launcher</div>
        <div className="splash-bar"><div className="splash-bar-fill" /></div>
        <div className="splash-status">{splashStatus}</div>
      </div>

      {lockOpen && (
        <div className="lock-overlay" role="dialog" aria-label="FROGGY quick overlay">
          <p className="lock-time">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
          <div className="lock-date">{now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</div>
          <div className="lock-card">
            <div><div className="hero-side-label">Player</div><div className="hero-side-value" style={{ marginTop: 8 }}>{activeProfile?.name || 'No profile'}</div><div className="hero-side-sub">{activeProfile?.type === 'microsoft' ? 'Microsoft account' : 'Local/offline profile'} Â· {activeInstance?.name || 'No instance selected'}</div></div>
            <div><div className="hero-side-label">System</div><div className="hero-side-value" style={{ marginTop: 8 }}>{boot ? boot.platform : '...'}</div><div className="hero-side-sub">FROGGY v{boot?.appVersion || '0.2.0'} Â· Right-click background opens this overlay</div></div>
          </div>
          <div className="lock-actions">
            <button className="btn" onClick={() => { setLockOpen(false); void openGameDir() }}><FolderOpen size={16} /> Open Game Folder</button>
            <button className="btn" onClick={() => { void api.openExternal('https://www.youtube.com') }}>YouTube</button>
            <button className="btn btn-primary" onClick={() => setLockOpen(false)}>Unlock</button>
          </div>
          <div className="lock-hint">Press Escape or click Unlock to return to FROGGY.</div>
        </div>
      )}

      <header className="titlebar" onDoubleClick={(e) => { const t = e.target as HTMLElement; if (!t.closest('.window-controls')) api.windowMaximize() }}>
        <div className="titlebar-brand">
          <div className="brand-mark" style={{ padding: 4, background: 'rgba(255,255,255,0.06)' }}>
            <img src={logoUrl} alt="FROGGY" style={{ width: 20, height: 20, imageRendering: 'pixelated' }} />
          </div>
          <span>FROGGY</span>
          <span className="brand-sub">PREMIUM LAUNCHER</span>
        </div>
        <div className="window-controls">
          <button className="win-btn" onClick={() => api.windowMinimize()} aria-label="Minimize" title="Minimize"><Minus size={16} /></button>
          <button className="win-btn" onClick={() => api.windowMaximize()} aria-label={isMaximized ? 'Restore' : 'Maximize'} title={isMaximized ? 'Restore' : 'Maximize'}>
            {isMaximized ? <RestoreIcon size={14} /> : <Square size={13} />}
          </button>
          <button className="win-btn close" onClick={() => api.windowClose()} aria-label="Close" title="Close"><X size={16} /></button>
        </div>
      </header>

      <div className="shell">
        <aside className="sidebar">
          <Section title="Play" items={NAV.filter((n) => n.section === 'play')} />
          <Section title="Library" items={NAV.filter((n) => n.section === 'library')} />
          <Section title="Community" items={NAV.filter((n) => n.section === 'community')} />
          <div className="sidebar-spacer" />
          <Section title="System" items={NAV.filter((n) => n.section === 'system')} />
          <div className="sidebar-profile">
            <div className="avatar">{(activeProfile?.name || 'P').slice(0, 1).toUpperCase()}</div>
            <div className="sidebar-profile-meta">
              <div className="sidebar-profile-name">{activeProfile?.name || 'No profile'}</div>
              <div className="sidebar-profile-type">{activeProfile?.type === 'microsoft' ? 'Microsoft' : 'Local profile'}</div>
            </div>
          </div>
        </aside>

        <main className="main-content">
          <Routes>
            <Route path="/" element={<HomePage boot={boot} manifest={manifest} manifestError={manifestError} activeProfile={activeProfile} activeInstance={activeInstance} javas={javas} diag={diag} launchMessage={launchMessage} busyAction={busyAction} onPlay={handlePlay} onInstall={handleInstall} onStop={handleStop} onCreateInstance={createQuickInstance} onOpenGameDir={openGameDir} onRefreshManifest={async () => { try { setManifestError(null); setManifest(await api.getVersionManifest()) } catch (e: any) { setManifestError(e?.message || 'Failed to refresh') } }} installProgress={installProgress} launchStatus={launchStatus} logs={logs} logsEndRef={logsEndRef} isRunning={isRunning} isInstalling={isInstalling} />} />
            <Route path="/instances" element={<InstancesPage boot={boot} manifest={manifest} refresh={refreshBootstrap} installProgress={installProgress} onInstall={async (id) => { await api.setActiveInstance(id); await refreshBootstrap(); if (busyAction === 'install') return; setBusyAction('install'); setLaunchMessage('Installing...'); void api.installVersion({ instanceId: id }).then(async ()=>{ await refreshBootstrap(); setLaunchMessage('Install completed.') }).catch((e:any)=> setLaunchMessage(`Install failed: ${e?.message||String(e)}`)).finally(()=> setBusyAction(null)) }} />} />
            <Route path="/versions" element={<VersionsPage manifest={manifest} manifestError={manifestError} refreshManifest={async () => { setManifestError(null); try { setManifest(await api.getVersionManifest()) } catch (e: any) { setManifestError(e?.message || 'Failed') } }} />} />
            <Route path="/mods" element={<ModsPage boot={boot} />} />
            <Route path="/modpacks" element={<SimplePage title="Modpacks" kicker="Library" subtitle="Modpack browsing/import/export and provider integrations are planned for Phase 3. The instance model already supports isolated directories per instance/modpack." icon={Layers} actions={[{ label: 'Create Instance', to: '/instances' }]} />} />
            <Route path="/resource-packs" element={<ResourcePacksPage boot={boot} />} />
            <Route path="/performance" element={<PerformancePage boot={boot} updateSettings={updateSettings} systemInfo={diag} />} />
            <Route path="/friends" element={<SimplePage title="Friends & Social" kicker="Community" subtitle="Friends, presence, chat, and voice rooms require a FROGGY social backend and secure real-time transport (Phase 5). The UI and account model are being built so this plugs in cleanly." icon={Users} actions={[{ label: 'Open Settings', to: '/settings' }]} />} />
            <Route path="/servers" element={<ServersPage />} />
            <Route path="/studio" element={<SimplePage title="FROGGY Studio" kicker="Create" subtitle="Recording and video editing are Phase 7. The planned implementation uses native capture + FFmpeg with hardware acceleration where available, kept modular so it does not impact launcher performance." icon={Clapperboard} actions={[{ label: 'Performance Settings', to: '/performance' }]} />} />
            <Route path="/music" element={<MusicPage boot={boot} updateSettings={updateSettings} />} />
            <Route path="/wardrobe" element={<WardrobePage boot={boot} refresh={refreshBootstrap} />} />
            <Route path="/downloads" element={<DownloadsPage downloads={downloads} onRefresh={async () => setDownloads(await api.getDownloads())} onClear={async () => setDownloads(await api.clearDownloads())} />} />
            <Route path="/settings" element={<SettingsPage boot={boot} updateSettings={updateSettings} javas={javas} refreshJava={async () => setJavas(await api.detectJava())} refresh={refreshBootstrap} />} />
            <Route path="*" element={<SimplePage title="Not found" kicker="FROGGY" subtitle="This page does not exist." icon={Home} actions={[{ label: 'Go Home', to: '/' }]} />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

