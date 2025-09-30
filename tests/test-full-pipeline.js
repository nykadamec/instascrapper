const axios = require('axios');

// Test celého pipeline: Apify scraping -> base64 konverze
async function testFullPipeline() {
    console.log('🚀 Testing full pipeline: Apify scraping + base64 conversion');
    
    const testUrl = 'https://www.instagram.com/p/C_LaZqht7H2/'; // Testovací Instagram URL
    
    try {
        // Krok 1: Apify scraping
        console.log('\n📋 Step 1: Apify scraping...');
        const scrapeResponse = await fetch('http://localhost:3000/api/apify-scrape', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                directUrls: [testUrl],
                resultsType: 'posts',
                resultsLimit: 200,
                searchType: 'hashtag',
                searchLimit: 1,
                addParentData: false
            })
        });
        
        const scrapeData = await scrapeResponse.json();
        
        if (!scrapeData.success) {
            throw new Error(`Apify scraping failed: ${scrapeData.error}`);
        }
        
        console.log('✅ Apify scraping successful!');
        console.log(`📊 Found ${scrapeData.data.results.length} media items`);
        console.log(`📊 Run ID: ${scrapeData.data.runId}`);
        
        // Krok 2: Extrakce image URLs
        console.log('\n📋 Step 2: Extracting image URLs...');
        const imageUrls = [];
        
        scrapeData.data.results.forEach((result, index) => {
            if (result.type === 'image' && result.url) {
                imageUrls.push(result.url);
                console.log(`  - Found image ${index + 1}: ${result.url.substring(0, 80)}...`);
            }
            
            if (result.childPosts && result.childPosts.length > 0) {
                result.childPosts.forEach((child, childIndex) => {
                    if (child.type === 'image' && child.url) {
                        imageUrls.push(child.url);
                        console.log(`  - Found child image ${childIndex + 1}: ${child.url.substring(0, 80)}...`);
                    }
                });
            }
        });
        
        console.log(`✅ Extracted ${imageUrls.length} image URLs`);
        
        if (imageUrls.length === 0) {
            throw new Error('No image URLs found in scraping results');
        }
        
        // Krok 3: Batch base64 konverze
        console.log('\n📋 Step 3: Batch base64 conversion...');
        const batchResponse = await fetch('http://localhost:3000/api/batch-data-url', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ urls: imageUrls })
        });
        
        const batchData = await batchResponse.json();
        
        if (!batchData.success) {
            throw new Error(`Batch conversion failed: ${batchData.error}`);
        }
        
        console.log('✅ Batch conversion successful!');
        console.log(`📊 Total images: ${batchData.stats.total}`);
        console.log(`📊 Successful: ${batchData.stats.successful}`);
        console.log(`📊 Failed: ${batchData.stats.failed}`);
        console.log(`📊 Proxy fallbacks: ${batchData.stats.proxyFallbacks}`);
        
        // Krok 4: Validace výsledků
        console.log('\n📋 Step 4: Validating results...');
        let validBase64Count = 0;
        let proxyFallbackCount = 0;
        
        batchData.results.forEach((result, index) => {
            if (result.success) {
                if (result.dataUrl && result.dataUrl.startsWith('data:')) {
                    validBase64Count++;
                    console.log(`  - Image ${index + 1}: ✅ Base64 (${result.dataUrl.length} chars)`);
                } else if (result.proxyUrl) {
                    proxyFallbackCount++;
                    console.log(`  - Image ${index + 1}: 🔄 Proxy fallback`);
                } else {
                    console.log(`  - Image ${index + 1}: ⚠️ Unknown success format`);
                }
            } else {
                console.log(`  - Image ${index + 1}: ❌ Failed - ${result.error}`);
            }
        });
        
        console.log(`✅ Validation complete: ${validBase64Count} base64, ${proxyFallbackCount} proxy fallbacks`);
        
        // Krok 5: Test konverze s proxy fallback
        if (proxyFallbackCount > 0) {
            console.log('\n📋 Step 5: Testing proxy fallback...');
            const proxyResult = batchData.results.find(r => r.proxyUrl);
            if (proxyResult) {
                console.log(`🔄 Testing proxy URL: ${proxyResult.proxyUrl}`);
                // Zde bychom mohli otestovat proxy endpoint
                console.log('✅ Proxy fallback available (test manually)');
            }
        }
        
        console.log('\n🎯 FULL PIPELINE TEST COMPLETE!');
        console.log('📊 Summary:');
        console.log(`  - Apify scraping: ✅ SUCCESS`);
        console.log(`  - Image extraction: ✅ ${imageUrls.length} images found`);
        console.log(`  - Base64 conversion: ✅ ${validBase64Count} direct, ${proxyFallbackCount} proxy`);
        console.log(`  - Overall success rate: ${Math.round((validBase64Count + proxyFallbackCount) / imageUrls.length * 100)}%`);
        
        return true;
        
    } catch (error) {
        console.error('\n💥 FULL PIPELINE TEST FAILED!');
        console.error('❌ Error:', error.message);
        if (error.stack) {
            console.error('Stack:', error.stack);
        }
        return false;
    }
}

// Spustit test
testFullPipeline().then(success => {
    process.exit(success ? 0 : 1);
});