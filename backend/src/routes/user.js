const express = require('express');
// const { requireAuth } = require('../middleware/auth'); // Commented out for now
const d1Utils = require('../utils/d1Utils');

const router = express.Router();

// Načítání user preferences z D1 databáze
const loadUserPreferences = async (userId) => {
  try {
    const settings = await d1Utils.getUserSettings(userId);
    if (settings) {
      // Převod z formátu D1 na formát očekávaný frontendem
      return {
        theme: settings.theme || 'dark',
        language: settings.language || 'cs',
        notifications: Boolean(settings.notifications),
        autoSave: Boolean(settings.auto_save),
        maxHistoryItems: settings.max_history_items || 50,
        maxSavedItems: settings.max_saved_items || 100,
        autoDownload: Boolean(settings.auto_download),
        imageQuality: settings.image_quality || 'high',
        showNotifications: Boolean(settings.show_notifications),
        saveHistory: Boolean(settings.save_history),
        useCustomApifyToken: Boolean(settings.use_custom_apify_token),
        apifyToken: settings.apify_token || '',
        fastMode: Boolean(settings.fast_mode),
        createdAt: settings.created_at,
        updatedAt: settings.updated_at
      };
    } else {
      // Výchozí preferences pro nového uživatele
      return {
        theme: 'dark',
        language: 'cs',
        notifications: true,
        autoSave: true,
        maxHistoryItems: 50,
        maxSavedItems: 100,
        autoDownload: false,
        imageQuality: 'high',
        showNotifications: true,
        saveHistory: true,
        useCustomApifyToken: false,
        apifyToken: '',
        fastMode: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
    }
  } catch (error) {
    console.error('Error loading user preferences from D1:', error);
    // Fallback na defaultní hodnoty
    return {
      theme: 'dark',
      language: 'cs',
      notifications: true,
      autoSave: true,
      maxHistoryItems: 50,
      maxSavedItems: 100,
      autoDownload: false,
      imageQuality: 'high',
      showNotifications: true,
      saveHistory: true,
      useCustomApifyToken: false,
      apifyToken: '',
      fastMode: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }
};

// Ukládání user preferences do D1 databáze
const saveUserPreferences = async (userId, preferences) => {
  try {
    // Převod z formátu frontendu na formát D1
    const d1Data = {
      theme: preferences.theme || 'dark',
      language: preferences.language || 'cs',
      notifications: preferences.notifications ? 1 : 0,
      auto_save: preferences.autoSave ? 1 : 0,
      max_history_items: preferences.maxHistoryItems || 50,
      max_saved_items: preferences.maxSavedItems || 100,
      auto_download: preferences.autoDownload ? 1 : 0,
      image_quality: preferences.imageQuality || 'high',
      show_notifications: preferences.showNotifications ? 1 : 0,
      save_history: preferences.saveHistory ? 1 : 0,
      use_custom_apify_token: preferences.useCustomApifyToken ? 1 : 0,
      apify_token: preferences.apifyToken || '',
      fast_mode: preferences.fastMode ? 1 : 0
    };

    const savedSettings = await d1Utils.upsertUserSettings(userId, d1Data);

    // Vrátíme formát očekávaný frontendem
    return {
      theme: savedSettings.theme,
      language: savedSettings.language,
      notifications: Boolean(savedSettings.notifications),
      autoSave: Boolean(savedSettings.auto_save),
      maxHistoryItems: savedSettings.max_history_items,
      maxSavedItems: savedSettings.max_saved_items,
      autoDownload: Boolean(savedSettings.auto_download),
      imageQuality: savedSettings.image_quality,
      showNotifications: Boolean(savedSettings.show_notifications),
      saveHistory: Boolean(savedSettings.save_history),
      useCustomApifyToken: Boolean(savedSettings.use_custom_apify_token),
      apifyToken: savedSettings.apify_token || '',
      fastMode: Boolean(savedSettings.fast_mode),
      createdAt: savedSettings.created_at,
      updatedAt: savedSettings.updated_at
    };
  } catch (error) {
    console.error('Error saving user preferences to D1:', error);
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

// PUT /api/user/:userId/preferences - Update user preferences (no auth required for now)
router.put('/:userId/preferences', async (req, res) => {
  try {
    const { userId } = req.params;
    const updates = req.body;

    // Načtení současných preferences
    const currentPreferences = await loadUserPreferences(userId);

    // Merge s novými nastaveními
    const updatedPreferences = {
      ...currentPreferences,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    // Uložení do D1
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

module.exports = router;