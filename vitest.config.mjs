import { defineConfig } from 'vitest/config';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    test: {
        environment: 'node',
        setupFiles: ['./tests/setup.js'],
    },
    resolve: {
        alias: {
            obsidian: resolve(__dirname, '__mocks__/obsidian.js'),
        },
    },
});
