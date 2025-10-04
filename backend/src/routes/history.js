const express = require('express');
const { requireAuth } = require('../middleware/auth');
const d1Utils = require('../utils/d1Utils');
const logger = require('../utils/logger');
const imageDownloader = require('../utils/imageDownloader');
const cloudflareUtils = require('../utils/cloudflare');

class HistoryRoutes {
  constructor() {
    this.router = express.Router();
    this.setupRoutes();
  }

  setupRoutes() {
    // GET /api/history - Načíst historii uživatele
    this.router.get('/', requireAuth(), this.getHistory.bind(this));

    // POST /api/history - Přidat položku do historie
    this.router.post('/', requireAuth(), this.addToHistory.bind(this));

    // DELETE /api/history/:id - Smazat konkrétní položku z historie
    this.router.delete('/:id', requireAuth(), this.deleteHistoryItem.bind(this));

    // DELETE /api/history - Vymazat celou historii uživatele
    this.router.delete('/', requireAuth(), this.clearHistory.bind(this));
  }

  async processHistoryImages(images, userId, url) {
    // Extrakce post code z URL
    const postCode = imageDownloader.extractPostCodeFromUrl(url);
    if (!postCode) {
      throw new Error('Nelze extrahovat post code z URL');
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

    return processedImages;
  }

  async getHistory(req, res) {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Uživatel není přihlášen'
      });
    }

    // Support for background refresh with 'since' parameter
    const sinceTimestamp = req.query.since ? parseInt(req.query.since) : null;
    let limit = 200;

    // For background refresh, limit to recent items
    if (sinceTimestamp) {
      limit = 50; // Smaller limit for background checks
    }

    const history = await d1Utils.getUserHistory(userId, limit);

    // Převod images z JSON string na objekty a generování R2 URL
    const processedHistory = history.map(item => {
      const images = typeof item.images === 'string' ? JSON.parse(item.images) : item.images;
      
      // Extrakce post code z URL pro generování R2 URL
      const postCode = imageDownloader.extractPostCodeFromUrl(item.url);
      
      // Přegenerování URL pro všechny obrázky (upřednostni base64 před R2)
      const processedImages = Array.isArray(images) ? images.map((img, index) => {
        // Pokud má base64Data, použij ji (nejlepší pro CORS-free zobrazení)
        if (img.base64Data) {
          return {
            base64Data: img.base64Data,
            mimeType: img.mimeType || 'image/jpeg',
            caption: img.caption || '',
            type: img.type || 'Image',
            url: img.url || ''
          };
        }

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

    // Check for new items if this is a background refresh request
    let hasUpdates = false;
    if (sinceTimestamp) {
      const newestItem = processedHistory[0]; // Assuming history is sorted by newest first
      if (newestItem && newestItem.timestamp) {
        const newestTimestamp = new Date(newestItem.timestamp).getTime();
        hasUpdates = newestTimestamp > sinceTimestamp;
      }
    }

    const response = {
      success: true,
      history: processedHistory,
      count: processedHistory.length
    };

    // Add hasUpdates flag for background refresh
    if (sinceTimestamp !== null) {
      response.hasUpdates = hasUpdates;
    }

    res.json(response);
  } catch (error) {
    logger.error('Error fetching history:', error);
    res.status(500).json({
      success: false,
      message: 'Chyba při načítání historie'
    });
  }
  }

  async addToHistory(req, res) {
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
    const existingItem = existingHistory.find(item =>
      (typeof item.url === 'string' ? item.url : '') === url.trim()
    );

    let processedImages = [];
    let historyItem;

    // Pokud už URL existuje, použijeme stávající obrázky nebo je updatujeme
    if (existingItem) {
      logger.info('URL již existuje v historii, kontroluji zda aktualizovat obrázky');
      const existingImages = typeof existingItem.images === 'string' ? JSON.parse(existingItem.images) : existingItem.images;

      // Pokud nemá obrázky nebo jsou prázdné, stáhneme nové
      if (!existingImages || existingImages.length === 0) {
        logger.info('Existující položka nemá obrázky, stahuji nové');
        processedImages = await this.processHistoryImages(images, userId, url);
      } else {
        // Použijeme existující obrázky
        processedImages = existingImages;
        logger.info('Používám existující obrázky z historie');
      }

      // Update existující položky
      await d1Utils.updateHistoryItem(existingItem.id, {
        username: username || existingItem.username,
        caption: caption || existingItem.caption,
        images: processedImages
      });

      // Získáme updatovanou položku
      historyItem = await d1Utils.selectOne('SELECT * FROM history WHERE id = ?', [existingItem.id]);
      logger.info('Historie updatována pro existující URL');
    } else {
      // Nová položka - stáhneme obrázky
      processedImages = await this.processHistoryImages(images, userId, url);

      // Vytvoření nové položky historie
      historyItem = {
        id: Date.now().toString() + '-' + Math.random().toString(36).substr(2, 9),
        userId: userId,
        url: url.trim(),
        username: username || 'Unknown',
        caption: caption || '',
        images: processedImages
      };

      await d1Utils.addHistoryItem(historyItem);
      logger.info('Nová položka přidána do historie');
    }

    // Získání aktuálního počtu položek
    const currentHistory = await d1Utils.getUserHistory(userId, 1000);
    let totalCount = currentHistory.length;

    // Automatické mazání historie při překročení 50 položek bylo deaktivováno
    // Uživatelé si mohou historii mazat manuálně pomocí DELETE /api/history
    
    // Původní kód (zakomentovaný):
    // if (totalCount > 50) {
    //   const sortedHistory = currentHistory.sort((a, b) =>
    //     new Date(b.searched_at) - new Date(a.searched_at)
    //   );
    //   const itemsToKeep = sortedHistory.slice(0, 50);
    //   await d1Utils.clearUserHistory(userId);
    //   for (const item of itemsToKeep) {
    //     await d1Utils.addHistoryItem(item);
    //   }
    //   totalCount = 50;
    // }

    res.json({
      success: true,
      message: existingItem ? 'Položka updatována v historii' : 'Položka přidána do historie',
      item: historyItem,
      totalCount: totalCount,
      updated: !!existingItem,
      uploadStats: existingItem ? null : {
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
  }

  async deleteHistoryItem(req, res) {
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
  }

  async clearHistory(req, res) {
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
  }

  getRouter() {
    return this.router;
  }
}

module.exports = new HistoryRoutes().getRouter();