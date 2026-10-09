import { COLOR_PRESETS, settingsStore, applySettings } from '../core/config.js';
import { getCacheSize, clearCache } from '../api/cache.js';
import { escapeHTML as e, icon, trapFocus } from './shared.js';

let disposeCurrent;
export function showSettingsModal() {
    disposeCurrent?.();
    const previousFocus = document.activeElement;
    const root = document.createElement('div');
    root.className = 'mf-app mf-overlay mf-settings-overlay';
    const current = settingsStore.get();
    const currentIndex = COLOR_PRESETS.findIndex(preset => preset.colors.every((color, index) => color === current.theme[`color${index + 1}`]));
    root.innerHTML = `<section class="mf-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="mf-settings-title">
      <header class="mf-header"><h2 id="mf-settings-title">テーマと設定</h2><button type="button" id="mf-settings-close" class="mf-icon-button" aria-label="設定を閉じる">${icon('close')}</button></header>
      <div class="mf-settings-content"><label class="mf-setting-row">カラーテーマ<select id="mf-theme-preset-select">${currentIndex < 0 ? '<option value="custom">現在のテーマ</option>' : ''}${COLOR_PRESETS.map((preset, index) => `<option value="${index}">${e(preset.name)}</option>`).join('')}</select></label>
      <div class="mf-theme-preview">${[1, 2, 3, 4].map(index => `<span style="background:var(--mf-accent-${index})"></span>`).join('')}</div>
      <label class="mf-setting-row">ダークモード<input id="mf-dark-mode-toggle" type="checkbox" ${current.dark ? 'checked' : ''}></label>
      <div class="mf-cache-section"><h3>データキャッシュ</h3><p id="mf-cache-info">確認中…</p><p class="mf-hint">過去の取得データを削除します。テーマ設定は残ります。</p><button type="button" id="mf-clear-cache">キャッシュをすべて削除</button></div>
      <p id="mf-settings-status" role="status" aria-live="polite"></p><button type="button" id="mf-settings-save" class="mf-primary">設定を保存</button><a class="mf-support" href="https://www.buymeacoffee.com/cinestill_800t" target="_blank" rel="noopener noreferrer">開発者を支援</a></div></section>`;
    document.body.appendChild(root);
    const $ = selector => root.querySelector(selector);
    $('#mf-theme-preset-select').value = currentIndex < 0 ? 'custom' : String(currentIndex);
    const listener = new AbortController();
    let armed = false, timer, closed = false;
    function selection() {
        const preset = COLOR_PRESETS[Number($('#mf-theme-preset-select').value)];
        return { dark: $('#mf-dark-mode-toggle').checked, theme: preset ? Object.fromEntries(preset.colors.map((color, index) => [`color${index + 1}`, color])) : current.theme };
    }
    applySettings(root, current);
    root.addEventListener('change', () => applySettings(root, selection()), { signal: listener.signal });
    function close() {
        if (closed) return;
        closed = true; clearTimeout(timer); listener.abort(); root.remove(); disposeCurrent = null;
        if (previousFocus?.isConnected) previousFocus.focus();
    }
    disposeCurrent = close;
    $('#mf-settings-close').addEventListener('click', close, { signal: listener.signal });
    root.addEventListener('keydown', event => { trapFocus(root, event); if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } }, { signal: listener.signal });
    async function updateSize() {
        try { const result = await getCacheSize(); if (!closed) $('#mf-cache-info').textContent = `${result.count}件・${result.size} KB`; }
        catch { if (!closed) $('#mf-cache-info').textContent = 'キャッシュ情報を取得できませんでした'; }
    }
    $('#mf-clear-cache').addEventListener('click', async () => {
        const button = $('#mf-clear-cache');
        if (!armed) {
            armed = true; button.textContent = 'もう一度押すと削除します';
            timer = setTimeout(() => { armed = false; button.textContent = 'キャッシュをすべて削除'; }, 4000);
            return;
        }
        clearTimeout(timer); armed = false; button.disabled = true;
        try { const count = await clearCache(); if (!closed) $('#mf-settings-status').textContent = `${count}件のキャッシュを削除しました`; await updateSize(); }
        catch { if (!closed) $('#mf-settings-status').textContent = 'キャッシュを削除できませんでした'; }
        finally { button.disabled = false; button.textContent = 'キャッシュをすべて削除'; }
    }, { signal: listener.signal });
    $('#mf-settings-save').addEventListener('click', async () => {
        const button = $('#mf-settings-save'); button.disabled = true;
        try { await settingsStore.save(selection()); close(); }
        catch { if (!closed) { $('#mf-settings-status').textContent = '設定を保存できませんでした。再試行してください。'; button.disabled = false; } }
    }, { signal: listener.signal });
    $('#mf-settings-close').focus();
    void updateSize();
}
