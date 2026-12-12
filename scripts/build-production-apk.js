const path = require('node:path');
const { spawnSync } = require('node:child_process');

// Keep this explicit: local .env files must never select the release backend.
const productionHost = 'https://dhatri-opal.vercel.app';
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
      NODE_ENV: 'production',
      EXPO_NO_DOTENV: '1',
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
