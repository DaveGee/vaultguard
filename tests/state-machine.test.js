import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import VaultGuardPlugin from '../index.js';

// ---------------------------------------------------------------------------
// Shared factory — create a plugin instance with controllable dependencies.
// ---------------------------------------------------------------------------

function makePlugin({ storedData = null, sentinelExists = false } = {}) {
    const mockAdapter = {
        basePath: '/test/vault',
        exists: vi.fn().mockResolvedValue(sentinelExists),
        read: vi.fn().mockResolvedValue('{}'),
        write: vi.fn().mockResolvedValue(undefined),
        getResourcePath: vi.fn(p => p),
    };

    const mockApp = {
        vault: {
            adapter: mockAdapter,
            getName: () => 'test-vault',
            getMarkdownFiles: vi.fn(() => []),
            read: vi.fn(),
            modify: vi.fn(),
        },
        workspace: { onLayoutReady: vi.fn() },
        commands: { executeCommandById: vi.fn() },
        setting: { openTabById: vi.fn() },
    };

    const plugin = new VaultGuardPlugin(mockApp, {
        id: 'vaultguard',
        dir: '.obsidian/plugins/vaultguard',
    });

    plugin.loadData = vi.fn().mockResolvedValue(storedData);
    plugin.saveData = vi.fn().mockResolvedValue(undefined);

    return plugin;
}

// ---------------------------------------------------------------------------
// Tier 2a — loadPluginData() state machine
// ---------------------------------------------------------------------------

describe('loadPluginData() phase transitions', () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    it('SETUP when all three stores are empty', async () => {
        const plugin = makePlugin({ storedData: null, sentinelExists: false });
        await plugin.loadPluginData();
        expect(plugin.state.phase).toBe('SETUP');
    });

    it('TAMPERED when sentinel exists but credentials are absent', async () => {
        const plugin = makePlugin({ storedData: null, sentinelExists: true });
        await plugin.loadPluginData();
        expect(plugin.state.phase).toBe('TAMPERED');
    });

    it('TAMPERED when localStorage guard exists but credentials are absent', async () => {
        const plugin = makePlugin({ storedData: null, sentinelExists: false });
        window.localStorage.setItem(plugin._lsKey, JSON.stringify({ v: 1, salt: 'abc' }));
        await plugin.loadPluginData();
        expect(plugin.state.phase).toBe('TAMPERED');
    });

    it('LOCKED when credentials present and localStorage is absent (bootstraps LS)', async () => {
        const plugin = makePlugin({
            storedData: { salt: 'abc123', encryptedSettings: 'encrypted' },
            sentinelExists: true,
        });
        await plugin.loadPluginData();
        expect(plugin.state.phase).toBe('LOCKED');
        // LS should have been bootstrapped
        expect(window.localStorage.getItem(plugin._lsKey)).not.toBeNull();
    });

    it('LOCKED when credentials, LS, and sentinel all agree', async () => {
        const plugin = makePlugin({
            storedData: { salt: 'abc123', encryptedSettings: 'encrypted' },
            sentinelExists: true,
        });
        window.localStorage.setItem(plugin._lsKey, JSON.stringify({ v: 1, salt: 'abc123' }));
        await plugin.loadPluginData();
        expect(plugin.state.phase).toBe('LOCKED');
    });

    it('TAMPERED when LS salt does not match data.json salt', async () => {
        const plugin = makePlugin({
            storedData: { salt: 'new-salt', encryptedSettings: 'encrypted' },
            sentinelExists: true,
        });
        window.localStorage.setItem(plugin._lsKey, JSON.stringify({ v: 1, salt: 'old-salt' }));
        await plugin.loadPluginData();
        expect(plugin.state.phase).toBe('TAMPERED');
    });

    it('TAMPERED when LS is present but sentinel file is missing', async () => {
        const plugin = makePlugin({
            storedData: { salt: 'abc123', encryptedSettings: 'encrypted' },
            sentinelExists: false,
        });
        window.localStorage.setItem(plugin._lsKey, JSON.stringify({ v: 1, salt: 'abc123' }));
        await plugin.loadPluginData();
        expect(plugin.state.phase).toBe('TAMPERED');
    });
});

// ---------------------------------------------------------------------------
// Tier 2b — unlock() with real crypto
// ---------------------------------------------------------------------------

describe('unlock()', () => {
    // Set up real encrypted credentials once — this is the most expensive part
    // (one PBKDF2 derivation at 250k iterations).
    let capturedData;
    let capturedSentinel;

    beforeAll(async () => {
        const setupPlugin = makePlugin();
        setupPlugin.saveData = vi.fn(data => {
            capturedData = data;
            return Promise.resolve();
        });
        setupPlugin.app.vault.adapter.write = vi.fn((path, content) => {
            capturedSentinel = { path, content };
            return Promise.resolve();
        });
        await setupPlugin.setPassword('correct-password');
        window.localStorage.clear();
    });

    beforeEach(() => {
        window.localStorage.clear();
    });

    function makeLockPlugin() {
        const plugin = makePlugin();
        plugin.loadData = vi.fn().mockResolvedValue(capturedData);
        plugin.app.vault.adapter.exists = vi.fn().mockResolvedValue(true);
        plugin.app.vault.adapter.read = vi.fn().mockResolvedValue(capturedSentinel.content);
        plugin.app.vault.adapter.write = vi.fn().mockResolvedValue(undefined);
        plugin.saveData = vi.fn().mockResolvedValue(undefined);
        plugin.state.phase = 'LOCKED';
        // Mirror the salt in LS as the real plugin does after each successful unlock
        window.localStorage.setItem(
            plugin._lsKey,
            JSON.stringify({ v: 1, salt: capturedData.salt })
        );
        return plugin;
    }

    it('returns true and transitions to UNLOCKED with correct password', async () => {
        const plugin = makeLockPlugin();
        const result = await plugin.unlock('correct-password', fakeInput());
        expect(result).toBe(true);
        expect(plugin.state.phase).toBe('UNLOCKED');
        expect(plugin.state.encryptionKey).not.toBeNull();
    });

    it('returns false and stays LOCKED with wrong password', async () => {
        const plugin = makeLockPlugin();
        const result = await plugin.unlock('wrong-password', fakeInput());
        expect(result).toBe(false);
        expect(plugin.state.phase).toBe('LOCKED');
        expect(plugin.state.encryptionKey).toBeNull();
    });

    it('returns false when sentinel is missing (tamper scenario)', async () => {
        const plugin = makeLockPlugin();
        plugin.app.vault.adapter.exists = vi.fn().mockResolvedValue(false);
        plugin.app.vault.adapter.read = vi.fn().mockRejectedValue(new Error('not found'));
        const result = await plugin.unlock('correct-password', fakeInput());
        expect(result).toBe(false);
    });
});

function fakeInput() {
    return { classList: { add: vi.fn(), remove: vi.fn() } };
}
