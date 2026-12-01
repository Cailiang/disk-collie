// Playwright's own preload sets password-store=basic. This later test preload
// restores the real Secret Service before Electron initializes the application.
const {app}=require('electron')
if(process.platform==='linux')app.commandLine.appendSwitch('password-store','gnome-libsecret')
