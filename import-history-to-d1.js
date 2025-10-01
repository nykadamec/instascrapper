const fs = require('fs');
const { execSync } = require('child_process');

const userId = '36fd8f15-a230-4a2f-a680-60fdb3e7d3b8';
const historyPath = '/Users/nykadamec/PROJECT/backend/src/data/36fd8f15-a230-4a2f-a680-60fdb3e7d3b8/history/history.json';

async function importHistory() {
  console.log('📥 Import historie do D1...\n');
  
  if (!fs.existsSync(historyPath)) {
    console.log('⚠️  Historie neexistuje na cestě:', historyPath);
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
    
    sqlLines.push(`INSERT OR REPLACE INTO history (id, user_id, url, username, caption, images, searched_at) VALUES ('${item.id}', '${userId}', '${item.url}', '${item.username || 'Unknown'}', '${caption}', '${imagesJson}', '${searchedAt}');`);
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
    if (error.stdout) console.log('Output:', error.stdout);
    if (error.stderr) console.error('Error:', error.stderr);
  }
  
  // Smazat dočasný soubor
  if (fs.existsSync(sqlFile)) {
    fs.unlinkSync(sqlFile);
    console.log('🗑️  Dočasný SQL soubor smazán');
  }
}

async function main() {
  console.log('🚀 IMPORT HISTORIE DO CLOUDFLARE D1\n');
  console.log('═'.repeat(50) + '\n');
  
  await importHistory();
  
  console.log('\n' + '═'.repeat(50));
  console.log('\n✨ IMPORT DOKONČEN!\n');
}

main().catch(console.error);
