const fs = require('fs').promises;
const path = require('path');

/**
 * Ensure user directory exists
 * @param {string} userId - User ID
 * @param {string[]} subDirs - Optional subdirectories to create
 */
const ensureUserDirs = async (userId, subDirs = []) => {
  const baseDir = path.join(process.cwd(), 'backend', 'src', 'data');
  const userDir = path.join(baseDir, userId);

  try {
    // Create main user directory
    await fs.mkdir(userDir, { recursive: true });

    // Create subdirectories if specified
    for (const subDir of subDirs) {
      const fullSubDir = path.join(userDir, subDir);
      await fs.mkdir(fullSubDir, { recursive: true });
    }

    console.log(`Created user directories for ${userId}: ${subDirs.join(', ') || 'none'}`);
  } catch (error) {
    console.error('Error creating user directories:', error);
    throw error;
  }
};

/**
 * Ensure user directory exists (legacy compatibility)
 * @param {string} userId - User ID
 */
const ensureUserDir = async (userId) => {
  return ensureUserDirs(userId, []);
};

/**
 * Get user directory path
 * @param {string} userId - User ID
 * @param {string} subDir - Optional subdirectory
 * @returns {string} Full path to user directory
 */
const getUserDir = (userId, subDir = null) => {
  const baseDir = path.join(process.cwd(), 'backend', 'src', 'data');
  const userDir = path.join(baseDir, userId);
  return subDir ? path.join(userDir, subDir) : userDir;
};

module.exports = {
  ensureUserDirs,
  ensureUserDir,
  getUserDir
};