const express = require('express');
const { requireAuth } = require('../middleware/auth');
const d1Utils = require('../utils/d1Utils');
const logger = require('../utils/logger');

const router = express.Router();

// GET /api/saved - Načíst saved posts uživatele
router.get('/', requireAuth(), async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Uživatel není přihlášen'
      });
    }

    const savedPosts = await d1Utils.getUserSavedPosts(userId, 100); // Max 100 položek

    res.json({
      success: true,
      savedPosts: savedPosts,
      count: savedPosts.length
    });
  } catch (error) {
    logger.error('Error fetching saved posts:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při načítání uložených příspěvků'
    });
  }
});

// POST /api/saved - Přidat saved post
router.post('/', requireAuth(), async (req, res) => {
  try {
    const userId = req.user?.id;
    const { id, imageUrl, caption, likes } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Uživatel není přihlášen'
      });
    }

    if (!id || !imageUrl) {
      return res.status(400).json({
        success: false,
        message: 'Chybí povinná data (id, imageUrl)'
      });
    }

    // Kontrola, jestli už není uloženo
    const exists = await d1Utils.savedPostExists(id, userId);
    if (exists) {
      return res.status(400).json({
        success: false,
        message: 'Příspěvek je již uložen'
      });
    }

    // Vytvoření nového saved postu
    const savedPost = {
      id: id,
      userId: userId,
      imageUrl: imageUrl,
      caption: caption || '',
      likes: likes || '0'
    };

    await d1Utils.addSavedPost(savedPost);

    // Získání aktuálního počtu položek
    const currentSaved = await d1Utils.getUserSavedPosts(userId, 1000);
    let totalCount = currentSaved.length;

    // Pokud máme více než 100 položek, odstraníme nejstarší
    if (totalCount > 100) {
      // Seřadit podle data a odstranit nejstarší
      const sortedSaved = currentSaved.sort((a, b) =>
        new Date(b.saved_at) - new Date(a.saved_at)
      );
      const itemsToKeep = sortedSaved.slice(0, 100);

      // Smazat všechny položky uživatele a přidat jen ty, které chceme zachovat
      await d1Utils.clearUserSavedPosts(userId);
      for (const item of itemsToKeep) {
        await d1Utils.addSavedPost(item);
      }
      totalCount = 100;
    }

    res.json({
      success: true,
      message: 'Příspěvek uložen',
      savedPost: savedPost,
      totalCount: totalCount
    });
  } catch (error) {
    logger.error('Error saving post:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při ukládání příspěvku'
    });
  }
});

// DELETE /api/saved/:id - Smazat konkrétní saved post
router.delete('/:id', async (req, res) => {
  try {
    const userId = req.user?.id;
    const postId = req.params.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Uživatel není přihlášen'
      });
    }

    const success = await d1Utils.deleteSavedPost(postId, userId);

    if (!success) {
      return res.status(404).json({
        success: false,
        message: 'Příspěvek nenalezen'
      });
    }

    // Získání aktuálního počtu položek
    const currentSaved = await d1Utils.getUserSavedPosts(userId, 1000);

    res.json({
      success: true,
      message: 'Příspěvek odstraněn z uložených',
      totalCount: currentSaved.length
    });
  } catch (error) {
    logger.error('Error removing saved post:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při odstraňování příspěvku'
    });
  }
});

// DELETE /api/saved - Vymazat všechny saved posts uživatele
router.delete('/', requireAuth(), async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Uživatel není přihlášen'
      });
    }

    const success = await d1Utils.clearUserSavedPosts(userId);

    if (!success) {
      return res.status(500).json({
        success: false,
        message: 'Chyba při mazání uložených příspěvků'
      });
    }

    res.json({
      success: true,
      message: 'Všechny uložené příspěvky byly odstraněny'
    });
  } catch (error) {
    logger.error('Error clearing saved posts:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při mazání uložených příspěvků'
    });
  }
});

module.exports = router;