const express = require('express');
const { requireAuth } = require('../middleware/auth');
const d1Utils = require('../utils/d1Utils');
const logger = require('../utils/logger');

const router = express.Router();

// GET /api/user-settings - Získat nastavení uživatele
router.get('/', async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Uživatel není přihlášen'
      });
    }

    let settings = await d1Utils.getUserSettings(userId);

    // Pokud nastavení neexistují, vytvoříme výchozí
    if (!settings) {
      const defaultSettings = {
        theme: 'dark',
        language: 'cs',
        notifications: true,
        auto_save: true,
        max_history_items: 50,
        max_saved_items: 100,
        auto_download: true,
        image_quality: 'high',
        show_notifications: true,
        save_history: true,
        use_custom_apify_token: false,
        apify_token: '',
        fast_mode: true
      };

      settings = await d1Utils.upsertUserSettings(userId, defaultSettings);
    }

    res.json({
      success: true,
      settings: settings
    });
  } catch (error) {
    logger.error('Error fetching user settings:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při načítání nastavení'
    });
  }
});

// PUT /api/user-settings - Aktualizovat nastavení uživatele
router.put('/', async (req, res) => {
  try {
    const userId = req.user?.id;
    const newSettings = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Uživatel není přihlášen'
      });
    }

    // Validace povolených polí
    const allowedFields = [
      'theme', 'language', 'notifications', 'auto_save', 'max_history_items',
      'max_saved_items', 'auto_download', 'image_quality', 'show_notifications',
      'save_history', 'use_custom_apify_token', 'apify_token', 'fast_mode'
    ];

    const validatedSettings = {};
    Object.keys(newSettings).forEach(key => {
      if (allowedFields.includes(key)) {
        validatedSettings[key] = newSettings[key];
      }
    });

    // Aktualizace nastavení
    const settings = await d1Utils.upsertUserSettings(userId, validatedSettings);

    logger.info('User settings updated:', { userId, updatedFields: Object.keys(validatedSettings) });

    res.json({
      success: true,
      message: 'Nastavení bylo aktualizováno',
      settings: settings
    });
  } catch (error) {
    logger.error('Error updating user settings:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při aktualizaci nastavení'
    });
  }
});

// DELETE /api/user-settings - Obnovit výchozí nastavení
router.delete('/', async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Uživatel není přihlášen'
      });
    }

    const defaultSettings = {
      theme: 'dark',
      language: 'cs',
      notifications: true,
      auto_save: true,
      max_history_items: 50,
      max_saved_items: 100,
      auto_download: true,
      image_quality: 'high',
      show_notifications: true,
      save_history: true,
      use_custom_apify_token: false,
      apify_token: '',
      fast_mode: true
    };

    const settings = await d1Utils.upsertUserSettings(userId, defaultSettings);

    logger.info('User settings reset to defaults:', { userId });

    res.json({
      success: true,
      message: 'Nastavení bylo obnoveno na výchozí hodnoty',
      settings: settings
    });
  } catch (error) {
    logger.error('Error resetting user settings:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při obnově nastavení'
    });
  }
});

module.exports = router;
