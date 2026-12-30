/**
 * Builds dist-pages/ and pushes it directly to the `gh-pages` branch
 * so https://colorforme.github.io/jerrywonder-blog/ updates without needing `workflow` OAuth scope.
 */
const { execSync } = require('node:child_process');
const path = require('node:path');

require('./build-pages');

const distDir = path.join(__dirname, '..', 'dist-pages');
const remoteUrl = execSync('git config --get remote.origin.url', { encoding: 'utf8' }).trim();

execSync('git init -b gh-pages', { cwd: distDir, stdio: 'inherit' });
execSync('git add -A', { cwd: distDir, stdio: 'inherit' });
execSync('git commit -m "chore(pages): publish static online preview"', { cwd: distDir, stdio: 'inherit' });
execSync(`git push -f "${remoteUrl}" gh-pages:gh-pages`, { cwd: distDir, stdio: 'inherit' });

console.log('[deploy:pages] Live preview pushed to gh-pages branch!');
