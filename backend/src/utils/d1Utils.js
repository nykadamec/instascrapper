const cloudflareUtils = require('./cloudflare');
const logger = require('./logger');

/**
 * Cloudflare D1 utility funkce pro databázové operace
 */
class D1Utils {
  /**
   * Spuštění SELECT dotazu
   * @param {string} query - SQL dotaz
   * @param {Array} params - Parametry dotazu
   * @returns {Promise<Array>} Výsledky
   */
  async select(query, params = []) {
    if (!cloudflareUtils.hasD1Client()) {
      throw new Error('D1 databáze není dostupná');
    }

    try {
      const result = await cloudflareUtils.executeD1Query(query, params);
      if (result.success && result.result && result.result.length > 0) {
        return result.result[0].results || [];
      }
      return [];
    } catch (error) {
      logger.error('Chyba při SELECT dotazu:', { query, params, error: error.message });
      throw error;
    }
  }

  /**
   * Spuštění SELECT dotazu pro jeden řádek
   * @param {string} query - SQL dotaz
   * @param {Array} params - Parametry dotazu
   * @returns {Promise<Object|null>} Výsledek nebo null
   */
  async selectOne(query, params = []) {
    if (!cloudflareUtils.hasD1Client()) {
      throw new Error('D1 databáze není dostupná');
    }

    try {
      const result = await cloudflareUtils.executeD1Query(query, params);
      if (result.success && result.result && result.result.length > 0 && result.result[0].results && result.result[0].results.length > 0) {
        return result.result[0].results[0];
      }
      return null;
    } catch (error) {
      logger.error('Chyba při SELECT ONE dotazu:', { query, params, error: error.message });
      throw error;
    }
  }

  /**
   * Spuštění INSERT, UPDATE, DELETE dotazu
   * @param {string} query - SQL dotaz
   * @param {Array} params - Parametry dotazu
   * @returns {Promise<Object>} Informace o výsledku
   */
  async execute(query, params = []) {
    if (!cloudflareUtils.hasD1Client()) {
      throw new Error('D1 databáze není dostupná');
    }

    try {
      const result = await cloudflareUtils.executeD1Query(query, params);
      if (result.success && result.result && result.result.length > 0) {
        return {
          changes: result.result[0].meta?.changes || 0,
          lastInsertRowid: result.result[0].meta?.last_row_id || null
        };
      }
      return { changes: 0, lastInsertRowid: null };
    } catch (error) {
      logger.error('Chyba při EXECUTE dotazu:', { query, params, error: error.message });
      throw error;
    }
  }

  /**
   * Spuštění transakce (simulováno přes D1 API)
   * @param {Function} callback - Funkce s databázovými operacemi
   * @returns {Promise<any>} Výsledek transakce
   */
  async transaction(callback) {
    if (!cloudflareUtils.hasD1Client()) {
      throw new Error('D1 databáze není dostupná');
    }

    // D1 API nepodporuje transakce přes HTTP, takže spustíme callback bez transakce
    try {
      const result = await callback();
      return result;
    } catch (error) {
      logger.error('Chyba v transakci:', error);
      throw error;
    }
  }

  // ===== USER OPERACE =====

  /**
   * Vytvoření nového uživatele
   * @param {Object} userData - Data uživatele
   * @returns {Promise<Object>} Vytvořený uživatel
   */
  async createUser(userData) {
    const { id, username, email, password_hash } = userData;

    await this.execute(
      `INSERT INTO users (id, username, email, password_hash, created_at, updated_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [id, username, email, password_hash]
    );

    logger.info('Uživatel vytvořen v D1:', { id, username, email });
    return await this.findUserById(id);
  }

  /**
   * Nalezení uživatele podle ID
   * @param {string} userId - ID uživatele
   * @returns {Promise<Object|null>} Uživatel nebo null
   */
  async findUserById(userId) {
    const result = await this.selectOne(
      `SELECT id, username, email, created_at, updated_at, last_login
       FROM users WHERE id = ?`,
      [userId]
    );
    return result;
  }

  /**
   * Nalezení uživatele podle přihlašovacích údajů
   * @param {string} usernameOrEmail - Uživatelské jméno nebo email
   * @returns {Promise<Object|null>} Uživatel nebo null
   */
  async findUserByCredentials(usernameOrEmail) {
    const result = await this.selectOne(
      `SELECT id, username, email, password_hash, created_at, updated_at, last_login
       FROM users WHERE username = ? OR email = ?`,
      [usernameOrEmail, usernameOrEmail]
    );
    return result;
  }

  /**
   * Aktualizace času posledního přihlášení
   * @param {string} userId - ID uživatele
   * @returns {Promise<boolean>} Úspěch
   */
  async updateLastLogin(userId) {
    const result = await this.execute(
      `UPDATE users SET last_login = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [userId]
    );
    return result.changes > 0;
  }

