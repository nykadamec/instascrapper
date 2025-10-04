// Test script pro smart history loading systém
// Spusť v browser konzoli: copy(require('fs').readFileSync('test-smart-history.js', 'utf8'))

console.log('=== Test Smart History Loading System ===');

// Simulace HistoryManager funkcí pro testování
const testSmartLoading = {
  cacheValidityDuration: 30 * 60 * 1000, // 30 minut
  lastCacheCheck: null,
  historyItems: [],
  loadHistoryLogs: [],

  // Test metody
  logAction(action, message, level = 'info') {
    const logEntry = {
      timestamp: new Date().toISOString(),
      action,
      message,
      level
    };
    this.loadHistoryLogs.push(logEntry);
    console[level === 'error' ? 'error' : 'log'](`[TEST:${action}] ${message}`);
  },

  isCacheValid() {
    if (!this.lastCacheCheck || this.historyItems.length === 0) {
      this.logAction('CACHE_CHECK', 'Cache invalid: no timestamp or empty history');
      return false;
    }

    const now = Date.now();
    const timeSinceLastCheck = now - this.lastCacheCheck;
    const isValid = timeSinceLastCheck < this.cacheValidityDuration;

    this.logAction('CACHE_CHECK', `Cache ${isValid ? 'valid' : 'invalid'}: ${Math.round(timeSinceLastCheck / 1000 / 60)} minutes since last check`);

    return isValid;
  },

  saveCacheTimestamp() {
    const timestamp = Date.now();
    this.lastCacheCheck = timestamp;
    // Simulace localStorage
    console.log(`[TEST:CACHE_SAVE] Saved cache timestamp: ${new Date(timestamp).toLocaleString()}`);
  },

  loadHistorySmart(force = false) {
    this.logAction('LOAD_START', `Smart loading started${force ? ' (forced)' : ''}`);

    // Check if we should use cache
    if (!force && this.isCacheValid() && this.historyItems.length > 0) {
      this.logAction('LOAD_SKIP', 'Using valid cache, skipping load');
      return true;
    }

    // Simulace načítání
    this.logAction('LOAD_SIMULATION', 'Simulating history load...');

    // Simulace úspěšného načtení
    setTimeout(() => {
      this.historyItems = [
        { id: '1', url: 'https://instagram.com/p/test1', username: 'testuser1' },
        { id: '2', url: 'https://instagram.com/p/test2', username: 'testuser2' }
      ];
      this.saveCacheTimestamp();
      this.logAction('LOAD_SUCCESS', `History loaded successfully (${this.historyItems.length} items)`);
    }, 100);

    return true;
  },

  getDebugInfo() {
    return {
      cacheValid: this.isCacheValid(),
      lastCacheCheck: this.lastCacheCheck ? new Date(this.lastCacheCheck).toLocaleString() : null,
      cacheAgeMinutes: this.lastCacheCheck ? Math.round((Date.now() - this.lastCacheCheck) / 1000 / 60) : null,
      validityDurationMinutes: Math.round(this.cacheValidityDuration / 1000 / 60),
      itemCount: this.historyItems.length,
      recentLogs: this.loadHistoryLogs.slice(-3)
    };
  }
};

// Test scénáře
console.log('\n--- Test 1: První načtení (cache prázdný) ---');
testSmartLoading.loadHistorySmart();

setTimeout(() => {
  console.log('\n--- Test 2: Opětovné načtení (cache platný) ---');
  testSmartLoading.loadHistorySmart();

  setTimeout(() => {
    console.log('\n--- Test 3: Vynucené načtení ---');
    testSmartLoading.loadHistorySmart(true);

    setTimeout(() => {
      console.log('\n--- Test 4: Simulace expirace cache ---');
      // Simulace uplynutí 31 minut
      testSmartLoading.lastCacheCheck = Date.now() - (31 * 60 * 1000);
      testSmartLoading.loadHistorySmart();

      setTimeout(() => {
        console.log('\n--- Debug Info ---');
        console.log(JSON.stringify(testSmartLoading.getDebugInfo(), null, 2));

        console.log('\n=== Test dokončen ===');
      }, 200);
    }, 200);
  }, 200);
}, 200);

