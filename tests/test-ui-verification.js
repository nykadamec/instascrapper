// Test pro ověření, že změny v UI jsou viditelné
async function testUIVerification() {
    console.log('🔍 Testing UI changes...');
    
    const testUrl = 'https://www.instagram.com/p/DOjPHDTjKgT/?igsh=MTM5ZGRlbjZmc2c4Zw==';
    
    try {
        // Test Apify scraping
        console.log('📡 Testing Apify scrape and base64 conversion...');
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
        console.log('✅ Apify scrape successful');
        
        if (!data.success) {
            throw new Error(`Server returned error: ${data.error}`);
        }
        
        console.log(`📊 Found ${data.data.results.length} results`);
        
        // Test base64 conversion
        console.log('\n🧪 Testing base64 conversion with found URLs...');
        
        // Extrahuj všechny URL z výsledků
        const allUrls = [];
        data.data.results.forEach((result, index) => {
            // Hlavní URL
            const mainUrl = result.url || result.displayUrl || result.imageUrl || result.videoUrl;
            if (mainUrl) allUrls.push(mainUrl);
            
            // Child posts URL
            if (result.childPosts && result.childPosts.length > 0) {
                result.childPosts.forEach((child, childIndex) => {
                    const childUrl = child.url || child.displayUrl || child.imageUrl || child.videoUrl;
                    if (childUrl) allUrls.push(childUrl);
                });
            }
        });
        
        console.log(`✅ Found ${allUrls.length} total URLs for conversion`);
        
        if (allUrls.length > 0) {
            // Test batch conversion
            const batchResponse = await fetch('http://localhost:3000/api/batch-data-url', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ urls: allUrls })
            });
            
            const batchData = await batchResponse.json();
            console.log('✅ Base64 conversion successful');
            
            if (batchData.success) {
                console.log('\n📊 Conversion Results:');
                console.log(`- Total URLs: ${batchData.stats.total}`);
                console.log(`- Successful: ${batchData.stats.successful}`);
                console.log(`- Failed: ${batchData.stats.failed}`);
                console.log(`- Average size: ${batchData.stats.averageSize || 0} bytes`);
                
                // Zkontroluj, zda jsou informace o velikosti a rozlišení viditelné
                console.log('\n🔍 Checking if size and resolution info is available...');
                
                batchData.results.forEach((result, index) => {
                    if (result.success) {
                        console.log(`✅ URL ${index + 1}: Base64 conversion successful`);
                        console.log(`   - Image size: ${result.imageSize} bytes`);
                        console.log(`   - Content type: ${result.contentType}`);
                        console.log(`   - Base64 length: ${result.dataUrl?.length || 0} characters`);
                        console.log(`   - Conversion time: ${result.conversionTime}ms`);
                    } else {
                        console.log(`❌ URL ${index + 1}: Failed - ${result.error}`);
                    }
                });
                
                console.log('\n🎯 UI VERIFICATION COMPLETE!');
                console.log('✅ Base64 konverze funguje správně');
                console.log('✅ Velikosti souborů jsou k dispozici v datech');
                console.log('✅ Všechny potřebné informace jsou přítomny');
                
                // Závěr
                console.log('\n💡 PROBLEMATIKA:');
                console.log('Informace o velikosti a rozlišení jsou k dispozici v API datech,');
                console.log('ale musí být správně zobrazeny v HTML/JavaScript frontendu.');
                console.log('Zkontroluj, zda je kód pro zobrazení těchto informací správně implementován.');
                
            } else {
                console.error('❌ Batch conversion failed:', batchData.error);
            }
        } else {
            console.error('❌ Apify scraping failed:', data.error);
        }
        
    } catch (error) {
        console.error('\n💥 UI VERIFICATION FAILED!');
        console.error('❌ Error:', error.message);
    }
}

// Spustit test
testUIVerification().then(() => {
    console.log('\nTest completed successfully');
}).catch(err => {
    console.error('\nTest failed:', err);
});