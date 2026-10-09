import { showGraphModal } from '../features/asset-graph.js';
import { showSettingsModal } from './modal.js';
import { settingsStore, applySettings } from '../core/config.js';
import { icon } from './shared.js';

export function createPanel() {
    if (document.getElementById('mf-extension-panel')) return;
    const panel = document.createElement('aside');
    panel.id = 'mf-extension-panel'; panel.className = 'mf-app mf-launcher';
    panel.setAttribute('aria-label', 'Asset Graph');
    panel.innerHTML = `<button type="button" id="btn-show-graph" aria-label="グラフを表示">${icon('chart')}<span>グラフを表示</span></button><button type="button" id="btn-show-settings" class="mf-icon-button" aria-label="テーマと設定">${icon('settings')}</button><button type="button" id="mf-extension-toggle" class="mf-icon-button" aria-label="パネルを折りたたむ" aria-expanded="true">${icon('chevron')}</button>`;
    document.body.appendChild(panel);
    panel.querySelector('#btn-show-graph').addEventListener('click', showGraphModal);
    panel.querySelector('#btn-show-settings').addEventListener('click', showSettingsModal);
    panel.querySelector('#mf-extension-toggle').addEventListener('click', event => {
        const collapsed = panel.classList.toggle('is-collapsed');
        const button = event.currentTarget;
        button.setAttribute('aria-expanded', String(!collapsed));
        button.setAttribute('aria-label', collapsed ? 'パネルを展開する' : 'パネルを折りたたむ');
    });
    applySettings(panel, settingsStore.get());
    settingsStore.subscribe(settings => applySettings(panel, settings));
}