  /**
   * Aktualizace uživatelských dat
   * @param {string} userId - ID uživatele
   * @param {Object} updateData - Data k aktualizaci
   * @returns {Promise<Object|null>} Aktualizovaný uživatel
   */
  async updateUser(userId, updateData) {
    const fields = [];
    const values = [];

    Object.keys(updateData).forEach(key => {
      if (key !== 'id') {
        fields.push(`${key} = ?`);
        values.push(updateData[key]);
      }
    });

    if (fields.length === 0) {
      return await this.findUserById(userId);
    }

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(userId);

    await this.execute(
      `UPDATE users SET ${fields.join(', ')} WHERE id = ?`,
      values
    );

    logger.info('Uživatel aktualizován v D1:', { userId, updateData });
    return await this.findUserById(userId);
  }

  /**
   * Smazání uživatele
   * @param {string} userId - ID uživatele
   * @returns {Promise<boolean>} Úspěch
   */
  async deleteUser(userId) {
    const result = await this.execute('DELETE FROM users WHERE id = ?', [userId]);
    logger.info('Uživatel smazán z D1:', { userId });
    return result.changes > 0;
  }

  /**
   * Získání všech uživatelů
   * @returns {Promise<Array>} Pole uživatelů
   */
  async getAllUsers() {
    return await this.select(
      `SELECT id, username, email, created_at, updated_at, last_login FROM users ORDER BY created_at DESC`
    );
  }

  // ===== USER SETTINGS OPERACE =====

  /**
   * Získání nastavení uživatele
   * @param {string} userId - ID uživatele
   * @returns {Promise<Object|null>} Nastavení nebo null
   */
  async getUserSettings(userId) {
    const result = await this.selectOne(
      `SELECT * FROM user_settings WHERE user_id = ?`,
      [userId]
    );
    return result;
  }

