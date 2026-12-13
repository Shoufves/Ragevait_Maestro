const { app, BrowserWindow } = require('electron')
const path = require('node:path')

if (require('electron-squirrel-startup')) app.quit()
else app.whenReady().then(() => {
  const window = new BrowserWindow({
    width: 1240, height: 840, minWidth: 360, minHeight: 540,
    autoHideMenuBar: true, backgroundColor: '#fafbf8',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', event => event.preventDefault())
  window.loadFile(path.join(__dirname, '../dist/index.html'))
})
app.on('window-all-closed', () => app.quit())
