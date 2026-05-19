// Provide window.localStorage for plugin code that uses it directly.
// btoa/atob and crypto are available as Node 20+ globals and don't need window.*.
const store = new Map();

global.window = {
    localStorage: {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k),
        clear: () => store.clear(),
    },
};
