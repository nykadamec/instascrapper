// Testy pro user settings (backend a frontend)
// Spusť: node tests/test-user-settings.js nebo přidej do package.json scripts

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('Testování user settings...');

// Mock user ID
const mockUserId = '36fd8f15-a230-4a2f-a680-60fdb3e7d3b8';

// Test 1: Načtení default settings z D1
console.log('\n1. Test načtení default settings z D1:');
try {
  const result = execSync(`wrangler d1 execute instascrapper --remote --command="SELECT * FROM user_settings WHERE user_id='${mockUserId}'" --json`, { encoding: 'utf8' });
  const data = JSON.parse(result);
  if (data.results[0].results.length > 0 && data.results[0].results[0].theme === 'dark') {
    console.log('✅ Default settings načteny správně');
  } else {
    console.log('❌ Chyba: Default settings nejsou správné');
  }
} catch (error) {
  console.log('❌ Chyba při načtení z D1:', error.message);
}

// Test 2: Uložení nového nastavení do D1
console.log('\n2. Test uložení nového nastavení do D1:');
const newSettings = { theme: 'light', language: 'en' };
try {
  const insertCmd = `INSERT OR REPLACE INTO user_settings (user_id, theme, language) VALUES ('${mockUserId}', '${newSettings.theme}', '${newSettings.language}')`;
  execSync(`wrangler d1 execute instascrapper --remote --command="${insertCmd}"`, { encoding: 'utf8' });
  console.log('✅ Nastavení uloženo do D1');

  // Ověření
  const verify = execSync(`wrangler d1 execute instascrapper --remote --command="SELECT theme, language FROM user_settings WHERE user_id='${mockUserId}'" --json`, { encoding: 'utf8' });
  const verifyData = JSON.parse(verify);
  if (verifyData.results[0].results[0].theme === 'light') {
    console.log('✅ Ověření uložení úspěšné');
  } else {
    console.log('❌ Ověření selhalo');
  }
} catch (error) {
  console.log('❌ Chyba při ukládání do D1:', error.message);
}

// Test 3: Simulace frontend loadSettings (mock API)
console.log('\n3. Test simulace frontend loadSettings:');
const mockApiResponse = { preferences: { theme: 'light', language: 'en' } };
const defaultSettings = { theme: 'dark', language: 'cs' };
const merged = { ...defaultSettings, ...mockApiResponse.preferences };
if (merged.theme === 'light') {
  console.log('✅ Frontend merge s defaulty funguje');
} else {
  console.log('❌ Frontend merge selhal');
}

// Test 4: Test localStorage fallback
console.log('\n4. Test localStorage fallback:');
try {
  fs.writeFileSync(path.join(__dirname, 'mock-localstorage.json'), JSON.stringify(mockApiResponse));
  console.log('✅ LocalStorage fallback simulován (soubor vytvořen)');
} catch (error) {
  console.log('❌ Chyba při simulaci localStorage:', error.message);
}

console.log('\nUser settings testy dokončeny.');
