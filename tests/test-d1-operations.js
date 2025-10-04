// Testy pro D1 databázové operace
// Spusť: node tests/test-d1-operations.js
// Vyžaduje wrangler nainstalovaný

const { execSync } = require('child_process');

console.log('Testování D1 operací...');

// Test 1: Získání počtu řádků v history tabulce
console.log('\n1. Test počtu položek v history:');
try {
  const countResult = execSync('wrangler d1 execute instascrapper --remote --command="SELECT COUNT(*) as count FROM history" --json', { encoding: 'utf8' });
  const data = JSON.parse(countResult);
  const count = data.results[0].results[0].count;
  console.log(`✅ History má ${count} položek`);
} catch (error) {
  console.log('❌ Chyba při počítání history:', error.message);
}

// Test 2: Vložení testovacího záznamu do users (pokud neexistuje)
console.log('\n2. Test vložení do users:');
const testUser = { id: 'test-user-123', username: 'testuser', email: 'test@example.com', password_hash: 'hashed' };
try {
  const insertCmd = `INSERT OR IGNORE INTO users (id, username, email, password_hash) VALUES ('${testUser.id}', '${testUser.username}', '${testUser.email}', '${testUser.password_hash}')`;
  execSync(`wrangler d1 execute instascrapper --remote --command="${insertCmd}"`, { encoding: 'utf8' });
  console.log('✅ Testovací user vložen');

  // Ověření
  const selectCmd = `SELECT id FROM users WHERE id='${testUser.id}'`;
  const verify = execSync(`wrangler d1 execute instascrapper --remote --command="${selectCmd}" --json`, { encoding: 'utf8' });
  const verifyData = JSON.parse(verify);
  if (verifyData.results[0].results.length > 0) {
    console.log('✅ Ověření vložení úspěšné');
  } else {
    console.log('❌ Ověření selhalo');
  }
} catch (error) {
  console.log('❌ Chyba při vložení do users:', error.message);
}

// Test 3: Update user_settings
console.log('\n3. Test update user_settings:');
try {
  const updateCmd = `UPDATE user_settings SET theme='light' WHERE user_id='${testUser.id}'`;
  execSync(`wrangler d1 execute instascrapper --remote --command="${updateCmd}"`, { encoding: 'utf8' });
  console.log('✅ Update user_settings úspěšný');

  // Ověření
  const verifyUpdate = execSync(`wrangler d1 execute instascrapper --remote --command="SELECT theme FROM user_settings WHERE user_id='${testUser.id}'" --json`, { encoding: 'utf8' });
  const updateData = JSON.parse(verifyUpdate);
  if (updateData.results[0].results[0]?.theme === 'light') {
    console.log('✅ Ověření updatu úspěšné');
  } else {
    console.log('❌ Ověření updatu selhalo');
  }
} catch (error) {
  console.log('❌ Chyba při updatu user_settings:', error.message);
}

// Test 4: Smazání testovacího záznamu
console.log('\n4. Test smazání testovacího záznamu:');
try {
  const deleteCmd = `DELETE FROM users WHERE id='${testUser.id}'`;
  execSync(`wrangler d1 execute instascrapper --remote --command="${deleteCmd}"`, { encoding: 'utf8' });
  const verifyDelete = execSync(`wrangler d1 execute instascrapper --remote --command="SELECT id FROM users WHERE id='${testUser.id}'" --json`, { encoding: 'utf8' });
  const deleteData = JSON.parse(verifyDelete);
  if (deleteData.results[0].results.length === 0) {
    console.log('✅ Smazání úspěšné');
  } else {
    console.log('❌ Smazání selhalo');
  }
} catch (error) {
  console.log('❌ Chyba při smazání:', error.message);
}

console.log('\nD1 operace testy dokončeny.');
