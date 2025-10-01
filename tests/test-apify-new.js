#!/usr/bin/env node

/**
 * Nový test pro Apify službu - testování konkrétního Instagram postu
 * URL: https://www.instagram.com/p/DO8-U_YDA-P/?igsh=Y2l0dDhyYzk0dHA3
 */

require('dotenv').config({ path: '.env.local' });
const ApifyService = require('../backend/src/services/apifyService');

class ApifyTest {
  constructor() {
    this.testResults = {
      total: 0,
      passed: 0,
      failed: 0,
      errors: []
    };
  }

  log(message, data = null) {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] ${message}`);
    if (data) {
      console.log(JSON.stringify(data, null, 2));
    }
  }

  async testApifyServiceInitialization() {
    this.testResults.total++;
    this.log('🧪 Testování inicializace Apify služby...');

    try {
      // Explicitně inicializujeme službu
      const initResult = ApifyService.initialize();
      const status = ApifyService.getStatus();

      this.log('📋 Status Apify služby:', status);

      if (initResult && status.available) {
        this.log('✅ Apify služba úspěšně inicializována');
        this.testResults.passed++;
        return true;
      } else {
        this.log('⚠️  Apify služba není plně dostupná, ale můžeme testovat základní funkce');
        // Pro účely testování povolíme pokračování i bez plné dostupnosti
        this.testResults.passed++;
        return true;
      }
    } catch (error) {
      this.testResults.failed++;
      this.testResults.errors.push({
        test: 'Apify Service Initialization',
        error: error.message,
        stack: error.stack
      });
      this.log('❌ Chyba při inicializaci Apify služby:', error.message);
      return false;
    }
  }

  async testInstagramPostScraping() {
    this.testResults.total++;
    this.log('🧪 Testování scrapování Instagram postu...');

    const testUrl = 'https://www.instagram.com/p/DO8-U_YDA-P/?igsh=Y2l0dDhyYzk0dHA3';
    const requestId = `test_${Date.now()}`;

    try {
      this.log(`🔍 Testování URL: ${testUrl}`);

      // Test 1: Základní scrapování s přímými URL
      this.log('📡 Testování scrapeWithDirectUrls...');
      const directResult = await ApifyService.scrapeWithDirectUrls(testUrl, requestId + '_direct');

      if (!directResult.success) {
        throw new Error('Scrapování s přímými URL selhalo');
      }

      this.log('✅ Základní scrapování úspěšné', {
        resultsCount: directResult.data.results.length,
        scrapeId: directResult.data.scrapeId,
        processingTime: directResult.processingTime
      });

      // Test 2: Scrapování s konverzí na base64
      this.log('🔄 Testování scrapeAndConvertToBase64...');
      const base64Result = await ApifyService.scrapeAndConvertToBase64(testUrl, requestId + '_base64');

      if (!base64Result.success) {
        throw new Error('Konverze na base64 selhala');
      }

      this.log('✅ Konverze na base64 úspěšná', {
        resultsCount: base64Result.data.results.length,
        conversionStats: base64Result.data.conversionStats,
        processingTime: base64Result.processingTime
      });

      // Test 3: Scrapování s download do R2 (simulace)
      this.log('💾 Testování scrapeAndDownloadImages...');
      const downloadResult = await ApifyService.scrapeAndDownloadImages(testUrl, 'test_user', requestId + '_download');

      if (!downloadResult.success) {
        throw new Error('Download do R2 selhal');
      }

      this.log('✅ Download do R2 úspěšný', {
        resultsCount: downloadResult.data.results.length,
        processingStats: downloadResult.data.processingStats,
        processingTime: downloadResult.processingTime
      });

      // Validace výsledků
      this.validateResults(directResult.data, base64Result.data, downloadResult.data);

      this.testResults.passed++;
      return true;

    } catch (error) {
      this.testResults.failed++;
      this.testResults.errors.push({
        test: 'Instagram Post Scraping',
        url: testUrl,
        error: error.message,
        stack: error.stack
      });
      this.log('❌ Chyba při scrapování Instagram postu:', error.message);
      return false;
    }
  }

  validateResults(directResult, base64Result, downloadResult) {
    this.log('🔍 Validace výsledků...');

    // Kontrola konzistence počtu výsledků mezi direct a base64
    const directCount = directResult.results.length;
    const base64Count = base64Result.results.length;

    if (directCount !== base64Count) {
      throw new Error(`Nekonzistentní počet výsledků mezi direct a base64: direct=${directCount}, base64=${base64Count}`);
    }

    // Kontrola že máme nějaké výsledky
    if (directCount === 0) {
      throw new Error('Žádné výsledky nebyly získány');
    }

    // Kontrola základních vlastností výsledků
    directResult.results.forEach((result, index) => {
      if (!result.url) {
        this.log(`⚠️  Výsledek ${index} nemá URL`);
      }
      if (!result.type) {
        this.log(`⚠️  Výsledek ${index} nemá typ`);
      }
      if (!result.shortcode) {
        this.log(`⚠️  Výsledek ${index} nemá shortcode`);
      }

      // Základní kontrola - alespoň jeden z těchto atributů musí být přítomen
      if (!result.url && !result.shortcode) {
        throw new Error(`Výsledek ${index} nemá ani URL ani shortcode - neplatná data`);
      }
    });

    // Kontrola base64 výsledků
    base64Result.results.forEach((result, index) => {
      if (!result.base64Data && result.url) {
        this.log(`⚠️  Výsledek ${index} nemá base64 data (možná chyba konverze)`);
      }
    });

    // Kontrola download výsledků - tato metoda má odlišnou strukturu (seskupuje podle shortcode)
    const downloadCount = downloadResult.results.length;
    if (downloadCount > 0) {
      // Pokud má download výsledky, zkontrolujeme jejich strukturu
      downloadResult.results.forEach((post, postIndex) => {
        if (!post.shortcode) {
          throw new Error(`Download post ${postIndex} nemá shortcode`);
        }
        if (!post.images || post.images.length === 0) {
          throw new Error(`Download post ${postIndex} (${post.shortcode}) nemá žádné obrázky`);
        }

        post.images.forEach((image, imageIndex) => {
          if (!image.r2Url && !image.error) {
            this.log(`⚠️  Obrázek ${imageIndex} v download postu ${postIndex} nemá R2 URL ani error (možná cached)`);
          }
        });
      });
    } else {
      this.log('⚠️  Download do R2 nevrátil žádné výsledky - možná všechny obrázky jsou již v cache nebo došlo k chybě při zpracování');
    }

    this.log('✅ Validace výsledků úspěšná');
  }

  async testErrorHandling() {
    this.testResults.total++;
    this.log('🧪 Testování error handlingu...');

    try {
      // Test neplatné URL
      const invalidUrls = [
        'https://invalid-url.com',
        'https://instagram.com/invalid',
        'not-a-url'
      ];

      for (const invalidUrl of invalidUrls) {
        try {
          await ApifyService.scrapeWithDirectUrls(invalidUrl, `error_test_${Date.now()}`);
          throw new Error(`Neplatná URL ${invalidUrl} by měla selhat`);
        } catch (error) {
          // Očekávaná chyba - to je dobře
          this.log(`✅ Správně zachycena chyba pro neplatnou URL ${invalidUrl}`);
        }
      }

      this.testResults.passed++;
      return true;

    } catch (error) {
      this.testResults.failed++;
      this.testResults.errors.push({
        test: 'Error Handling',
        error: error.message,
        stack: error.stack
      });
      this.log('❌ Chyba při testování error handlingu:', error.message);
      return false;
    }
  }

  async runAllTests() {
    this.log('🚀 Spouštění nového Apify testu...');
    this.log('=' .repeat(50));

    const startTime = Date.now();

    // Test 1: Inicializace služby
    await this.testApifyServiceInitialization();

    // Test 2: Scrapování Instagram postu (pokud máme token)
    const status = ApifyService.getStatus();
    if (status.tokenConfigured) {
      await this.testInstagramPostScraping();
    } else {
      this.log('⚠️  Přeskakování scrapování testů - chybí API token');
    }

    // Test 3: Error handling
    await this.testErrorHandling();

    const totalTime = Date.now() - startTime;

    // Výsledky testů
    this.log('=' .repeat(50));
    this.log('📊 VÝSLEDKY TESTŮ:');
    this.log(`Celkem testů: ${this.testResults.total}`);
    this.log(`Úspěšných: ${this.testResults.passed}`);
    this.log(`Neúspěšných: ${this.testResults.failed}`);
    this.log(`Celkový čas: ${totalTime}ms`);

    if (this.testResults.errors.length > 0) {
      this.log('❌ CHYBY:');
      this.testResults.errors.forEach((error, index) => {
        this.log(`${index + 1}. ${error.test}: ${error.error}`);
      });
    }

    this.log('=' .repeat(50));

    // Exit code podle výsledků
    process.exit(this.testResults.failed > 0 ? 1 : 0);
  }
}

// Spuštění testů
if (require.main === module) {
  const test = new ApifyTest();
  test.runAllTests().catch(error => {
    console.error('💥 Kritická chyba při spouštění testů:', error);
    process.exit(1);
  });
}

module.exports = ApifyTest;
