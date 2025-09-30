const express = require('express');
const { requireAuth } = require('../middleware/auth');
const d1Utils = require('../utils/d1Utils');
const logger = require('../utils/logger');
const imageDownloader = require('../utils/imageDownloader');
const cloudflareUtils = require('../utils/cloudflare');

const router = express.Router();

// GET /api/history - Načíst historii uživatele
router.get('/', requireAuth(), async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Uživatel není přihlášen'
      });
    }

    const history = await d1Utils.getUserHistory(userId, 50);

    // Převod images z JSON string na objekty a generování R2 URL
    const processedHistory = history.map(item => {
      const images = typeof item.images === 'string' ? JSON.parse(item.images) : item.images;
      
      // Extrakce post code z URL pro generování R2 URL
      const postCode = imageDownloader.extractPostCodeFromUrl(item.url);
      
      // Přegenerování R2 URL pro všechny obrázky
      const processedImages = Array.isArray(images) ? images.map((img, index) => {
        // Pokud už má r2Url, použij ho
        if (img.r2Url) {
          // Odstraň localPath a ponechej jen r2Url
          const { localPath, ...cleanImg } = img;
          return cleanImg;
        }
        
        // Vygeneruj R2 URL i pro staré položky
        if (postCode) {
          const r2Url = cloudflareUtils.generateR2ImageUrl(userId, postCode, index);
          const r2Key = cloudflareUtils.generateR2ImageKey(userId, postCode, index);
          
          return {
            caption: img.caption || '',
            type: img.type || 'Image',
            url: img.url || '',
            r2Url: r2Url,
            r2Key: r2Key
          };
        }
        
        // Fallback pro položky bez post code
        const { localPath, ...cleanImg } = img;
        return cleanImg;
      }) : [];

      return {
        ...item,
        images: processedImages
      };
    });

    res.json({
      success: true,
      history: processedHistory,
      count: processedHistory.length
    });
  } catch (error) {
    logger.error('Error fetching history:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při načítání historie'
    });
  }
});

// POST /api/history - Přidat položku do historie
router.post('/', requireAuth(), async (req, res) => {
  try {
    const userId = req.user?.id;
    const { url, username, caption, images } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Uživatel není přihlášen'
      });
    }

    if (!url || !images || !Array.isArray(images)) {
      return res.status(400).json({
        success: false,
        message: 'Chybí povinná data (url, images)'
      });
    }

    // Kontrola existence duplicitního URL
    const existingHistory = await d1Utils.getUserHistory(userId, 1000);
    const duplicateExists = existingHistory.some(item =>
      (typeof item.url === 'string' ? item.url : '') === url.trim()
    );

    if (duplicateExists) {
      return res.json({
        success: true,
        message: 'URL již existuje v historii',
        skipped: true
      });
    }

    // Extrakce post code z URL
    const postCode = imageDownloader.extractPostCodeFromUrl(url);
    if (!postCode) {
      return res.status(400).json({
        success: false,
        message: 'Nelze extrahovat post code z URL'
      });
    }

    // Stažení a upload obrázků do R2
    const processedImages = [];
    for (let i = 0; i < images.length; i++) {
      const image = images[i];
      if (image.url) {
        logger.debug(`Stahování obrázku ${i + 1}/${images.length} pro historii`);
        const downloadResult = await imageDownloader.downloadImage(
          image.url,
          userId,
          postCode,
          i
        );

        if (downloadResult.success) {
          processedImages.push({
            r2Key: downloadResult.r2Key,
            r2Url: downloadResult.r2Url,
            caption: image.caption || '',
            type: image.type || 'Image',
            url: image.url,
            cached: downloadResult.cached || false
          });
          logger.debug(`Obrázek ${i + 1} úspěšně nahrán do R2: ${downloadResult.r2Key}`);
        } else {
          logger.warn(`Selhalo stažení obrázku ${i + 1}: ${downloadResult.error}`);
          processedImages.push({
            caption: image.caption || '',
            type: image.type || 'Image',
            url: image.url,
            error: downloadResult.error
          });
        }
      }
    }

    // Vytvoření nové položky historie s R2 URL
    const historyItem = {
      id: Date.now().toString() + '-' + Math.random().toString(36).substr(2, 9),
      userId: userId,
      url: url.trim(),
      username: username || 'Unknown',
      caption: caption || '',
      images: processedImages
    };

    await d1Utils.addHistoryItem(historyItem);

    // Získání aktuálního počtu položek
    const currentHistory = await d1Utils.getUserHistory(userId, 1000);
    let totalCount = currentHistory.length;

    // Pokud máme více než 50 položek, odstraníme nejstarší
    if (totalCount > 50) {
      const sortedHistory = currentHistory.sort((a, b) =>
        new Date(b.searched_at) - new Date(a.searched_at)
      );
      const itemsToKeep = sortedHistory.slice(0, 50);

      await d1Utils.clearUserHistory(userId);
      for (const item of itemsToKeep) {
        await d1Utils.addHistoryItem(item);
      }
      totalCount = 50;
    }

    res.json({
      success: true,
      message: 'Položka přidána do historie',
      item: historyItem,
      totalCount: totalCount,
      uploadStats: {
        total: images.length,
        uploaded: processedImages.filter(img => img.r2Url).length,
        cached: processedImages.filter(img => img.cached).length,
        failed: processedImages.filter(img => img.error).length
      }
    });
  } catch (error) {
    logger.error('Error adding to history:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při přidávání do historie'
    });
  }
});

// DELETE /api/history/:id - Smazat konkrétní položku z historie
router.delete('/:id', requireAuth(), async (req, res) => {
  try {
    const userId = req.user?.id;
    const itemId = req.params.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Uživatel není přihlášen'
      });
    }

    const success = await d1Utils.deleteHistoryItem(itemId, userId);

    if (!success) {
      return res.status(404).json({
        success: false,
        message: 'Položka nenalezena'
      });
    }

    // Získání aktuálního počtu položek
    const currentHistory = await d1Utils.getUserHistory(userId, 1000);

    res.json({
      success: true,
      message: 'Položka odstraněna z historie',
      totalCount: currentHistory.length
    });
  } catch (error) {
    logger.error('Error removing from history:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při odstraňování z historie'
    });
  }
});

// DELETE /api/history - Vymazat celou historii uživatele
router.delete('/', requireAuth(), async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Uživatel není přihlášen'
      });
    }

    const success = await d1Utils.clearUserHistory(userId);

    if (!success) {
      return res.status(500).json({
        success: false,
        message: 'Chyba při mazání historie'
      });
    }

    res.json({
      success: true,
      message: 'Historie byla vymazána'
    });
  } catch (error) {
    logger.error('Error clearing history:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při mazání historie'
    });
  }
});

module.exports = router;