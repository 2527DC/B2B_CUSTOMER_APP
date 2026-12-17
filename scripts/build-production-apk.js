const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// Release builds must never silently inherit a developer's local backend
// selection from .env. We therefore:
let fileEnv = {};
try {
  const envPath = path.resolve(__dirname, '../.env');
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (match) fileEnv[match[1]] = match[2].trim().replace(/^["']|["']$/g, '');
  }
} catch {
  // No .env — production values below still come from the shell environment.
}

// 1. Force the production flag + production host from env (never local),
// 2. forward every other EXPO_PUBLIC_* value from .env/shell, because
//    EXPO_NO_DOTENV=1 below stops Expo from loading .env itself.
const productionHost = (fileEnv.EXPO_PUBLIC_PRODUCTION_HOST_URL || process.env.EXPO_PUBLIC_PRODUCTION_HOST_URL || '').replace(/\/+$/, '');
if (!productionHost) {
  console.error('EXPO_PUBLIC_PRODUCTION_HOST_URL is not set (in .env or the shell). Cannot build a production APK without it.');
  process.exit(1);
}

const publicEnv = {};
for (const [key, value] of Object.entries({ ...fileEnv, ...process.env })) {
  if (key.startsWith('EXPO_PUBLIC_') && value) publicEnv[key] = value;
}

const androidDir = path.resolve(__dirname, '../android');
const gradle = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';

console.log(`Building production APK with API host: ${productionHost}`);
const result = spawnSync(
  gradle,
  [':app:assembleRelease', '--rerun-tasks', ...process.argv.slice(2)],
  {
    cwd: androidDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: {
      ...process.env,
      ...publicEnv,
      NODE_ENV: 'production',
      EXPO_NO_DOTENV: '1',
      EXPO_PUBLIC_API_ENV: 'production',
      EXPO_PUBLIC_PRODUCTION_HOST_URL: productionHost,
      // Backwards-compatible override read by config/urls.ts:
      EXPO_PUBLIC_HOST_URL: productionHost,
    },
  },
);

if (result.error) {
  console.error(`Could not start Android build: ${result.error.message}`);
}
if (result.error || result.status !== 0) {
  process.exit(result.status || 1);
}

console.log(`\nProduction APK: ${path.join(androidDir, 'app/build/outputs/apk/release/app-release.apk')}`);
