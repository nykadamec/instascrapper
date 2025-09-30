const { PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');
const cloudflareUtils = require('./cloudflare');
const logger = require('./logger');

/**
 * Cloudflare R2 utility funkce pro upload/download obrázků
 */
class R2Utils {
  constructor() {
    this.bucketName = process.env.CLOUDFLARE_R2_BUCKET_NAME || 'instascrapper-data';
  }

  /**
   * Upload obrázku do R2
   * @param {Buffer} imageBuffer - Buffer obrázku
   * @param {string} key - R2 klíč (cesta)
   * @param {Object} options - Dodatečné možnosti
   * @returns {Promise<boolean>} Úspěch operace
   */
  async uploadImage(imageBuffer, key, options = {}) {
    if (!cloudflareUtils.hasR2Client()) {
      throw new Error('R2 klient není dostupný');
    }

    try {
      const { contentType = 'image/jpeg', metadata = {} } = options;

      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: imageBuffer,
        ContentType: contentType,
        Metadata: metadata,
        // Nastavení pro veřejný přístup pokud je potřeba
        ACL: 'public-read'
      });

      const r2Client = cloudflareUtils.getR2Client();
      await r2Client.send(command);

      logger.debug(`Obrázek nahrán do R2: ${key}`);
      return true;
    } catch (error) {
      logger.error(`Chyba při uploadu obrázku ${key}:`, error);
      throw error;
    }
  }

  /**
   * Download obrázku z R2
   * @param {string} key - R2 klíč
   * @returns {Promise<Buffer>} Buffer obrázku
   */
  async downloadImage(key) {
    if (!cloudflareUtils.hasR2Client()) {
      throw new Error('R2 klient není dostupný');
    }

    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key
      });

      const r2Client = cloudflareUtils.getR2Client();
      const response = await r2Client.send(command);

      if (!response.Body) {
        throw new Error('Obrázek nebyl nalezen');
      }

      // Převedení streamu na buffer
      const chunks = [];
      const stream = response.Body;

      return new Promise((resolve, reject) => {
        stream.on('data', (chunk) => chunks.push(chunk));
        stream.on('error', reject);
        stream.on('end', () => resolve(Buffer.concat(chunks)));
      });
    } catch (error) {
      logger.error(`Chyba při downloadu obrázku ${key}:`, error);
      throw error;
    }
  }

  /**
   * Kontrola existence obrázku v R2
   * @param {string} key - R2 klíč
   * @returns {Promise<boolean>} Existence obrázku
   */
  async imageExists(key) {
    if (!cloudflareUtils.hasR2Client()) {
      return false;
    }

    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: key
      });

      const r2Client = cloudflareUtils.getR2Client();
      await r2Client.send(command);
      return true;
    } catch (error) {
      if (error.name === 'NotFound') {
        return false;
      }
      logger.error(`Chyba při kontrole existence obrázku ${key}:`, error);
      throw error;
    }
  }

  /**
   * Smazání obrázku z R2
   * @param {string} key - R2 klíč
   * @returns {Promise<boolean>} Úspěch operace
   */
  async deleteImage(key) {
    if (!cloudflareUtils.hasR2Client()) {
      throw new Error('R2 klient není dostupný');
    }

    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: key
      });

      const r2Client = cloudflareUtils.getR2Client();
      await r2Client.send(command);

      logger.debug(`Obrázek smazán z R2: ${key}`);
      return true;
    } catch (error) {
      logger.error(`Chyba při mazání obrázku ${key}:`, error);
      throw error;
    }
  }

  /**
   * Upload obrázku s generováním URL
   * @param {Buffer} imageBuffer - Buffer obrázku
   * @param {string} userId - ID uživatele
   * @param {string} postCode - Kód příspěvku
   * @param {number} imageIndex - Index obrázku
   * @param {Object} options - Dodatečné možnosti
   * @returns {Promise<{success: boolean, r2Key: string, r2Url: string, error?: string}>}
   */
  async uploadUserImage(imageBuffer, userId, postCode, imageIndex, options = {}) {
    try {
      const r2Key = cloudflareUtils.generateR2ImageKey(userId, postCode, imageIndex);
      const r2Url = cloudflareUtils.generateR2ImageUrl(userId, postCode, imageIndex);

      await this.uploadImage(imageBuffer, r2Key, options);

      return {
        success: true,
        r2Key: r2Key,
        r2Url: r2Url
      };
    } catch (error) {
      return {
        success: false,
        r2Key: null,
        r2Url: null,
        error: error.message
      };
    }
  }

  /**
   * Download obrázku s kontrolou existence
   * @param {string} userId - ID uživatele
   * @param {string} postCode - Kód příspěvku
   * @param {number} imageIndex - Index obrázku
   * @returns {Promise<{success: boolean, buffer?: Buffer, r2Url?: string, error?: string}>}
   */
  async downloadUserImage(userId, postCode, imageIndex) {
    try {
      const r2Key = cloudflareUtils.generateR2ImageKey(userId, postCode, imageIndex);
      const r2Url = cloudflareUtils.generateR2ImageUrl(userId, postCode, imageIndex);

      const exists = await this.imageExists(r2Key);
      if (!exists) {
        return {
          success: false,
          error: 'Obrázek nebyl nalezen'
        };
      }

      const buffer = await this.downloadImage(r2Key);

      return {
        success: true,
        buffer: buffer,
        r2Url: r2Url
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }
}

module.exports = new R2Utils();
