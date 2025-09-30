const express = require('express');
const fs = require('fs').promises;
const path = require('path');
// const { requireAuth } = require('../middleware/auth'); // Commented out for now
const { ensureUserDir, getUserDir } = require('../utils/fileSystem');

const router = express.Router();

// Cesta pro user preferences
const getUserPreferencesPath = (userId) => {
  return path.join(getUserDir(userId), 'user.json');
};

// Načítání user preferences ze souboru
const loadUserPreferences = async (userId) => {
  try {
    const userPath = getUserPreferencesPath(userId);
    const data = await fs.readFile(userPath, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    if (error.code === 'ENOENT') {
      // Soubor neexistuje, vrácení defaultních preferences
      return {
        theme: 'dark',
        language: 'cs',
        notifications: true,
        autoSave: true,
        maxHistoryItems: 50,
        maxSavedItems: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
    }
    console.error('Error loading user preferences:', error);
    throw error;
  }
};

// Ukládání user preferences do souboru
const saveUserPreferences = async (userId, preferences) => {
  try {
    await ensureUserDir(userId);
    const userPath = getUserPreferencesPath(userId);
    const updatedPreferences = {
      ...preferences,
      updatedAt: new Date().toISOString()
    };
    await fs.writeFile(userPath, JSON.stringify(updatedPreferences, null, 2), 'utf8');
    return updatedPreferences;
  } catch (error) {
    console.error('Error saving user preferences:', error);
    throw error;
  }
};

// GET /api/user/preferences - Načíst user preferences (temporarily without auth)
router.get('/preferences', async (req, res) => {
  try {
    // For now, use default userId - in production this should come from auth
    const userId = '36fd8f15-a230-4a2f-a680-60fdb3e7d3b8';
    const preferences = await loadUserPreferences(userId);
    
    res.json({
      success: true,
      preferences: preferences
    });
  } catch (error) {
    console.error('Error fetching user preferences:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při načítání uživatelských nastavení'
    });
  }
});

// PUT /api/user/preferences - Aktualizovat user preferences (temporarily without auth)
router.put('/preferences', async (req, res) => {
  try {
    // For now, use default userId - in production this should come from auth
    const userId = '36fd8f15-a230-4a2f-a680-60fdb3e7d3b8';
    const updates = req.body;

    // Načtení současných preferences
    const currentPreferences = await loadUserPreferences(userId);

    // Merge s novými nastaveními
    const updatedPreferences = {
      ...currentPreferences,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    // Uložení
    const savedPreferences = await saveUserPreferences(userId, updatedPreferences);

    res.json({
      success: true,
      message: 'Uživatelská nastavení aktualizována',
      preferences: savedPreferences
    });
  } catch (error) {
    console.error('Error updating user preferences:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při aktualizaci uživatelských nastavení'
    });
  }
});

// POST /api/user/preferences/reset - Reset user preferences na default (temporarily without auth)
router.post('/preferences/reset', async (req, res) => {
  try {
    // For now, use default userId - in production this should come from auth
    const userId = '36fd8f15-a230-4a2f-a680-60fdb3e7d3b8';
    
    const defaultPreferences = {
      theme: 'dark',
      language: 'cs',
      notifications: true,
      autoSave: true,
      maxHistoryItems: 50,
      maxSavedItems: 100,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const savedPreferences = await saveUserPreferences(userId, defaultPreferences);

    res.json({
      success: true,
      message: 'Uživatelská nastavení resetována na výchozí',
      preferences: savedPreferences
    });
  } catch (error) {
    console.error('Error resetting user preferences:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při resetování uživatelských nastavení'
    });
  }
});



// ============================================
// USER PREFERENCES ENDPOINTS (Updated)
// ============================================

// GET /api/user/:userId/preferences - Load user preferences (no auth required for now)
router.get('/:userId/preferences', async (req, res) => {
  try {
    const { userId } = req.params;
    const preferences = await loadUserPreferences(userId);
    
    res.json({
      success: true,
      preferences: preferences
    });
  } catch (error) {
    console.error('Error fetching user preferences:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při načítání uživatelských nastavení'
    });
  }
});

module.exports = router;