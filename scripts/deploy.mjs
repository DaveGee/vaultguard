import { copyFileSync, mkdirSync, existsSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const vaultRoot = resolve(root, 'test-vault');
const dest = resolve(vaultRoot, '.obsidian/plugins/vaultguard');

function scaffoldVault(vaultPath) {
    if (existsSync(vaultPath)) return;

    const scaffold = [
        ['.obsidian/app.json',              '{}'],
        ['.obsidian/community-plugins.json', '["vaultguard"]'],
        ['README.md',                        '# Test Vault\n\nManual test vault for VaultGuard development.\n'],
    ];

    for (const [rel, content] of scaffold) {
        const full = resolve(vaultPath, rel);
        mkdirSync(dirname(full), { recursive: true });
        writeFileSync(full, content);
        console.log(`  scaffolded  ${rel}`);
    }
}

scaffoldVault(vaultRoot);

const files = ['main.js', 'manifest.json', 'styles.css', 'bg.mp4'];

const missing = files.filter(f => !existsSync(resolve(root, f)));
if (missing.length) {
    console.error(`Missing files (run npm run build first): ${missing.join(', ')}`);
    process.exit(1);
}

mkdirSync(dest, { recursive: true });

for (const file of files) {
    copyFileSync(resolve(root, file), resolve(dest, file));
    console.log(`  copied  ${file}`);
}

console.log(`\nDeployed to ${dest}`);
