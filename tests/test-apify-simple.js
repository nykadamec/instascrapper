const axios = require('axios');

// Jednoduchý test pro zjištění formátu Apify odpovědi
async function testApifySimple() {
    console.log('🔍 Testing Apify response format (simple version)...');
    
    const testUrl = 'https://www.instagram.com/p/C_LaZqht7H2/';
    
    try {
        console.log('📡 Sending request to Apify scrape endpoint...');
        const response = await fetch('http://localhost:3000/api/apify-scrape', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ url: testUrl })
        });
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        console.log('✅ Received response from server');
        
        if (!data.success) {
            console.error('❌ Server returned error:', data.error);
            return;
        }
        
        console.log(`📊 Results count: ${data.data.results.length}`);
        
        // Zobrazit první výsledek pro analýzu
        if (data.data.results.length > 0) {
            const firstResult = data.data.results[0];
            console.log('\n--- First Result Analysis ---');
            console.log('Complete object:', JSON.stringify(firstResult, null, 2));
            
            // Kontrola všech možných URL vlastností
            console.log('\nURL Properties Check:');
            console.log('- url:', firstResult.url);
            console.log('- displayUrl:', firstResult.displayUrl);
            console.log('- imageUrl:', firstResult.imageUrl);
            console.log('- videoUrl:', firstResult.videoUrl);
            console.log('- type:', firstResult.type);
            console.log('- isMain:', firstResult.isMain);
            console.log('- childPosts:', firstResult.childPosts ? firstResult.childPosts.length : 0);
            
            // Test konkrétních URL pro base64 konverzi
            const testUrls = [];
            
            // Hlavní URL
            if (firstResult.url || firstResult.displayUrl) {
                testUrls.push(firstResult.url || firstResult.displayUrl);
            }
            
            // Child posts URL
            if (firstResult.childPosts && firstResult.childPosts.length > 0) {
                firstResult.childPosts.forEach((child, index) => {
                    if (child.url || child.displayUrl) {
                        testUrls.push(child.url || child.displayUrl);
                    }
                });
            }
            
            console.log(`\n🔍 Found ${testUrls.length} URLs for base64 testing:`);
            testUrls.forEach((url, index) => {
                console.log(`${index + 1}. ${url ? url.substring(0, 80) + '...' : 'NO URL'}`);
            });
            
            // Test base64 konverze
            if (testUrls.length > 0) {
                console.log('\n🧪 Testing base64 conversion...');
                try {
                    const batchResponse = await fetch('http://localhost:3000/api/batch-data-url', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({ urls: testUrls })
                    });
                    
                    const batchData = await batchResponse.json();
                    console.log('Base64 conversion result:', {
                        success: batchData.success,
                        total: batchData.stats?.total,
                        successful: batchData.stats?.successful,
                        failed: batchData.stats?.failed
                    });
                    
                    if (batchData.success && batchData.results) {
                        batchData.results.forEach((result, index) => {
                            if (result.success) {
                                console.log(`✅ URL ${index + 1}: Base64 conversion successful (${result.dataUrl?.length || 0} chars)`);
                            } else {
                                console.log(`❌ URL ${index + 1}: Failed - ${result.error}`);
                            }
                        });
                    }
                } catch (error) {
                    console.error('Base64 conversion error:', error.message);
                }
            }
        } else {
            console.log('No results found from Apify');
        }
        
        console.log('\n🎯 SIMPLE APIFY TEST COMPLETE!');
        
    } catch (error) {
        console.error('\n💥 SIMPLE APIFY TEST FAILED!');
        console.error('❌ Error:', error.message);
        console.error('Stack:', error.stack);
    }
}

// Spustit test
testApifySimple().then(() => {
    console.log('Test completed');
}).catch(err => {
    console.error('Test failed:', err);
});