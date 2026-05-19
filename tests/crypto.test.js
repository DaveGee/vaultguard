import { describe, it, expect, beforeAll } from 'vitest';
import {
    bufferToBase64,
    base64ToBuffer,
    deriveKey,
    encryptData,
    decryptData,
} from '../src/crypto.js';

// Fixed salt reused across tests to avoid redundant PBKDF2 work.
const FIXED_SALT = new Uint8Array(16).fill(7);

describe('bufferToBase64 / base64ToBuffer', () => {
    it('round-trips arbitrary bytes', () => {
        const original = new Uint8Array([0, 1, 127, 128, 255]);
        expect(new Uint8Array(base64ToBuffer(bufferToBase64(original)))).toEqual(original);
    });

    it('round-trips an empty buffer', () => {
        const empty = new Uint8Array(0);
        expect(new Uint8Array(base64ToBuffer(bufferToBase64(empty)))).toEqual(empty);
    });
});

describe('deriveKey', () => {
    it('produces an extractable AES-GCM-256 CryptoKey', async () => {
        const key = await deriveKey('password', FIXED_SALT);
        expect(key.type).toBe('secret');
        expect(key.algorithm.name).toBe('AES-GCM');
        expect(key.algorithm.length).toBe(256);
        expect(key.extractable).toBe(true);
    });

    it('same password + salt yield equivalent keys (can decrypt each other)', async () => {
        const [key1, key2] = await Promise.all([
            deriveKey('hello', FIXED_SALT),
            deriveKey('hello', FIXED_SALT),
        ]);
        const ciphertext = await encryptData(key1, { value: 42 });
        await expect(decryptData(key2, ciphertext)).resolves.toEqual({ value: 42 });
    });

    it('different passwords yield incompatible keys', async () => {
        const [key1, key2] = await Promise.all([
            deriveKey('password-a', FIXED_SALT),
            deriveKey('password-b', FIXED_SALT),
        ]);
        const ciphertext = await encryptData(key1, { secret: true });
        await expect(decryptData(key2, ciphertext)).rejects.toThrow('Decryption failed');
    });

    it('different salts yield incompatible keys', async () => {
        const [key1, key2] = await Promise.all([
            deriveKey('same', new Uint8Array(16).fill(1)),
            deriveKey('same', new Uint8Array(16).fill(2)),
        ]);
        const ciphertext = await encryptData(key1, { x: 1 });
        await expect(decryptData(key2, ciphertext)).rejects.toThrow('Decryption failed');
    });
});

describe('encryptData / decryptData', () => {
    let key;

    beforeAll(async () => {
        key = await deriveKey('test-key', FIXED_SALT);
    });

    it('round-trips a nested object', async () => {
        const original = { str: 'hello', num: 42, arr: [1, 2], nested: { flag: true } };
        await expect(decryptData(key, await encryptData(key, original))).resolves.toEqual(original);
    });

    it('produces a different ciphertext on each call (random IV)', async () => {
        const [c1, c2] = await Promise.all([
            encryptData(key, { x: 1 }),
            encryptData(key, { x: 1 }),
        ]);
        expect(c1).not.toBe(c2);
    });

    it('throws on wrong key', async () => {
        const wrongKey = await deriveKey('wrong', new Uint8Array(16).fill(99));
        const ciphertext = await encryptData(key, { secret: true });
        await expect(decryptData(wrongKey, ciphertext)).rejects.toThrow('Decryption failed');
    });

    it('throws on truncated / corrupted ciphertext', async () => {
        const ciphertext = await encryptData(key, { data: 'ok' });
        // Truncate to fewer bytes than the IV alone
        const corrupted = ciphertext.slice(0, 4);
        await expect(decryptData(key, corrupted)).rejects.toThrow();
    });
});