  /**
   * Vytvoření nebo aktualizace nastavení uživatele
   * @param {string} userId - ID uživatele
   * @param {Object} settings - Nastavení
   * @returns {Promise<Object>} Nastavení
   */
  async upsertUserSettings(userId, settings) {
    const existing = await this.getUserSettings(userId);

    const data = {
      user_id: userId,
      ...settings,
      updated_at: new Date().toISOString()
    };

    if (existing) {
      // Update
      const fields = Object.keys(settings).map(key => `${key} = ?`);
      const values = Object.values(settings);
      values.push(userId);

      await this.execute(
        `UPDATE user_settings SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
        values
      );
    } else {
      // Insert
      const fields = Object.keys(data);
      const placeholders = fields.map(() => '?');
      const values = Object.values(data);

      await this.execute(
        `INSERT INTO user_settings (${fields.join(', ')}) VALUES (${placeholders.join(', ')})`,
        values
      );
    }

    return await this.getUserSettings(userId);
  }

  // ===== HISTORY OPERACE =====

  /**
   * Získání historie uživatele
   * @param {string} userId - ID uživatele
   * @param {number} limit - Maximální počet položek
   * @returns {Promise<Array>} Historie
   */
  async getUserHistory(userId, limit = 50) {
    return await this.select(
      `SELECT * FROM history WHERE user_id = ? ORDER BY searched_at DESC LIMIT ?`,
      [userId, limit]
    );
  }

  /**
   * Přidání položky do historie
   * @param {Object} historyItem - Položka historie
   * @returns {Promise<Object>} Přidaná položka
   */
  async addHistoryItem(historyItem) {
    const { id, userId, url, username, caption, images } = historyItem;

    await this.execute(
      `INSERT INTO history (id, user_id, url, username, caption, images, searched_at)
       VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [id, userId, url, username || 'Unknown', caption || '', JSON.stringify(images)]
    );

    logger.debug('Položka přidána do historie D1:', { id, userId });
    return await this.selectOne('SELECT * FROM history WHERE id = ?', [id]);
  }

  /**
   * Aktualizace položky v historii
   * @param {string} itemId - ID položky
   * @param {Object} updates - Data k aktualizaci
   * @returns {Promise<Object>} Aktualizovaná položka
   */
  async updateHistoryItem(itemId, updates) {
    const { username, caption, images } = updates;

    await this.execute(
      `UPDATE history SET username = ?, caption = ?, images = ?, searched_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [username || 'Unknown', caption || '', JSON.stringify(images), itemId]
    );

    logger.debug('Položka updatována v historii D1:', { itemId });
    return await this.selectOne('SELECT * FROM history WHERE id = ?', [itemId]);
  }

  /**
   * Smazání položky z historie
   * @param {string} itemId - ID položky
   * @param {string} userId - ID uživatele
   * @returns {Promise<boolean>} Úspěch
   */
  async deleteHistoryItem(itemId, userId) {
    const result = await this.execute(
      'DELETE FROM history WHERE id = ? AND user_id = ?',
      [itemId, userId]
    );
    return result.changes > 0;
  }

  /**
   * Vymazání celé historie uživatele
   * @param {string} userId - ID uživatele
   * @returns {Promise<boolean>} Úspěch
   */
  async clearUserHistory(userId) {
    const result = await this.execute('DELETE FROM history WHERE user_id = ?', [userId]);
    return result.changes > 0;
  }

  // ===== SAVED POSTS OPERACE =====

  /**
   * Získání uložených příspěvků uživatele
   * @param {string} userId - ID uživatele
   * @param {number} limit - Maximální počet položek
   * @returns {Promise<Array>} Uložené příspěvky
   */
  async getUserSavedPosts(userId, limit = 100) {
    return await this.select(
      `SELECT * FROM saved_posts WHERE user_id = ? ORDER BY saved_at DESC LIMIT ?`,
      [userId, limit]
    );
  }

  /**
   * Přidání uloženého příspěvku
   * @param {Object} savedPost - Uložený příspěvek
   * @returns {Promise<Object>} Přidaný příspěvek
   */
  async addSavedPost(savedPost) {
    const { id, userId, imageUrl, caption, likes } = savedPost;

    await this.execute(
      `INSERT INTO saved_posts (id, user_id, image_url, caption, likes, saved_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [id, userId, imageUrl, caption || '', likes || '0']
    );

    return await this.selectOne('SELECT * FROM saved_posts WHERE id = ?', [id]);
  }

  /**
   * Kontrola existence uloženého příspěvku
   * @param {string} postId - ID příspěvku
   * @param {string} userId - ID uživatele
   * @returns {Promise<boolean>} Existence
   */
  async savedPostExists(postId, userId) {
    const result = await this.selectOne(
      'SELECT id FROM saved_posts WHERE id = ? AND user_id = ?',
      [postId, userId]
    );
    return !!result;
  }

  /**
   * Smazání uloženého příspěvku
   * @param {string} postId - ID příspěvku
   * @param {string} userId - ID uživatele
   * @returns {Promise<boolean>} Úspěch
   */
  async deleteSavedPost(postId, userId) {
    const result = await this.execute(
      'DELETE FROM saved_posts WHERE id = ? AND user_id = ?',
      [postId, userId]
    );
    return result.changes > 0;
  }

  /**
   * Vymazání všech uložených příspěvků uživatele
   * @param {string} userId - ID uživatele
   * @returns {Promise<boolean>} Úspěch
   */
  async clearUserSavedPosts(userId) {
    const result = await this.execute('DELETE FROM saved_posts WHERE user_id = ?', [userId]);
    return result.changes > 0;
  }
}

module.exports = new D1Utils();
