/**
 * Builds dist-pages/ and publishes incrementally to:
 * 1) `gh-pages` branch of `colorforme/jerrywonder-blog` (https://colorforme.github.io/jerrywonder-blog/)
 * 2) `main` branch of `colorforme/colorforme.github.io` (https://colorforme.github.io/)
 *
 * Uses `gh api` (GitHub Git Data REST API over api.github.com) when `gh` CLI is authenticated
 * so deployments succeed in seconds even when github.com:443 git smart-HTTP resets;
 * falls back to standard `git push` on machines without `gh`.
 */
const { execSync, execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const distDir = path.join(ROOT, 'dist-pages');
const remoteUrl = execSync('git config --get remote.origin.url', { cwd: ROOT, encoding: 'utf8' }).trim();

function gitBlobSha1(buf) {
  return crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
}

function walkFiles(dir, prefix = '') {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === '.git') continue;
    const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(full, rel));
    else out.push({ rel, full });
  }
  return out;
}

function ghApiJson(endpoint, method = 'GET', payload = null) {
  const args = ['api', endpoint, '-X', method];
  let input = undefined;
  if (payload !== null) {
    args.push('--input', '-');
    input = Buffer.from(JSON.stringify(payload), 'utf8');
  }
  const stdout = execFileSync('gh', args, {
    cwd: ROOT,
    input,
    maxBuffer: 32 * 1024 * 1024
  });
  return JSON.parse(stdout.toString('utf8'));
}

function parseOwnerRepo(repoUrl) {
  const m = repoUrl.trim().replace(/\.git$/i, '').match(/github\.com[:/]([^/]+\/[^/]+)$/i);
  return m ? m[1] : null;
}

function publishViaGhApi(ownerRepo, targetBranch) {
  const refObj = ghApiJson(`repos/${ownerRepo}/git/ref/heads/${targetBranch}`);
  const headSha = refObj.object.sha;
  const commitObj = ghApiJson(`repos/${ownerRepo}/git/commits/${headSha}`);
  const baseTreeSha = commitObj.tree.sha;
  const treeObj = ghApiJson(`repos/${ownerRepo}/git/trees/${baseTreeSha}?recursive=1`);

  const remoteShas = new Map();
  for (const item of treeObj.tree || []) {
    if (item.type === 'blob') remoteShas.set(item.path, item.sha);
  }

  const localFiles = walkFiles(distDir);
  const changedTreeEntries = [];

  for (const f of localFiles) {
    const buf = fs.readFileSync(f.full);
    const localSha = gitBlobSha1(buf);
    if (remoteShas.get(f.rel) === localSha) continue;

    const blobRes = ghApiJson(`repos/${ownerRepo}/git/blobs`, 'POST', {
      content: buf.toString('base64'),
      encoding: 'base64'
    });
    changedTreeEntries.push({
      path: f.rel,
      mode: '100644',
      type: 'blob',
      sha: blobRes.sha
    });
  }

  if (changedTreeEntries.length === 0) {
    console.log(`[deploy:pages] ${ownerRepo}#${targetBranch} is already up to date.`);
    return;
  }

  const newTree = ghApiJson(`repos/${ownerRepo}/git/trees`, 'POST', {
    base_tree: baseTreeSha,
    tree: changedTreeEntries
  });

  const newCommit = ghApiJson(`repos/${ownerRepo}/git/commits`, 'POST', {
    message: 'chore(pages): publish static online preview',
    tree: newTree.sha,
    parents: [headSha]
  });

  ghApiJson(`repos/${ownerRepo}/git/refs/heads/${targetBranch}`, 'PATCH', {
    sha: newCommit.sha,
    force: true
  });

  console.log(`[deploy:pages] Published ${changedTreeEntries.length} changed file(s) to ${ownerRepo}#${targetBranch} -> ${newCommit.sha.slice(0, 7)}`);
}

function publishBundle(baseEnv, targetRepoUrl, targetBranch) {
  execSync('node --no-warnings scripts/build-pages.js', {
    cwd: ROOT,
    env: { ...process.env, PAGES_BASE: baseEnv },
    stdio: 'inherit'
  });

  const ownerRepo = parseOwnerRepo(targetRepoUrl);
  if (ownerRepo) {
    try {
      publishViaGhApi(ownerRepo, targetBranch);
      return;
    } catch (apiErr) {
      console.log(`[deploy:pages] gh api path unavailable (${apiErr.message}), falling back to git push...`);
    }
  }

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
