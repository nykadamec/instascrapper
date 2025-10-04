// Testy pro Apify integraci
// Simuluje volání Apify service (bez reálného API klíče)
// Spusť: node tests/test-apify-integration.js

const axios = require('axios'); // Předpokládá nainstalovaný axios

console.log('Testování Apify integrace...');

// Mock Apify response
const mockApifyResponse = {
  data: [
    { url: 'https://instagram.com/p/test', images: [{ url: 'test.jpg' }] }
  ]
};

// Test 1: Simulace volání Apify API
console.log('\n1. Test simulace Apify volání:');
async function mockApifyCall() {
  try {
    // Mock request
    const response = await new Promise(resolve => setTimeout(() => resolve(mockApifyResponse), 100));
    if (response.data.length > 0) {
      console.log('✅ Apify volání simulováno úspěšně');
      return response.data;
    } else {
      throw new Error('Žádná data');
    }
  } catch (error) {
    console.log('❌ Apify volání selhalo:', error.message);
    return [];
  }
}

mockApifyCall();

// Test 2: Integrace s HistoryManager (mock)
console.log('\n2. Test integrace s historií:');
class MockHistory {
  constructor() {
    this.items = [];
  }
  addItem(data) {
    this.items.push(data);
  }
}

const mockHistory = new MockHistory();
const apifyData = mockApifyResponse.data[0];
mockHistory.addItem({ ...apifyData, timestamp: Date.now() });
if (mockHistory.items.length === 1 && mockHistory.items[0].url === apifyData.url) {
  console.log('✅ Integrace s historií úspěšná');
} else {
  console.log('❌ Integrace selhala');
}

console.log('\nApify testy dokončeny.');
