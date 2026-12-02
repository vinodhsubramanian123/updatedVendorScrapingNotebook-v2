#!/usr/bin/env node
'use strict';
/**
 * scripts/maintenance/ensure_workspace_realpath.js
 *
 * Resolves Windows junction paths (e.g. c:\Users\...\antigravityProjects\...) to
 * their physical target path via fs.realpathSync so npm workspace commands never
 * write junction-relative entries into package-lock.json.
 */

const fs = require('fs');
const path = require('path');

function resolveWorkspaceRealpath(startDir = process.cwd()) {
  const abs = path.resolve(startDir);
  try {
    return fs.realpathSync.native ? fs.realpathSync.native(abs) : fs.realpathSync(abs);
  } catch {
    return abs;
  }
}

function isRunningThroughJunction(startDir = process.cwd()) {
  const abs = path.resolve(startDir);
  const real = resolveWorkspaceRealpath(abs);
  return abs.toLowerCase() !== real.toLowerCase();
}

if (require.main === module) {
  const cwd = process.cwd();
  const real = resolveWorkspaceRealpath(cwd);
  const viaJunction = isRunningThroughJunction(cwd);
  console.log(JSON.stringify({ cwd, realpath: real, viaJunction }, null, 2));
}

module.exports = {
  resolveWorkspaceRealpath,
  isRunningThroughJunction
};
