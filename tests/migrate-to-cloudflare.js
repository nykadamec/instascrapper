/**
 * Migration skript pro přenesení dat z lokálních souborů do Cloudflare R2 a D1
 * Spuštění: node tests/migrate-to-cloudflare.js
 */

const fs = require('fs').promises;
const path = require('path');
const d1Utils = require('../backend/src/utils/d1Utils');
const r2Utils = require('../backend/src/utils/r2Utils');
const cloudflareUtils = require('../backend/src/utils/cloudflare');
const logger = require('../backend/src/utils/logger');

class CloudflareMigration {
  constructor() {
    this.stats = {
      usersMigrated: 0,
      settingsMigrated: 0,
      historyMigrated: 0,
      savedPostsMigrated: 0,
      imagesMigrated: 0,
      errors: []
    };
  }

  /**
   * Hlavní funkce migrace
   */
  async migrate() {
    try {
      logger.info('=== ZAČÁTEK MIGRACE DO CLOUDFLARE ===');

      // Kontrola dostupnosti Cloudflare služeb
      if (!cloudflareUtils.hasD1Db()) {
        throw new Error('D1 databáze není dostupná');
      }

      if (!cloudflareUtils.hasR2Client()) {
        logger.warn('R2 klient není dostupný - obrázky nebudou migrovány');
      }

      // Migrace uživatelů
      await this.migrateUsers();

      // Migrace uživatelských nastavení
      await this.migrateUserSettings();

      // Migrace historie
      await this.migrateHistory();

      // Migrace uložených příspěvků
      await this.migrateSavedPosts();

      // Migrace obrázků
      await this.migrateImages();

      // Výpis výsledků
      this.printResults();

      logger.info('=== MIGRACE DOKONČENA ===');
    } catch (error) {
      logger.error('Chyba během migrace:', error);
      this.stats.errors.push(error.message);
      this.printResults();
    }
  }

  /**
   * Migrace uživatelů z users.json do D1
   */
  async migrateUsers() {
    try {
      logger.info('Migrace uživatelů...');

      const usersPath = path.join(__dirname, '../backend/src/data/users.json');

      // Kontrola existence souboru
      try {
        await fs.access(usersPath);
      } catch (error) {
        logger.warn('Soubor users.json neexistuje, přeskakuji migraci uživatelů');
        return;
      }

      const usersData = await fs.readFile(usersPath, 'utf8');
      const users = JSON.parse(usersData);

      for (const user of users) {
        try {
          // Kontrola, zda uživatel již existuje
          const existingUser = await d1Utils.findUserById(user.id);
          if (existingUser) {
            logger.debug(`Uživatel ${user.username} již existuje, přeskakuji`);
            continue;
          }

          // Vytvoření uživatele v D1
          await d1Utils.createUser({
            id: user.id,
            username: user.username,
            email: user.email,
            password_hash: user.password_hash
          });

          this.stats.usersMigrated++;
          logger.info(`Uživatel migrován: ${user.username}`);
        } catch (error) {
          logger.error(`Chyba při migraci uživatele ${user.username}:`, error);
          this.stats.errors.push(`User ${user.username}: ${error.message}`);
        }
      }

      logger.info(`Migrace uživatelů dokončena: ${this.stats.usersMigrated} migrováno`);
    } catch (error) {
      logger.error('Chyba při migraci uživatelů:', error);
      throw error;
    }
  }

  /**
   * Migrace uživatelských nastavení
   */
  async migrateUserSettings() {
    try {
      logger.info('Migrace uživatelských nastavení...');

      const dataDir = path.join(__dirname, '../backend/src/data');

      // Procházení všech uživatelských adresářů
      const entries = await fs.readdir(dataDir, { withFileTypes: true });

      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name === 'node_modules') continue;

        const userDir = path.join(dataDir, entry.name);
        const userJsonPath = path.join(userDir, 'user.json');

        try {
          await fs.access(userJsonPath);
          const settingsData = await fs.readFile(userJsonPath, 'utf8');
          const settings = JSON.parse(settingsData);

          // Upsert nastavení do D1
          await d1Utils.upsertUserSettings(entry.name, settings);

          this.stats.settingsMigrated++;
          logger.debug(`Nastavení migrováno pro uživatele: ${entry.name}`);
        } catch (error) {
          if (error.code !== 'ENOENT') {
            logger.error(`Chyba při migraci nastavení pro uživatele ${entry.name}:`, error);
            this.stats.errors.push(`Settings ${entry.name}: ${error.message}`);
          }
        }
      }

