const fs = require('fs');
const path = require('path');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { execSync } = require('child_process');

const userId = '36fd8f15-a230-4a2f-a680-60fdb3e7d3b8';
const historyPath = './backend/src/data/36fd8f15-a230-4a2f-a680-60fdb3e7d3b8/history/history.json';
const downloadPath = './backend/src/data/36fd8f15-a230-4a2f-a680-60fdb3e7d3b8/download';

// R2 klient
const r2Client = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.CLOUDFLARE_R2_ACCESS_KEY,
    secretAccessKey: process.env.CLOUDFLARE_R2_SECRET_KEY,
  },
});

async function importHistory() {
  console.log('📥 Import historie do D1...\n');
  
  if (!fs.existsSync(historyPath)) {
    console.log('⚠️  Historie neexistuje');
    return;
  }

  const history = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
  console.log(`Našel jsem ${history.length} položek historie\n`);

  // Vytvoříme dočasný SQL soubor
  const sqlLines = [];
  
  for (const item of history) {
    const searchedAt = item.searchedAt || item.addedAt || new Date().toISOString();
    const caption = (item.caption || (item.images && item.images[0] ? item.images[0].caption : '')).replace(/'/g, "''");
    const imagesJson = JSON.stringify(item.images).replace(/'/g, "''");
    
    sqlLines.push(`INSERT OR IGNORE INTO history (id, user_id, url, username, caption, images, searched_at) VALUES ('${item.id}', '${userId}', '${item.url}', '${item.username || 'Unknown'}', '${caption}', '${imagesJson}', '${searchedAt}');`);
  }

  // Uložíme SQL do souboru
  const sqlFile = './import-history.sql';
  fs.writeFileSync(sqlFile, sqlLines.join('\n'));
  
  console.log(`✅ Vytvořen SQL soubor s ${sqlLines.length} příkazy\n`);
  
  // Spustíme import přes wrangler
  try {
    console.log('🚀 Spouštím import do remote D1...');
    const result = execSync(`npx wrangler d1 execute instascrapper --remote --file=${sqlFile}`, {
      encoding: 'utf8',
      stdio: 'pipe'
    });
    console.log(result);
    console.log('✅ Historie úspěšně importována do D1!\n');
  } catch (error) {
    console.error('❌ Chyba při importu:', error.message);
  }
  
  // Smazat dočasný soubor
  fs.unlinkSync(sqlFile);
}

async function uploadImageToR2(localPath, r2Key) {
  const fileContent = fs.readFileSync(localPath);
  
  const command = new PutObjectCommand({
    Bucket: process.env.CLOUDFLARE_R2_BUCKET_NAME,
    Key: r2Key,
    Body: fileContent,
    ContentType: 'image/jpeg',
  });

  await r2Client.send(command);
}

async function importPhotos() {
  console.log('📸 Import fotek do R2...\n');
  
  if (!fs.existsSync(downloadPath)) {
    console.log('⚠️  Složka download neexistuje');
    return;
  }

  const folders = fs.readdirSync(downloadPath);
  console.log(`Našel jsem ${folders.length} složek s fotkami\n`);
  
  let uploadedCount = 0;
  let errorCount = 0;

  for (const folder of folders) {
    const folderPath = path.join(downloadPath, folder);
    
    if (!fs.statSync(folderPath).isDirectory()) continue;
    
    const files = fs.readdirSync(folderPath);
    
    for (const file of files) {
      if (!file.endsWith('.jpg') && !file.endsWith('.jpeg') && !file.endsWith('.png')) continue;
      
      const localFilePath = path.join(folderPath, file);
      const r2Key = `${userId}/${folder}/${file}`;
      
      try {
        await uploadImageToR2(localFilePath, r2Key);
        uploadedCount++;
        process.stdout.write(`\r📤 Nahráno: ${uploadedCount} fotek...`);
      } catch (error) {
        errorCount++;
        console.error(`\n❌ Chyba při nahrávání ${r2Key}:`, error.message);
      }
    }
  }
  
  console.log(`\n\n✅ Upload dokončen: ${uploadedCount} fotek úspěšně nahráno`);
  if (errorCount > 0) {
    console.log(`⚠️  Chyby: ${errorCount}`);
  }
}

async function main() {
  console.log('🚀 ZAČÁTEK IMPORTU DO CLOUDFLARE\n');
  console.log('═'.repeat(50) + '\n');
  
  // Kontrola environment proměnných
  if (!process.env.CLOUDFLARE_ACCOUNT_ID || !process.env.CLOUDFLARE_R2_ACCESS_KEY) {
    console.error('❌ Chybí environment proměnné!');
    console.error('Ujistěte se, že máte nastaveny:');
    console.error('- CLOUDFLARE_ACCOUNT_ID');
    console.error('- CLOUDFLARE_R2_ACCESS_KEY');
    console.error('- CLOUDFLARE_R2_SECRET_KEY');
    console.error('- CLOUDFLARE_R2_BUCKET_NAME');
    process.exit(1);
  }
  
  // Import historie
  await importHistory();
  
  console.log('═'.repeat(50) + '\n');
  
  // Import fotek
  await importPhotos();
  
  console.log('\n' + '═'.repeat(50));
  console.log('\n✨ IMPORT DOKONČEN!\n');
}

main().catch(console.error);
