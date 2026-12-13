module.exports = {
  outDir: process.env.FORGE_OUT_DIR,
  packagerConfig: {
    electronZipDir: process.env.ELECTRON_ZIP_DIR,
    asar: true,
    icon: require('node:path').resolve(__dirname, 'branding/maestro.ico'),
    executableName: 'RagebaitMaestro',
    ignore: [/^\/(?!dist(?:\/|$)|electron(?:\/|$)|package\.json$|node_modules(?:\/|$))/, /^\/node_modules\/(?!electron-squirrel-startup(?:\/|$)|debug(?:\/|$)|ms(?:\/|$))/],
  },
  makers: [{ name: '@electron-forge/maker-squirrel', config: { name: 'RagebaitMaestro', setupExe: 'Setup.exe',
    setupIcon: require('node:path').resolve(__dirname, 'branding/maestro.ico') } }],
}
