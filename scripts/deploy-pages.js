/**
 * Builds dist-pages/ and publishes to:
 * 1) `gh-pages` branch of `colorforme/jerrywonder-blog` (https://colorforme.github.io/jerrywonder-blog/)
 * 2) `main` branch of `colorforme/colorforme.github.io` (https://colorforme.github.io/) if present
 */
const { execSync } = require('node:child_process');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const distDir = path.join(ROOT, 'dist-pages');
const remoteUrl = execSync('git config --get remote.origin.url', { cwd: ROOT, encoding: 'utf8' }).trim();

function publishBundle(baseEnv, targetRepoUrl, targetBranch) {
  execSync('node --no-warnings scripts/build-pages.js', {
    cwd: ROOT,
    env: { ...process.env, PAGES_BASE: baseEnv },
    stdio: 'inherit'
  });
  execSync(`git init -b ${targetBranch}`, { cwd: distDir, stdio: 'inherit' });
  execSync('git add -A', { cwd: distDir, stdio: 'inherit' });
  execSync('git commit -m "chore(pages): publish static online preview"', { cwd: distDir, stdio: 'inherit' });
  execSync(`git push -f "${targetRepoUrl}" ${targetBranch}:${targetBranch}`, { cwd: distDir, stdio: 'inherit' });
}

// 1. Deploy subpath preview on jerrywonder-blog
publishBundle('/jerrywonder-blog', remoteUrl, 'gh-pages');

// 2. Deploy root personal domain https://colorforme.github.io/
const rootPagesUrl = remoteUrl.replace(/\/jerrywonder-blog(\.git)?$/, '/colorforme.github.io.git');
if (rootPagesUrl !== remoteUrl) {
  try {
    publishBundle('', rootPagesUrl, 'main');
    console.log('[deploy:pages] Root site https://colorforme.github.io/ updated!');
  } catch (e) {
    console.log('[deploy:pages] Skipped root colorforme.github.io push:', e.message);
  }
}

console.log('[deploy:pages] Online preview deployment complete!');
