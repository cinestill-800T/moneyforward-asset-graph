const memory = {};

/** Extension-local storage; memory fallback only when Chrome storage is unavailable. */
export function getStorage() {
    return globalThis.chrome?.storage?.local || {
        async get(key) { return key == null ? { ...memory } : { [key]: memory[key] }; },
        async set(values) { Object.assign(memory, values); },
        async remove(keys) { for (const key of [].concat(keys)) delete memory[key]; }
    };
}
