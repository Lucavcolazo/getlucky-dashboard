// `npm run dev`: carga las claves locales de .dev.vars (el mismo archivo que usa wrangler)
// y arranca Next. Las claves no van en .env* porque el build de Cloudflare las empaquetaría.
import { spawn } from 'node:child_process';
import fs from 'node:fs';

if (fs.existsSync('.dev.vars')) process.loadEnvFile('.dev.vars');
const next = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-p', process.env.PORT ?? '3000', ...process.argv.slice(2)], { stdio: 'inherit', env: process.env });
next.on('exit', (code) => process.exit(code ?? 0));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => next.kill(s));
