// Testy pro HistoryManager (frontend)
// Spusť: node tests/test-history-manager.js

class MockHistoryManager {
  constructor() {
    this.historyItems = [];
    this.maxHistoryItems = 1000;
  }

  addHistoryItem(postData) {
    const item = { id: Date.now().toString(), ...postData, timestamp: Date.now() };
    this.historyItems.unshift(item);
    if (this.historyItems.length > this.maxHistoryItems) {
      this.historyItems = this.historyItems.slice(0, this.maxHistoryItems);
    }
    return item;
  }

  removeHistoryItem(itemId) {
    const before = this.historyItems.length;
    this.historyItems = this.historyItems.filter(item => item.id !== itemId);
    return this.historyItems.length < before;
  }

  clearHistory() {
    this.historyItems = [];
    return true;
  }
}

console.log('Testování HistoryManager...');

// Test 1: Přidání položky do historie
console.log('\n1. Test přidání položky:');
const mockManager = new MockHistoryManager();
const mockPost = { url: 'https://instagram.com/p/test', username: 'testuser', images: [{ r2Url: 'test.jpg' }] };
const added = mockManager.addHistoryItem(mockPost);
if (added.id && mockManager.historyItems[0].url === mockPost.url) {
  console.log('✅ Přidání úspěšné');
} else {
  console.log('❌ Přidání selhalo');
}

// Test 2: Odstranění položky
console.log('\n2. Test odstranění položky:');
const itemId = added.id;
const removed = mockManager.removeHistoryItem(itemId);
if (removed && mockManager.historyItems.length === 0) {
  console.log('✅ Odstranění úspěšné');
} else {
  console.log('❌ Odstranění selhalo');
}

// Test 3: Vyčištění celé historie
console.log('\n3. Test vyčištění historie:');
mockManager.addHistoryItem(mockPost); // Přidej zpět
const cleared = mockManager.clearHistory();
if (cleared && mockManager.historyItems.length === 0) {
  console.log('✅ Vyčištění úspěšné');
} else {
  console.log('❌ Vyčištění selhalo');
}

// Test 4: Limit historie (při dosažení max)
console.log('\n4. Test limitu historie:');
mockManager.maxHistoryItems = 2;
mockManager.addHistoryItem({ url: 'item1' });
mockManager.addHistoryItem({ url: 'item2' });
mockManager.addHistoryItem({ url: 'item3' });
if (mockManager.historyItems.length === 2 && mockManager.historyItems[0].url === 'item3') {
  console.log('✅ Limit historie funguje (FIFO)');
} else {
  console.log('❌ Limit selhal');
}

console.log('\nHistoryManager testy dokončeny.');
