import sharp from 'sharp';
import { mkdir, readFile } from 'node:fs/promises';

await mkdir('assets/generated', { recursive: true });
const icon = await readFile('assets/icon.svg');
const splash = await readFile('assets/splash.svg');
await sharp(icon).png().toFile('assets/icon-only.png');
await sharp(icon).png().toFile('assets/icon-foreground.png');
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#0f1012' } }).png().toFile('assets/icon-background.png');
await sharp(splash).png().toFile('assets/splash.png');
await sharp(splash).png().toFile('assets/splash-dark.png');

