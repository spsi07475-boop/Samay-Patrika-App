const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const flavor = process.argv[2];
if (flavor !== 'user' && flavor !== 'admin') {
  console.error('Please specify flavor: user or admin');
  process.exit(1);
}

console.log(`Building and syncing flavor: ${flavor}...`);

// 1. Run the vite build for the specific mode/flavor
execSync(`npm run build:${flavor}`, { stdio: 'inherit' });

// 2. Capacitor reads from webDir "dist", while Vite writes flavor-specific
// outputs. Copy the selected flavor into dist before syncing native assets.
const srcDist = path.resolve(__dirname, `../dist-${flavor}`);
const capDist = path.resolve(__dirname, '../dist');
const syncLock = path.resolve(__dirname, '../.capacitor-sync.lock');
if (!fs.existsSync(srcDist)) {
  console.error(`Missing Vite output for ${flavor}: ${srcDist}`);
  process.exit(1);
}

// 3. Define paths
const srcPublic = path.resolve(__dirname, '../android/app/src/main/assets/public');
const destPublic = path.resolve(__dirname, `../android/app/src/${flavor}/assets/public`);

// Helper to remove directory recursively
function rmDir(dirPath) {
  if (fs.existsSync(dirPath)) {
    fs.rmSync(dirPath, { recursive: true, force: true });
  }
}

// Helper to copy directory recursively
function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (let entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function acquireSyncLock() {
  const startedAt = Date.now();
  while (true) {
    try {
      fs.mkdirSync(syncLock);
      fs.writeFileSync(path.join(syncLock, 'owner'), `${process.pid}:${flavor}`);
      return;
    } catch {
      if (Date.now() - startedAt > 120000) {
        throw new Error(`Timed out waiting for Capacitor sync lock: ${syncLock}`);
      }
      sleep(250);
    }
  }
}

function releaseSyncLock() {
  rmDir(syncLock);
}

acquireSyncLock();
try {
  rmDir(capDist);
  copyDir(srcDist, capDist);

  // 4. Run capacitor sync to copy assets and update plugins
  execSync('npx cap sync android', { stdio: 'inherit' });

  // 5. Move assets
  console.log(`Moving assets to ${destPublic}...`);
  rmDir(destPublic);
  if (fs.existsSync(srcPublic)) {
    copyDir(srcPublic, destPublic);
    console.log('Cleaning up main assets...');
    rmDir(srcPublic);
  }

  console.log(`Successfully synced flavor ${flavor}!`);
} finally {
  releaseSyncLock();
}
