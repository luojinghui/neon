#!/usr/bin/env node
'use strict';

// No dependencies: this also runs on the deployment host before the app starts.
const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { validateStoragePaths } = require('./deployment-storage-env.cjs');

const releasePattern = /^[0-9a-f]{40}-[0-9]+-[0-9]+$/;
const sharedBackupPattern = /^shared-[0-9a-f]{40}-[0-9]+-[0-9]+-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)-/;
const defaultKeepSharedBackups = 3;
const inside = (parent, child) => child === parent || child.startsWith(`${parent}${path.sep}`);

async function sha256(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

async function optionalStat(file) {
  try { return await fs.lstat(file); } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function parseKeepCount(value, fallback = defaultKeepSharedBackups) {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isInteger(parsed) || parsed < 1 || String(parsed) !== String(value).trim()) {
    throw new Error(`Invalid backup retention count: ${value}`);
  }
  return parsed;
}

async function listCompletedSharedBackups(backupRoot) {
  let entries;
  try {
    entries = await fs.readdir(backupRoot, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const completed = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const match = sharedBackupPattern.exec(entry.name);
    if (!match) continue;
    const dir = path.join(backupRoot, entry.name);
    try {
      const manifest = JSON.parse(await fs.readFile(path.join(dir, 'manifest.json'), 'utf8'));
      if (manifest && manifest.kind === 'shared' && Array.isArray(manifest.files)) {
        completed.push({ name: entry.name, dir, manifest, timestamp: manifest.createdAt || match[1] });
      }
    } catch {
      // Ignore directories without a readable manifest.
    }
  }
  completed.sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.name.localeCompare(a.name));
  return completed;
}

function buildDedupeIndex(previousBackup) {
  if (!previousBackup) return null;
  const index = new Map();
  for (const file of previousBackup.manifest.files) {
    if (!file || typeof file.path !== 'string' || typeof file.sha256 !== 'string' || typeof file.bytes !== 'number') {
      continue;
    }
    const candidatePath = path.resolve(previousBackup.dir, file.path);
    if (!inside(previousBackup.dir, candidatePath)) continue;
    const key = `${file.bytes}:${file.sha256}`;
    if (!index.has(key)) index.set(key, candidatePath);
  }
  return index.size > 0 ? index : null;
}

async function tryHardlinkVerified(source, destination, before, sourceHash, dedupeIndex) {
  if (!dedupeIndex) return null;
  const candidatePath = dedupeIndex.get(`${before.size}:${sourceHash}`);
  if (!candidatePath) return null;
  const candidateStat = await optionalStat(candidatePath);
  if (!candidateStat || !candidateStat.isFile() || candidateStat.size !== before.size) return null;
  // Never hardlink to the live source file; only deduplicate against an independent prior backup.
  if (candidateStat.dev === before.dev && candidateStat.ino === before.ino) return null;
  try {
    await fs.link(candidatePath, destination);
  } catch {
    return null;
  }
  const [destinationHash, after] = await Promise.all([sha256(destination), fs.stat(source)]);
  if (destinationHash !== sourceHash) {
    await fs.unlink(destination).catch(() => {});
    return null;
  }
  if (before.size !== after.size || before.mtimeMs !== after.mtimeMs) {
    throw new Error(`Data changed or failed verification: ${source}`);
  }
  return { destinationHash, after };
}

async function copyVerified(source, destination, manifest, relative, excludedRoot, ancestors = [], dedupeIndex = null) {
  // lstat first: a dangling symlink must fail, rather than look like missing data.
  if (!await optionalStat(source)) {
    if (ancestors.length) throw new Error(`Data disappeared during backup: ${source}`);
    manifest.missing.push(relative);
    return;
  }
  const realSource = await fs.realpath(source);
  if (excludedRoot && inside(excludedRoot, realSource)) {
    manifest.sharedLinks.push({ path: relative, target: realSource });
    return;
  }
  if (ancestors.includes(realSource)) throw new Error(`Symlink cycle in ${source}`);
  const before = await fs.stat(source);
  if (before.isDirectory()) {
    await fs.mkdir(destination, { recursive: true, mode: 0o700 });
    const names = (await fs.readdir(source)).sort();
    for (const name of names) {
      await copyVerified(path.join(source, name), path.join(destination, name), manifest,
        path.join(relative, name), excludedRoot, [...ancestors, realSource], dedupeIndex);
    }
    if (JSON.stringify(names) !== JSON.stringify((await fs.readdir(source)).sort())) {
      throw new Error(`Directory changed during backup: ${source}`);
    }
    const handle = await fs.open(destination, 'r');
    try { await handle.sync(); } finally { await handle.close(); }
  } else if (before.isFile()) {
    await fs.mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
    const sourceHash = await sha256(source);
    const linked = await tryHardlinkVerified(source, destination, before, sourceHash, dedupeIndex);
    let destinationHash;
    let after;
    if (linked) {
      ({ destinationHash, after } = linked);
    } else {
      await fs.copyFile(source, destination, require('node:fs').constants.COPYFILE_EXCL);
      await fs.chmod(destination, 0o600);
      [destinationHash, after] = await Promise.all([sha256(destination), fs.stat(source)]);
      if (sourceHash !== destinationHash || before.size !== after.size || before.mtimeMs !== after.mtimeMs) {
        throw new Error(`Data changed or failed verification: ${source}`);
      }
      const handle = await fs.open(destination, 'r');
      try { await handle.sync(); } finally { await handle.close(); }
    }
    manifest.files.push({ path: relative, bytes: after.size, sha256: destinationHash });
  } else {
    throw new Error(`Unsupported data file type: ${source}`);
  }
}

async function createBackup(appRoot, kind, releaseId, resources, excludedRoot) {
  if (!releasePattern.test(releaseId)) throw new Error('Invalid release ID');
  appRoot = await fs.realpath(appRoot);
  const backupRoot = path.join(appRoot, 'backups');
  await fs.mkdir(backupRoot, { recursive: true, mode: 0o700 });
  if (await fs.realpath(backupRoot) !== backupRoot) {
    throw new Error('The backups directory must not be a symlink');
  }
  const previousBackups = kind === 'shared' ? await listCompletedSharedBackups(backupRoot) : [];
  const dedupeIndex = buildDedupeIndex(previousBackups[0]);
  const name = `${kind}-${releaseId}-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID()}`;
  const pending = path.join(backupRoot, `.partial-${name}`);
  const complete = path.join(backupRoot, name);
  await fs.mkdir(pending, { mode: 0o700 });
  const manifest = {
    version: 1, kind, releaseId, createdAt: new Date().toISOString(),
    resources, files: [], missing: [], sharedLinks: [],
  };
  try {
    for (const resource of resources) {
      const realSource = await fs.realpath(resource.source).catch((error) => {
        if (error.code === 'ENOENT') return path.resolve(resource.source);
        throw error;
      });
      if (inside(backupRoot, realSource) || inside(realSource, backupRoot)) {
        throw new Error('Cannot back up the backup directory into itself');
      }
      await copyVerified(resource.source, path.join(pending, resource.path), manifest, resource.path, excludedRoot, [], dedupeIndex);
    }
    const manifestHandle = await fs.open(path.join(pending, 'manifest.json'), 'wx', 0o600);
    try {
      await manifestHandle.writeFile(`${JSON.stringify(manifest, null, 2)}\n`);
      await manifestHandle.sync();
    } finally { await manifestHandle.close(); }
    const pendingHandle = await fs.open(pending, 'r');
    try { await pendingHandle.sync(); } finally { await pendingHandle.close(); }
    await fs.rename(pending, complete);
    const rootHandle = await fs.open(backupRoot, 'r');
    try { await rootHandle.sync(); } finally { await rootHandle.close(); }
    return complete;
  } catch (error) {
    // Clean up incomplete .partial-* copies so failed backups do not exhaust disk space.
    await fs.rm(pending, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}

async function pruneSharedBackups(appRoot, keepCount = defaultKeepSharedBackups) {
  const keep = parseKeepCount(keepCount);
  appRoot = await fs.realpath(appRoot);
  const backupRoot = path.join(appRoot, 'backups');
  const rootStat = await optionalStat(backupRoot);
  if (!rootStat) return { removedPartials: [], removedShared: [], keptShared: [] };
  if (await fs.realpath(backupRoot) !== backupRoot) {
    throw new Error('The backups directory must not be a symlink');
  }
  const removedPartials = [];
  const entries = await fs.readdir(backupRoot, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.name.startsWith('.partial-')) continue;
    const target = path.join(backupRoot, entry.name);
    await fs.rm(target, { recursive: true, force: true });
    removedPartials.push(entry.name);
  }
  const completed = await listCompletedSharedBackups(backupRoot);
  const keptShared = completed.slice(0, keep).map((item) => item.name);
  const stale = completed.slice(keep);
  const removedShared = [];
  for (const item of stale) {
    await fs.rm(item.dir, { recursive: true, force: true });
    removedShared.push(item.name);
  }
  return { removedPartials, removedShared, keptShared };
}

async function snapshotShared(appRoot, releaseId, env = process.env) {
  validateStoragePaths(env);
  const keepCount = parseKeepCount(env.BACKUP_KEEP_SHARED);
  const complete = await createBackup(appRoot, 'shared', releaseId, sharedResources(appRoot, env));
  await pruneSharedBackups(appRoot, keepCount);
  return complete;
}

function sharedResources(appRoot, env = process.env) {
  const shared = path.join(appRoot, 'shared');
  return [
    ['SOUL_CHAT_DATA_FILE', 'soul-data/soul-chat.json'],
    ['GAME_SCORES_DATA_FILE', 'user-data/game-scores.json'],
    ['USER_PROFILE_DATA_FILE', 'user-data/user-profiles.json'],
    ['WEB_PUSH_DATA_FILE', 'user-data/web-push.json'],
    ['DOODLE_REVIEW_DATA_FILE', 'doodle-data/doodle-reviews.json'],
    ['DOODLE_SHARE_DATA_FILE', 'doodle-data/doodle-shares.json'],
    ['MOMENT_DATA_FILE', 'moment-data/moments.json'],
    ['DOODLE_REVIEW_UPLOAD_DIRECTORY', 'doodle-review-images'],
    ['DOODLE_UPLOAD_DIRECTORY', 'soul-uploads/doodle'],
    ['MOMENT_UPLOAD_DIRECTORY', 'soul-uploads/moments'],
    [null, 'soul-uploads/soul'], [null, 'soul-uploads/profile'],
    [null, 'upload'], [null, 'static'],
  ].map(([variable, relative]) => ({
    path: relative, source: (variable && env[variable]) || (variable === 'WEB_PUSH_DATA_FILE' && env.USER_PROFILE_DATA_FILE ? path.join(path.dirname(env.USER_PROFILE_DATA_FILE), 'web-push.json') : path.join(shared, relative)),
  }));
}

async function preserveRelease(appRoot, releaseDir) {
  const releaseId = path.basename(releaseDir);
  if (!releasePattern.test(releaseId) || path.resolve(releaseDir) !== path.join(path.resolve(appRoot), 'releases', releaseId)) {
    throw new Error('Refusing a release outside the releases directory');
  }
  if ((await fs.lstat(releaseDir)).isSymbolicLink()) throw new Error('Release must not be a symlink');
  appRoot = await fs.realpath(appRoot);
  releaseDir = await fs.realpath(releaseDir);
  if (releaseDir !== path.join(appRoot, 'releases', releaseId)) throw new Error('Release path must not traverse a symlink');
  const shared = await fs.realpath(path.join(appRoot, 'shared'));
  const resources = ['.data', 'public/uploads', 'upload', 'static'].map((relative) => ({
    path: relative, source: path.join(releaseDir, relative),
  }));
  return createBackup(appRoot, 'release', releaseId, resources, shared);
}

module.exports = { snapshotShared, preserveRelease, pruneSharedBackups, sharedResources };

if (require.main === module) {
  const [mode, appRoot, target] = process.argv.slice(2);
  if (mode === 'prune' && appRoot) {
    pruneSharedBackups(appRoot, target).then((result) => {
      console.log(`Pruned backups: removed ${result.removedPartials.length} partial, ${result.removedShared.length} stale shared, kept ${result.keptShared.length} shared`);
    }).catch((error) => {
      console.error(`Backup prune failed: ${error.message}`);
      process.exitCode = 1;
    });
  } else {
    const operation = mode === 'shared' ? snapshotShared : mode === 'release' ? preserveRelease : null;
    if (!operation || !appRoot || !target) {
      console.error('Usage: node scripts/deployment-data-backup.cjs <shared|release|prune> <app-root> [release-id|release-dir|keep-count]');
      process.exitCode = 1;
    } else {
      operation(appRoot, target).then((result) => console.log(`Verified data backup: ${result}`)).catch((error) => {
        console.error(`Data backup failed; do not remove releases: ${error.message}`);
        process.exitCode = 1;
      });
    }
  }
}
