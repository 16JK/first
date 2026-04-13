// Preload script - expose safe APIs to renderer
const { contextBridge } = require('electron');

// Expose platform info if needed
contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
});
