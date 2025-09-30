const cloudflareUtils = require('../backend/src/utils/cloudflare');
const r2Utils = require('../backend/src/utils/r2Utils');
const logger = require('../backend/src/utils/logger');

async function testR2Connection() {
  console.log('=================================');
  console.log('Test Cloudflare R2 Připojení');
  console.log('=================================\n');

  try {
    console.log('1. Kontrola R2 klienta...');
    if (!cloudflareUtils.hasR2Client()) {
      throw new Error('R2 klient není inicializován');
    }
    console.log('✓ R2 klient je inicializován\n');

    console.log('2. Kontrola environment proměnných...');
    const requiredEnvVars = [
      'CLOUDFLARE_ACCOUNT_ID',
      'CLOUDFLARE_R2_ACCESS_KEY',
      'CLOUDFLARE_R2_SECRET_KEY',
      'CLOUDFLARE_R2_BUCKET_NAME'
    ];

    for (const envVar of requiredEnvVars) {
      if (!process.env[envVar]) {
        throw new Error(`Chybí environment proměnná: ${envVar}`);
      }
      console.log(`✓ ${envVar}: ${process.env[envVar].substring(0, 10)}...`);
    }
    console.log('');

    console.log('3. Test generování R2 URL...');
    const testUserId = 'test-user-123';
    const testPostCode = 'ABC123xyz';
    const testImageIndex = 0;

    const r2Key = cloudflareUtils.generateR2ImageKey(testUserId, testPostCode, testImageIndex);
    const r2Url = cloudflareUtils.generateR2ImageUrl(testUserId, testPostCode, testImageIndex);

    console.log(`✓ R2 Key: ${r2Key}`);
    console.log(`✓ R2 URL: ${r2Url}`);
    console.log('');

    console.log('4. Test uploadu testovacího obrázku...');
    const testImageBuffer = Buffer.from('test-image-data');
    const testKey = `test/${Date.now()}.jpg`;
    
    try {
      await r2Utils.uploadImage(testImageBuffer, testKey, {
        contentType: 'image/jpeg',
        metadata: { test: 'true' }
      });
      console.log(`✓ Testovací obrázek nahrán: ${testKey}\n`);

      console.log('5. Test kontroly existence obrázku...');
      const exists = await r2Utils.imageExists(testKey);
      if (exists) {
        console.log('✓ Obrázek existuje v R2\n');
      } else {
        throw new Error('Obrázek nebyl nalezen v R2');
      }

      console.log('6. Test downloadu obrázku...');
      const downloadedBuffer = await r2Utils.downloadImage(testKey);
      if (downloadedBuffer && downloadedBuffer.length > 0) {
        console.log(`✓ Obrázek stažen (${downloadedBuffer.length} bytes)\n`);
      } else {
        throw new Error('Stažený buffer je prázdný');
      }

      console.log('7. Úklid - mazání testovacího obrázku...');
      await r2Utils.deleteImage(testKey);
      console.log(`✓ Testovací obrázek smazán\n`);

    } catch (uploadError) {
      console.error('✗ Chyba při operaci s R2:', uploadError.message);
      throw uploadError;
    }

    console.log('=================================');
    console.log('✓ VŠECHNY TESTY ÚSPĚŠNÉ');
    console.log('=================================');
    console.log('\nR2 storage je správně nakonfigurován a funkční!');
    
  } catch (error) {
    console.error('\n=================================');
    console.error('✗ TEST SELHAL');
    console.error('=================================');
    console.error('Chyba:', error.message);
    console.error('\nProsím zkontrolujte:');
    console.error('1. Environment proměnné v .env.local');
    console.error('2. R2 bucket existuje v Cloudflare');
    console.error('3. API klíče mají správná oprávnění');
    process.exit(1);
  }
}

if (require.main === module) {
  testR2Connection();
}

module.exports = { testR2Connection };

