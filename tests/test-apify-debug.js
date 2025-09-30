const axios = require('axios');

// Test pro zjištění, co přesně Apify vrací
async function testApifyDebug() {
    console.log('🔍 Testing Apify response format...');
    
    const testUrl = 'https://www.instagram.com/p/C_LaZqht7H2/'; // Testovací Instagram URL
    
    try {
        // Test Apify scraping
        console.log('\n📋 Step 1: Apify scraping...');
        const response = await fetch('http://localhost:3000/api/apify-scrape', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ url: testUrl })
        });
        
        const data = await response.json();
        
        if (!data.success) {
            throw new Error(`Apify scraping failed: ${data.error}`);
        }
        
        console.log('✅ Apify scraping successful!');
        console.log(`📊 Found ${data.data.results.length} media items`);
        console.log(`📊 Run ID: ${data.data.runId}`);
        
        // Detailní analýza výsledků
        console.log('\n📋 Step 2: Analyzing results format...');
        
        data.data.results.forEach((result, index) => {
            console.log(`\n--- Result ${index + 1} ---`);
            console.log('Full result object:', JSON.stringify(result, null, 2));
            
            // Kontrola všech možných vlastností
            console.log('\nProperty analysis:');
            console.log('- type:', result.type);
            console.log('- url:', result.url);
            console.log('- displayUrl:', result.displayUrl);
            console.log('- isMain:', result.isMain);
            console.log('- childPosts:', result.childPosts);
            console.log('- caption:', result.caption);
            console.log('- shortcode:', result.shortcode);
            
            // Kontrola child posts
            if (result.childPosts && result.childPosts.length > 0) {
                console.log('\nChild posts analysis:');
                result.childPosts.forEach((child, childIndex) => {
                    console.log(`  Child ${childIndex + 1}:`, {
                        type: child.type,
                        url: child.url,
                        displayUrl: child.displayUrl,
                        isMain: child.isMain
                    });
                });
            }
        });
        
        // Extrakce všech možných URL
        console.log('\n📋 Step 3: Extracting all possible URLs...');
        const allUrls = [];
        
        data.data.results.forEach((result, index) => {
            // Hlavní URL z různých vlastností
            const mainUrl = result.url || result.displayUrl || result.imageUrl || result.videoUrl;
            if (mainUrl) {
                allUrls.push({
                    source: `result[${index}]`,
                    url: mainUrl,
                    type: result.type || 'unknown'
                });
            }
            
            // Child posts URL
            if (result.childPosts && result.childPosts.length > 0) {
                result.childPosts.forEach((child, childIndex) => {
                    const childUrl = child.url || child.displayUrl || child.imageUrl || child.videoUrl;
                    if (childUrl) {
                        allUrls.push({
                            source: `result[${index}].childPosts[${childIndex}]`,
                            url: childUrl,
                            type: child.type || 'unknown'
                        });
                    }
                });
            }
        });
        
        console.log(`\n✅ Found ${allUrls.length} total URLs:`);
        allUrls.forEach((item, index) => {
            console.log(`${index + 1}. [${item.source}] ${item.type}: ${item.url ? item.url.substring(0, 80) + '...' : 'NO URL'}`);
        });
        
        // Test konverze na base64
        if (allUrls.length > 0) {
            console.log('\n📋 Step 4: Testing base64 conversion...');
            const imageUrls = allUrls.filter(item => 
                item.type === 'image' || 
                item.url.includes('.jpg') || 
                item.url.includes('.png') || 
                item.url.includes('.webp')
            ).map(item => item.url);
            
            console.log(`Found ${imageUrls.length} image URLs for base64 conversion`);
            
            if (imageUrls.length > 0) {
                const batchResponse = await fetch('http://localhost:3000/api/batch-data-url', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ urls: imageUrls })
                });
                
                const batchData = await batchResponse.json();
                console.log('Base64 conversion result:', batchData);
            } else {
                console.log('No image URLs found for base64 conversion');
            }
        }
        
        console.log('\n🎯 APIFY DEBUG COMPLETE!');
        
    } catch (error) {
        console.error('\n💥 APIFY DEBUG FAILED!');
        console.error('❌ Error:', error.message);
        if (error.stack) {
            console.error('Stack:', error.stack);
        }
    }
}

// Spustit test
testApifyDebug();