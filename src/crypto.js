export const IV_LENGTH = 12;
export const SALT_LENGTH = 16;
export const MAGIC_HEADER = 'VAULTGUARD_ENCRYPTED_V1::';
export const PBKDF2_ITERATIONS = 250000;

export function bufferToBase64(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

export function base64ToBuffer(b64) {
    const binary = atob(b64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}

export async function deriveKey(password, salt, iterations = PBKDF2_ITERATIONS) {
    const encoder = new TextEncoder();
    const rawPassword = encoder.encode(password);
    const baseKey = await crypto.subtle.importKey(
        'raw',
        rawPassword,
        { name: 'PBKDF2' },
        false,
        ['deriveKey']
    );
    const derivedKey = await crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
        baseKey,
        { name: 'AES-GCM', length: 256 },
        true,
        ['encrypt', 'decrypt']
    );
    try { rawPassword.fill(0); } catch (e) {}
    return derivedKey;
}

export async function encryptData(key, data) {
    const encoder = new TextEncoder();
    const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const plaintext = encoder.encode(JSON.stringify(data));
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
    const outputBuffer = new Uint8Array(iv.length + ciphertext.byteLength);
    outputBuffer.set(iv, 0);
    outputBuffer.set(new Uint8Array(ciphertext), iv.length);
    try { plaintext.fill(0); } catch (e) {}
    return bufferToBase64(outputBuffer);
}

export async function decryptData(key, b64) {
    const buffer = base64ToBuffer(b64);
    const dataArray = new Uint8Array(buffer);
    const iv = dataArray.slice(0, IV_LENGTH);
    const ciphertext = dataArray.slice(IV_LENGTH);
    try {
        const decryptedBuffer = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv },
            key,
            ciphertext
        );
        return JSON.parse(new TextDecoder().decode(decryptedBuffer));
    } catch (err) {
        throw new Error('Decryption failed. Invalid password or corrupted data.');
    }
}