      logger.info(`Migrace nastavení dokončena: ${this.stats.settingsMigrated} migrováno`);
    } catch (error) {
      logger.error('Chyba při migraci nastavení:', error);
      throw error;
    }
  }

  /**
   * Migrace historie vyhledávání
   */
  async migrateHistory() {
    try {
      logger.info('Migrace historie vyhledávání...');

      const dataDir = path.join(__dirname, '../backend/src/data');

      const entries = await fs.readdir(dataDir, { withFileTypes: true });

      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name === 'node_modules') continue;

        const historyPath = path.join(dataDir, entry.name, 'history', 'history.json');

        try {
          await fs.access(historyPath);
          const historyData = await fs.readFile(historyPath, 'utf8');
          const history = JSON.parse(historyData);

          for (const item of history) {
            try {
              // Kontrola duplicitního URL
              const existingHistory = await d1Utils.getUserHistory(entry.name, 1000);
              const duplicateExists = existingHistory.some(h =>
                h.url === item.url && h.user_id === entry.name
              );

              if (!duplicateExists) {
                await d1Utils.addHistoryItem({
                  id: item.id,
                  userId: entry.name,
                  url: item.url,
                  username: item.username,
                  caption: item.caption,
                  images: item.images
                });
                this.stats.historyMigrated++;
              }
            } catch (error) {
              logger.error(`Chyba při migraci historie položky ${item.id}:`, error);
              this.stats.errors.push(`History ${item.id}: ${error.message}`);
            }
          }

          logger.debug(`Historie migrována pro uživatele: ${entry.name}`);
        } catch (error) {
          if (error.code !== 'ENOENT') {
            logger.error(`Chyba při migraci historie pro uživatele ${entry.name}:`, error);
            this.stats.errors.push(`History ${entry.name}: ${error.message}`);
          }
        }
      }

      logger.info(`Migrace historie dokončena: ${this.stats.historyMigrated} položek migrováno`);
    } catch (error) {
      logger.error('Chyba při migraci historie:', error);
      throw error;
    }
  }

  /**
   * Migrace uložených příspěvků
   */
  async migrateSavedPosts() {
    try {
      logger.info('Migrace uložených příspěvků...');

      const dataDir = path.join(__dirname, '../backend/src/data');

      const entries = await fs.readdir(dataDir, { withFileTypes: true });

      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name === 'node_modules') continue;

        const savedPath = path.join(dataDir, entry.name, 'saved', 'saved.json');

        try {
          await fs.access(savedPath);
          const savedData = await fs.readFile(savedPath, 'utf8');
          const savedPosts = JSON.parse(savedData);

          for (const post of savedPosts) {
            try {
              // Kontrola existence
              const exists = await d1Utils.savedPostExists(post.id, entry.name);
              if (!exists) {
                await d1Utils.addSavedPost({
                  id: post.id,
                  userId: entry.name,
                  imageUrl: post.imageUrl,
                  caption: post.caption,
                  likes: post.likes
                });
                this.stats.savedPostsMigrated++;
              }
            } catch (error) {
              logger.error(`Chyba při migraci uloženého příspěvku ${post.id}:`, error);
              this.stats.errors.push(`Saved post ${post.id}: ${error.message}`);
            }
          }

          logger.debug(`Uložené příspěvky migrovány pro uživatele: ${entry.name}`);
        } catch (error) {
          if (error.code !== 'ENOENT') {
            logger.error(`Chyba při migraci uložených příspěvků pro uživatele ${entry.name}:`, error);
            this.stats.errors.push(`Saved posts ${entry.name}: ${error.message}`);
          }
        }
      }

      logger.info(`Migrace uložených příspěvků dokončena: ${this.stats.savedPostsMigrated} příspěvků migrováno`);
    } catch (error) {
      logger.error('Chyba při migraci uložených příspěvků:', error);
      throw error;
    }
  }

  /**
   * Migrace obrázků do R2
   */
  async migrateImages() {
    try {
      if (!cloudflareUtils.hasR2Client()) {
        logger.warn('R2 klient není dostupný, přeskakuji migraci obrázků');
        return;
      }

      logger.info('Migrace obrázků do R2...');

      const dataDir = path.join(__dirname, '../backend/src/data');

      const entries = await fs.readdir(dataDir, { withFileTypes: true });

      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name === 'node_modules') continue;

        const downloadDir = path.join(dataDir, entry.name, 'download');

        try {
          await fs.access(downloadDir);

          // Rekurzivní procházení adresářů s obrázky
          await this.migrateImagesRecursive(downloadDir, entry.name);

        } catch (error) {
          if (error.code !== 'ENOENT') {
            logger.error(`Chyba při migraci obrázků pro uživatele ${entry.name}:`, error);
            this.stats.errors.push(`Images ${entry.name}: ${error.message}`);
          }
        }
      }

      logger.info(`Migrace obrázků dokončena: ${this.stats.imagesMigrated} obrázků migrováno`);
    } catch (error) {
      logger.error('Chyba při migraci obrázků:', error);
      throw error;
    }
  }

  /**
   * Rekurzivní migrace obrázků
   */
  async migrateImagesRecursive(dirPath, userId) {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);

      if (entry.isDirectory()) {
        // Rekurzivní volání pro podadresáře
        await this.migrateImagesRecursive(fullPath, userId);
      } else if (entry.isFile() && entry.name.endsWith('.jpg')) {
        try {
          // Extrakce postCode z cesty
          const relativePath = path.relative(path.join(__dirname, '../backend/src/data', userId, 'download'), fullPath);
          const pathParts = relativePath.split(path.sep);
          const postCode = pathParts[0];
          const imageIndex = parseInt(entry.name.replace('.jpg', ''));

          // Kontrola existence v R2
          const r2Key = cloudflareUtils.generateR2ImageKey(userId, postCode, imageIndex);
          const exists = await r2Utils.imageExists(r2Key);

          if (!exists) {
            // Čtení a upload obrázku
            const imageBuffer = await fs.readFile(fullPath);
            await r2Utils.uploadImage(imageBuffer, r2Key);

            this.stats.imagesMigrated++;
            logger.debug(`Obrázek migrován: ${r2Key}`);
          }
        } catch (error) {
          logger.error(`Chyba při migraci obrázku ${fullPath}:`, error);
          this.stats.errors.push(`Image ${fullPath}: ${error.message}`);
        }
      }
    }
  }

  /**
   * Výpis výsledků migrace
   */
  printResults() {
    console.log('\n=== VÝSLEDKY MIGRACE ===');
    console.log(`Uživatelé migrováni: ${this.stats.usersMigrated}`);
    console.log(`Nastavení migrováno: ${this.stats.settingsMigrated}`);
    console.log(`Položek historie migrováno: ${this.stats.historyMigrated}`);
    console.log(`Uložených příspěvků migrováno: ${this.stats.savedPostsMigrated}`);
    console.log(`Obrázků migrováno: ${this.stats.imagesMigrated}`);

    if (this.stats.errors.length > 0) {
      console.log('\n=== CHYBY BĚHEM MIGRACE ===');
      this.stats.errors.forEach((error, index) => {
        console.log(`${index + 1}. ${error}`);
      });
    }

    console.log('\n========================\n');
  }
}

// Spuštění migrace
if (require.main === module) {
  const migration = new CloudflareMigration();
  migration.migrate().catch(console.error);
}

module.exports = CloudflareMigration;
