const { app, BrowserWindow, Menu, protocol, net } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

// Serve the Vite build over a secure custom scheme instead of file:// so that
// fetch() of the GLB assets, localStorage and ES modules all behave as on the web.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
])

const root = path.join(__dirname, '..', 'dist-desktop')

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#0b1220',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    webPreferences: { contextIsolation: true, sandbox: true },
  })
  win.loadURL('app://game/index.html')
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen())
      event.preventDefault()
    }
  })
  win.webContents.once('did-finish-load', () => {
    if (!process.env.DD_SMOKE) return
    setTimeout(async () => {
      const result = await win.webContents.executeJavaScript(`(() => {
        const c = document.querySelector('canvas')
        const gl = c && (c.getContext('webgl2') || c.getContext('webgl'))
        return { canvas: c ? [c.width, c.height] : null, gl: !!gl, text: document.body.innerText.slice(0, 80) }
      })()`)
      console.log('SMOKE', JSON.stringify(result))
      app.exit(result.gl ? 0 : 1)
    }, 6000)
  })
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  protocol.handle('app', (request) => {
    const rel = decodeURIComponent(new URL(request.url).pathname).replace(/^\/+/, '') || 'index.html'
    const file = path.normalize(path.join(root, rel))
    if (!file.startsWith(root)) return new Response('Not found', { status: 404 })
    return net.fetch(pathToFileURL(file).toString())
  })
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
