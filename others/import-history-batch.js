const fs = require('fs');
const { execSync } = require('child_process');

const userId = '36fd8f15-a230-4a2f-a680-60fdb3e7d3b8';
const historyPath = '/Users/nykadamec/PROJECT/backend/src/data/36fd8f15-a230-4a2f-a680-60fdb3e7d3b8/history/history.json';
const BATCH_SIZE = 10; // Import po 10 záznamech

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function importBatch(batch, batchNumber, totalBatches) {
  console.log(`\n📦 Dávka ${batchNumber}/${totalBatches} (${batch.length} záznamů)...`);
  
  const sqlLines = [];
  
  for (const item of batch) {
    const searchedAt = item.searchedAt || item.addedAt || new Date().toISOString();
    const caption = (item.caption || (item.images && item.images[0] ? item.images[0].caption : '')).replace(/'/g, "''");
    const imagesJson = JSON.stringify(item.images).replace(/'/g, "''");
    
    sqlLines.push(`INSERT OR REPLACE INTO history (id, user_id, url, username, caption, images, searched_at) VALUES ('${item.id}', '${userId}', '${item.url}', '${item.username || 'Unknown'}', '${caption}', '${imagesJson}', '${searchedAt}');`);
  }

  const sqlFile = `./import-history-batch-${batchNumber}.sql`;
  fs.writeFileSync(sqlFile, sqlLines.join('\n'));
  
  try {
    const result = execSync(`npx wrangler d1 execute instascrapper --remote --file=${sqlFile}`, {
      encoding: 'utf8',
      stdio: 'pipe',
      timeout: 30000 // 30 sekund timeout
    });
    console.log(`✅ Dávka ${batchNumber} úspěšně importována`);
    
    // Smazat dočasný soubor
    if (fs.existsSync(sqlFile)) {
      fs.unlinkSync(sqlFile);
    }
    
    return true;
  } catch (error) {
    console.error(`❌ Chyba při importu dávky ${batchNumber}:`, error.message);
    
    // Smazat dočasný soubor i při chybě
    if (fs.existsSync(sqlFile)) {
      fs.unlinkSync(sqlFile);
    }
    
    return false;
  }
}

async function importHistory() {
  console.log('📥 Import historie do D1...\n');
  
  if (!fs.existsSync(historyPath)) {
    console.log('⚠️  Historie neexistuje na cestě:', historyPath);
    return;
  }

  const history = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
  console.log(`Našel jsem ${history.length} položek historie`);
  
  // Rozdělení na dávky
  const batches = [];
  for (let i = 0; i < history.length; i += BATCH_SIZE) {
    batches.push(history.slice(i, i + BATCH_SIZE));
  }
  
  console.log(`Rozděleno na ${batches.length} dávek po ${BATCH_SIZE} záznamech\n`);
  
  let successCount = 0;
  let failCount = 0;
  
  for (let i = 0; i < batches.length; i++) {
    const success = await importBatch(batches[i], i + 1, batches.length);
    
    if (success) {
      successCount++;
    } else {
      failCount++;
    }
    
    // Pauza mezi dávkami aby se nepřetížil server
    if (i < batches.length - 1) {
      await sleep(2000); // 2 sekundy pauza
    }
  }
  
  console.log('\n' + '═'.repeat(50));
  console.log(`\n✅ Úspěšně: ${successCount} dávek`);
  if (failCount > 0) {
    console.log(`❌ Selhalo: ${failCount} dávek`);
  }
}

async function main() {
  console.log('🚀 IMPORT HISTORIE DO CLOUDFLARE D1 (PO DÁVKÁCH)\n');
  console.log('═'.repeat(50));
  
  await importHistory();
  
  console.log('\n' + '═'.repeat(50));
  console.log('\n✨ IMPORT DOKONČEN!\n');
}

main().catch(console.error);
