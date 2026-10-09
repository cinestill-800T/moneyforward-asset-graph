import { settingsStore } from './config.js';
import { createPanel } from '../ui/panel.js';

async function initialize() {
    try { await settingsStore.load(); }
    catch (error) { console.warn('Asset Graph: 設定を読み込めないため初期テーマで起動します', error); }
    createPanel();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once: true });
else void initialize();
