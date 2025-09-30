const { S3Client } = require('@aws-sdk/client-s3');
const logger = require('./logger');

/**
 * Cloudflare R2 a D1 utility třída
 */
class CloudflareUtils {
  constructor() {
    this.r2Client = null;
    this.d1Client = null;
    this.init();
  }

  /**
   * Inicializace Cloudflare klientů
   */
  init() {
    try {
      // R2 klient inicializace
      if (process.env.CLOUDFLARE_R2_ACCESS_KEY && process.env.CLOUDFLARE_R2_SECRET_KEY) {
        this.r2Client = new S3Client({
          region: 'auto',
          endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
          credentials: {
            accessKeyId: process.env.CLOUDFLARE_R2_ACCESS_KEY,
            secretAccessKey: process.env.CLOUDFLARE_R2_SECRET_KEY,
          },
        });
        logger.info('Cloudflare R2 klient inicializován');
      } else {
        logger.warn('Chybí environment proměnné pro Cloudflare R2');
      }

      // D1 klient inicializace
      if (process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_D1_DATABASE_ID) {
        this.d1Client = {
          accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
          apiToken: process.env.CLOUDFLARE_API_TOKEN,
          databaseId: process.env.CLOUDFLARE_D1_DATABASE_ID
        };
        this.initDatabaseSchema();
        logger.info('Cloudflare D1 klient inicializován');
      } else {
        logger.warn('Chybí environment proměnné pro Cloudflare D1 (ACCOUNT_ID, API_TOKEN, DATABASE_ID)');
      }
    } catch (error) {
      logger.error('Chyba při inicializaci Cloudflare klientů:', error);
    }
  }

  /**
   * Inicializace databázového schématu
   */
  async initDatabaseSchema() {
    if (!this.d1Client) return;

    try {
      // SQL pro vytvoření schématu
      const schemaSQL = `
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          username TEXT UNIQUE NOT NULL,
          email TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          last_login DATETIME
        );

        CREATE TABLE IF NOT EXISTS user_settings (
          user_id TEXT PRIMARY KEY,
          theme TEXT DEFAULT 'dark',
          language TEXT DEFAULT 'cs',
          notifications BOOLEAN DEFAULT 1,
          auto_save BOOLEAN DEFAULT 1,
          max_history_items INTEGER DEFAULT 50,
          max_saved_items INTEGER DEFAULT 100,
          auto_download BOOLEAN DEFAULT 1,
          image_quality TEXT DEFAULT 'high',
          show_notifications BOOLEAN DEFAULT 1,
          save_history BOOLEAN DEFAULT 1,
          use_custom_apify_token BOOLEAN DEFAULT 0,
          apify_token TEXT,
          fast_mode BOOLEAN DEFAULT 1,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS history (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          url TEXT NOT NULL,
          username TEXT DEFAULT 'Unknown',
          caption TEXT,
          images TEXT NOT NULL,
          searched_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS saved_posts (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          image_url TEXT NOT NULL,
          caption TEXT,
          likes TEXT DEFAULT '0',
          saved_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
        CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
        CREATE INDEX IF NOT EXISTS idx_history_user_id ON history(user_id);
        CREATE INDEX IF NOT EXISTS idx_history_searched_at ON history(searched_at);
        CREATE INDEX IF NOT EXISTS idx_saved_posts_user_id ON saved_posts(user_id);
        CREATE INDEX IF NOT EXISTS idx_saved_posts_saved_at ON saved_posts(saved_at);
        CREATE INDEX IF NOT EXISTS idx_user_settings_user_id ON user_settings(user_id);
      `;

      // Provedení SQL přes D1 API
      await this.executeD1Query(schemaSQL);
      logger.info('Databázové schéma inicializováno v D1');
    } catch (error) {
      logger.error('Chyba při inicializaci databázového schématu:', error);
      throw error;
    }
  }

  /**
   * Získání R2 klienta
   */
  getR2Client() {
    if (!this.r2Client) {
      throw new Error('R2 klient není inicializován');
    }
    return this.r2Client;
  }

  /**
   * Získání D1 klienta
   */
  getD1Client() {
    if (!this.d1Client) {
      throw new Error('D1 klient není inicializován');
    }
    return this.d1Client;
  }

  /**
   * Provedení D1 dotazu přes HTTP API
   * @param {string} sql - SQL dotaz
   * @param {Array} params - Parametry
   * @returns {Promise<Object>} Výsledek
   */
  async executeD1Query(sql, params = []) {
    if (!this.d1Client) {
      throw new Error('D1 klient není inicializován');
    }

    const url = `https://api.cloudflare.com/client/v4/accounts/${this.d1Client.accountId}/d1/database/${this.d1Client.databaseId}/query`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.d1Client.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sql,
        params
      })
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`D1 API chyba: ${response.status} - ${error}`);
    }

    const result = await response.json();
    return result;
  }

  /**
   * Uzavření připojení
   */
  close() {
    // D1 přes HTTP API nepotřebuje explicitní uzavření
    logger.info('Cloudflare klienti uzavřeni');
  }

  /**
   * Generování R2 URL pro obrázek
   * @param {string} userId - ID uživatele
   * @param {string} postCode - Kód příspěvku
   * @param {number} imageIndex - Index obrázku
   * @returns {string} R2 URL
   */
  generateR2ImageUrl(userId, postCode, imageIndex) {
    const filename = `${imageIndex}.jpg`;
    return `https://data.insta.adamec.pro/${userId}/${postCode}/${filename}`;
  }

  /**
   * Generování R2 klíče pro obrázek
   * @param {string} userId - ID uživatele
   * @param {string} postCode - Kód příspěvku
   * @param {number} imageIndex - Index obrázku
   * @returns {string} R2 klíč
   */
  generateR2ImageKey(userId, postCode, imageIndex) {
    const filename = `${imageIndex}.jpg`;
    return `${userId}/${postCode}/${filename}`;
  }

  /**
   * Kontrola existence R2 klienta
   */
  hasR2Client() {
    return this.r2Client !== null;
  }

  /**
   * Kontrola existence D1 klienta
   */
  hasD1Client() {
    return this.d1Client !== null;
  }
}

// Singleton instance
const cloudflareUtils = new CloudflareUtils();

// Graceful shutdown
process.on('SIGINT', () => {
  cloudflareUtils.close();
});

process.on('SIGTERM', () => {
  cloudflareUtils.close();
});

module.exports = cloudflareUtils;
