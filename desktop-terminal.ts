import { type BrowserWindow, type IpcMainEvent, type IpcMainInvokeEvent, WebContentsView, ipcMain } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawn, type IPty } from 'node-pty'

const terminalFile = join(import.meta.dirname, 'terminal.html')
const terminalUrl = pathToFileURL(terminalFile).href
const environment = ['HOME', 'USER', 'LOGNAME', 'PATH', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TMPDIR', 'SSH_AUTH_SOCK']

export function registerTerminals(dashboard: BrowserWindow, origin: string, workspace: string) {
  const terminals = new Map<string, { view: WebContentsView; exited: boolean }>()
  const trusted = (event: IpcMainEvent | IpcMainInvokeEvent) =>
    event.sender === dashboard.webContents && event.senderFrame === dashboard.webContents.mainFrame &&
    new URL(event.senderFrame.url).origin === origin
  const layout = (event: IpcMainEvent, id: unknown, bounds: unknown) => {
    if (!trusted(event) || typeof id !== 'string') return
    const view = terminals.get(id)?.view
    if (!view) return
    if (!bounds || typeof bounds !== 'object') { view.setVisible(false); return }
    const { x, y, width, height } = bounds as Record<string, unknown>
    if (typeof x !== 'number' || typeof y !== 'number' || typeof width !== 'number' || typeof height !== 'number' ||
        ![x, y, width, height].every(Number.isInteger)) return
    const [viewportWidth, viewportHeight] = dashboard.getContentSize()
    const zoom = dashboard.webContents.getZoomFactor()
    const left = Math.round(x * zoom)
    const top = Math.round(y * zoom)
    const displayWidth = Math.min(Math.round(width * zoom), viewportWidth - left)
    const displayHeight = Math.min(Math.round(height * zoom), viewportHeight - top)
    if (left < 0 || top < 0 || displayWidth < 1 || displayHeight < 1) { view.setVisible(false); return }
    const wasVisible = view.getVisible()
    view.setBounds({ x: left, y: top, width: displayWidth, height: displayHeight })
    view.setVisible(true)
    if (!wasVisible) view.webContents.focus()
  }
  ipcMain.on('timeline:layout-terminal', layout)
  dashboard.webContents.on('did-start-loading', () => {
    for (const { view } of terminals.values()) view.setVisible(false)
  })
  ipcMain.handle('timeline:open-terminal', async (event, id: unknown) => {
    if (!trusted(event) || typeof id !== 'string' || (id !== '' && !/^[A-Z][A-Z0-9_]*-\d+$/.test(id))) return false
    const previous = terminals.get(id)
    if (previous && !previous.exited) return true

    if (previous) {
      dashboard.contentView.removeChildView(previous.view)
      previous.view.webContents.close()
    }
    const view = new WebContentsView({
      webPreferences: { preload: join(import.meta.dirname, 'terminal-preload.cjs'), sandbox: true, contextIsolation: true },
    })
    const terminal = { view, exited: false }
    terminals.set(id, terminal)
    view.setVisible(false)
    view.setBackgroundColor('#1e2227')
    dashboard.contentView.addChildView(view)
    const contents = view.webContents
    contents.on('will-navigate', event => event.preventDefault())
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))

    let session: IPty | undefined
    const send = (data: string) => { if (!contents.isDestroyed()) contents.send('terminal:output', data) }
    contents.ipc.on('terminal:resize', (event, cols: unknown, rows: unknown) => {
      if (event.senderFrame !== contents.mainFrame || event.senderFrame.url !== terminalUrl ||
          typeof cols !== 'number' || typeof rows !== 'number' ||
          !Number.isInteger(cols) || !Number.isInteger(rows) || cols < 2 || rows < 1 || cols > 500 || rows > 300) return
      if (terminal.exited) return
      if (session) { session.resize(cols, rows); return }
      try {
        const env = Object.fromEntries(environment.map(name => [name, process.env[name]]).filter(([, value]) => value))
        session = spawn('/bin/zsh', ['-il'], { cwd: workspace, cols, rows, env, name: 'xterm-256color' })
        session.onData(send)
        session.onExit(({ exitCode }) => {
          terminal.exited = true
          session = undefined
          send(`\r\n[Shell exited with status ${exitCode}. Hide and reopen this terminal to start another session.]\r\n`)
        })
      } catch {
        terminal.exited = true
        send('\r\n[Could not start zsh in this directory.]\r\n')
      }
    })
    contents.ipc.on('terminal:input', (event, data: unknown) => {
      if (event.senderFrame === contents.mainFrame && event.senderFrame.url === terminalUrl && typeof data === 'string') {
        session?.write(data)
      }
    })
    contents.on('destroyed', () => session?.kill())
    try {
      await contents.loadFile(terminalFile)
      return true
    } catch {
      terminals.delete(id)
      if (!dashboard.isDestroyed()) dashboard.contentView.removeChildView(view)
      if (!contents.isDestroyed()) contents.close()
      return false
    }
  })
  dashboard.on('closed', () => {
    ipcMain.removeHandler('timeline:open-terminal')
    ipcMain.off('timeline:layout-terminal', layout)
    for (const { view } of terminals.values()) {
      if (!view.webContents.isDestroyed()) view.webContents.close()
    }
  })
}
