import fs from 'node:fs/promises';
import path from 'node:path';
import AdmZip from 'adm-zip';

const MAX_ENTRIES = 5000;
const MAX_UNCOMPRESSED_BYTES = 250 * 1024 * 1024;

/**
 * Resolve a ZIP entry name against extractDir and reject path traversal (Zip-Slip).
 */
export function resolveSafeEntryPath(extractDir, entryName) {
  if (!entryName || entryName.includes('\0') || /^[a-zA-Z]:/.test(entryName)) {
    throw new Error(`Unsafe ZIP entry path: ${entryName}`);
  }

  const rootDir = path.resolve(extractDir);
  const normalizedName = entryName.replace(/\\/g, '/');

  if (normalizedName.startsWith('/')) {
    throw new Error(`Unsafe absolute ZIP entry path: ${entryName}`);
  }

  const targetPath = path.resolve(rootDir, normalizedName);
  const isRoot = targetPath === rootDir;
  const isInside = targetPath.startsWith(rootDir + path.sep);

  if (!isRoot && !isInside) {
    throw new Error(`Zip-Slip path traversal detected: ${entryName}`);
  }

  return targetPath;
}

/**
 * Safely extract a .zip archive into extractDir after validating all entries.
 */
export async function extractZipSafely(zipPath, extractDir) {
  const rootDir = path.resolve(extractDir);
  await fs.mkdir(rootDir, { recursive: true });

  try {
    const zip = new AdmZip(zipPath);
    const entries = zip.getEntries();

    if (entries.length > MAX_ENTRIES) {
      throw new Error(`Archive exceeds maximum entry limit (${MAX_ENTRIES})`);
    }

    let totalUncompressed = 0;
    const validatedEntries = [];

    for (const entry of entries) {
      const targetPath = resolveSafeEntryPath(rootDir, entry.entryName);
      totalUncompressed += entry.header?.size || 0;
      if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
        throw new Error('Archive exceeds maximum uncompressed size limit');
      }
      validatedEntries.push({ entry, targetPath });
    }

    for (const { entry, targetPath } of validatedEntries) {
      if (entry.isDirectory) {
        await fs.mkdir(targetPath, { recursive: true });
      } else {
        await fs.mkdir(path.dirname(targetPath), { recursive: true });
        await fs.writeFile(targetPath, entry.getData());
      }
    }

    return rootDir;
  } catch (err) {
    await fs.rm(rootDir, { recursive: true, force: true }).catch(() => {});
    throw err;
  }
}
