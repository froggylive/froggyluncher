import { app, shell, BrowserWindow, ipcMain, dialog, nativeTheme, globalShortcut } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync } from 'fs'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { registerIpc } from './ipc'
import os from 'os'
import { spawn } from 'child_process'
import { ensureAppDirs } from './paths'
import { getStore } from './store'
import { initDiscordPresence, shutdownDiscordPresence, DEFAULT_RPC_CONFIG } from './services/discordPresence'
import { startGameBridge, stopGameBridge, getGameBridgeStatus, queueGameBridgeCommand } from './services/gameBridge'

let mainWindowRef: BrowserWindow | null = null
let overlayWindowRef: BrowserWindow | null = null
let rightShiftHook: any = null

function getMainWindow() { return mainWindowRef }

function createOverlayWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 420,
    height: 620,
    show: false,
    frame: false,
    transparent: false,
    resizable: true,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: '#111111',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  win.webContents.setWindowOpenHandler((details) => {
    if (details.url.startsWith('https://')) shell.openExternal(details.url)
    return { action: 'deny' }
  })
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'] + '#/overlay')
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'), { hash: '/overlay' })
  }
  overlayWindowRef = win
  win.on('closed', () => { overlayWindowRef = null })
  return win
}

function toggleOverlay() {
  const settings = getStore().get('settings') as any
  if (!settings?.overlay?.enabled) return
  if (!overlayWindowRef) createOverlayWindow()
  const win = overlayWindowRef!
  if (win.isVisible()) win.hide()
  else { win.show(); win.focus() }
}

function stopRightShiftHook() {
  if (rightShiftHook) {
    try { rightShiftHook.kill() } catch {}
    rightShiftHook = null
  }
}

function startRightShiftHook() {
  stopRightShiftHook()
  const fs = require('fs')
  const candidates = [
    join(__dirname, '../../resources/right-shift-hook.ps1'),
    join(process.resourcesPath || '', 'resources/right-shift-hook.ps1'),
    join(process.resourcesPath || '', 'app.asar.unpacked/resources/right-shift-hook.ps1'),
    join(app.getAppPath(), 'resources/right-shift-hook.ps1')
  ]
  const script = candidates.find(p => fs.existsSync(p))
  if (!script) return
  try {
    const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true })
    rightShiftHook = child
    let buf = ''
    child.stdout.on('data', (d: Buffer) => {
      buf += d.toString('utf-8')
      const lines = buf.split(/\r?\n/)
      buf = lines.pop() || ''
      for (const line of lines) {
        if (line.trim() === 'RSHIFT') toggleOverlay()
      }
    })
    child.on('exit', () => { if (rightShiftHook === child) rightShiftHook = null })
  } catch {}
}

function registerOverlayHotkey() {
  globalShortcut.unregisterAll()
  stopRightShiftHook()
  const settings = getStore().get('settings') as any
  const hotkey = (settings?.overlay?.hotkey || 'F8').trim()
  if (hotkey.toLowerCase() === 'rightshift' || hotkey.toLowerCase() === 'right shift') {
    startRightShiftHook()
    // keep F8 fallback
    try { globalShortcut.register('F8', toggleOverlay) } catch {}
    return
  }
  try {
    globalShortcut.register(hotkey, toggleOverlay)
  } catch {
    try { globalShortcut.register('F8', toggleOverlay) } catch {}
  }
}

function createWindow(): BrowserWindow {
  const settings = getStore().get('settings')
  const width = 1440
  const height = 900

  const mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: 1100,
    minHeight: 720,
    show: false,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: settings.appearance.theme === 'light' ? '#f4f8f5' : '#0b1510',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  mainWindowRef = mainWindow

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  const sendMax = () => mainWindow.webContents.send('window:maximized-changed', mainWindow.isMaximized())
  mainWindow.on('maximize', sendMax)
  mainWindow.on('unmaximize', sendMax)

  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (details.url.startsWith('https://')) {
      shell.openExternal(details.url)
    }
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.FROGGY.launcher')
  ensureAppDirs()

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  registerIpc()
  createWindow()
  registerOverlayHotkey()
  const savedRpc = { ...DEFAULT_RPC_CONFIG, ...(((getStore() as any).get('discordRpc')) || {}) }
  void initDiscordPresence(savedRpc)
  startGameBridge()

  ipcMain.handle('overlay:toggle', () => { toggleOverlay(); return true })
  ipcMain.handle('overlay:hide', () => { overlayWindowRef?.hide(); return true })
  ipcMain.handle('overlay:show-main', () => { mainWindowRef?.show(); mainWindowRef?.focus(); return true })
  ipcMain.handle('overlay:set-hotkey', (_, hotkey: string) => {
    const store = getStore(); const settings:any = store.get('settings')
    store.set('settings', { ...settings, overlay: { ...(settings.overlay||{}), hotkey } })
    registerOverlayHotkey()
    return true
  })
  ipcMain.handle('overlay:get-stats', () => {
    const total = os.totalmem(); const free = os.freemem()
    return { cpuCores: os.cpus().length, cpuModel: os.cpus()[0]?.model || '', totalMemMb: Math.round(total/1024/1024), usedMemMb: Math.round((total-free)/1024/1024), freeMemMb: Math.round(free/1024/1024), platform: process.platform }
  })
  ipcMain.handle('bridge:status', () => getGameBridgeStatus())
  ipcMain.handle('bridge:command', (_, cmd:any) => { queueGameBridgeCommand(cmd); return { ok:true } })

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  globalShortcut.unregisterAll()
  stopRightShiftHook()
  stopGameBridge()
  void shutdownDiscordPresence()
})

