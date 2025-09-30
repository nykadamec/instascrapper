const httpClient = require('./httpClient');
const logger = require('./logger');

/**
 * Convert a single image URL to base64 data URL with error handling
 * @param {string} imageUrl - The image URL to convert
 * @param {Object} [options] - Optional conversion options
 * @returns {Promise<{success: boolean, dataUrl?: string, contentType?: string, imageSize?: number, error?: string}>}
 */
async function convertUrlToBase64(imageUrl, options = {}) {
  const { timeout = 15000 } = options;
  
  if (!imageUrl) {
    logger.warn('Empty image URL provided for conversion');
    return { success: false, error: 'Image URL is required' };
  }

  try {
    logger.debug(`Converting image to base64: ${imageUrl.substring(0, 100)}...`);

    // Use the existing httpClient method that already includes retry logic
    const response = await httpClient.fetchInstagramImage(imageUrl);

    if (!response || response.status < 200 || response.status >= 300) {
      throw new Error(`HTTP ${response?.status || 'unknown'}: ${response?.statusText || 'Request failed'}`);
    }

    // Use the existing httpClient method to convert response to data URL
    const dataUrl = httpClient.responseToDataUrl(response);
    const mimeType = response.headers['content-type'] || 'image/jpeg';
    
    logger.debug(`Successfully converted image to base64 (${dataUrl.length} chars)`);
    
    return {
      success: true,
      dataUrl: dataUrl,
      contentType: mimeType,
      imageSize: response.data ? response.data.byteLength : 0
    };
  } catch (error) {
    logger.error(`Failed to convert image to base64: ${error.message}`, { 
      imageUrl: imageUrl.substring(0, 100) + '...',
      error: error.message 
    });
    return { 
      success: false, 
      error: error.message 
    };
  }
}

/**
 * Convert multiple image URLs to base64 (sequential to avoid rate limits)
 * @param {Array<string>} urls - Array of image URLs
 * @param {Object} [options] - Optional batch options
 * @returns {Promise<Array<{success: boolean, originalUrl?: string, dataUrl?: string, contentType?: string, imageSize?: number, error?: string}>>}
 */
async function convertUrlsToBase64Batch(urls, options = {}) {
  const results = [];
  let successful = 0;
  let failed = 0;
  
  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    logger.info(`Converting image ${i + 1}/${urls.length}: ${url.substring(0, 80)}...`);
    
    const result = await convertUrlToBase64(url, options);
    
    results.push({
      ...result,
      originalUrl: url,
      index: i
    });
    
    if (result.success) {
      successful++;
    } else {
      failed++;
    }
    
    // Small delay between requests to be respectful
    if (i < urls.length - 1) {
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
  
  const stats = { total: urls.length, successful, failed };
  logger.info('Batch conversion completed', { stats });
  
  return { 
    success: true, 
    results, 
    stats 
  };
}

/**
 * Extract all image URLs from Apify results (main and child posts)
 * @param {Array} results - Apify scraping results
 * @returns {Array<string>} - All image URLs
 */
function extractImageUrlsFromResults(results) {
  const urls = [];
  
  results.forEach(result => {
    // Main image/video
    if (result.url && (result.type === 'image' || !result.type)) {
      urls.push(result.url);
    }
    
    // Child posts (carousel)
    if (result.childPosts && Array.isArray(result.childPosts)) {
      result.childPosts.forEach(child => {
        if (child.url && (child.type === 'image' || !child.type)) {
          urls.push(child.url);
        }
      });
    }
  });
  
  return urls;
}

/**
 * Convert Apify results to include base64 data after dataset success
 * @param {Array} results - Apify results with URLs
 * @param {string} [requestId] - Request ID for logging
 * @returns {Promise<{convertedResults: Array, conversionStats: Object}>}
 */
async function convertApifyResultsToBase64(results, requestId = null) {
  const conversionStats = {
    total: results.length,
    successful: 0,
    failed: 0,
    failedUrls: []
  };

  logger.info(`Starting base64 conversion for ${results.length} results`, { requestId });

  // Add timeout for the entire conversion process (3 minutes)
  const conversionTimeout = 3 * 60 * 1000; // 3 minutes
  const startTime = Date.now();

  try {
    const convertedResults = await Promise.race([
      // Main conversion logic
      Promise.all(
        results.map(async (result, index) => {
          try {
            // Check timeout before processing each result
            if (Date.now() - startTime > conversionTimeout) {
              throw new Error('Conversion timeout exceeded');
            }

            logger.debug(`Processing result ${index + 1}/${results.length}`, { requestId });
            const convertedItem = { ...result };

            // Convert main image
            if (result.url) {
              const conversionResult = await convertUrlToBase64(result.url, { timeout: 10000 });
              if (conversionResult.success) {
                convertedItem.base64Data = conversionResult.dataUrl;
                conversionStats.successful++;
              } else {
                convertedItem.base64Data = null;
                conversionStats.failed++;
                conversionStats.failedUrls.push(result.url);
                logger.error(`Failed to convert main image: ${conversionResult.error}`, { requestId, url: result.url.substring(0, 100) + '...' });
              }
            }

            // Convert child posts sequentially to avoid overwhelming the system
            if (result.childPosts && result.childPosts.length > 0) {
              convertedItem.childPosts = [];
              for (let i = 0; i < result.childPosts.length; i++) {
                // Check timeout before processing each child
                if (Date.now() - startTime > conversionTimeout) {
                  logger.warn('Timeout reached during child post conversion', { requestId });
                  break;
                }

                const child = result.childPosts[i];
                const convertedChild = { ...child };
                if (child.url) {
                  const childConversionResult = await convertUrlToBase64(child.url, { timeout: 10000 });
                  if (childConversionResult.success) {
                    convertedChild.base64Data = childConversionResult.dataUrl;
                    conversionStats.successful++;
                  } else {
                    convertedChild.base64Data = null;
                    conversionStats.failed++;
                    conversionStats.failedUrls.push(child.url);
                    logger.error(`Failed to convert child image: ${childConversionResult.error}`, { requestId, url: child.url.substring(0, 100) + '...' });
                  }
                }
                convertedItem.childPosts.push(convertedChild);
              }
            }

            return convertedItem;
          } catch (error) {
            logger.error(`Error processing result ${index + 1}: ${error.message}`, { requestId });
            return { ...result, base64Data: null, error: error.message };
          }
        })
      ),
      // Timeout promise
      new Promise((_, reject) => {
        setTimeout(() => {
          reject(new Error(`Base64 conversion timeout after ${conversionTimeout}ms`));
        }, conversionTimeout);
      })
    ]);

    logger.info(`Base64 conversion completed: ${conversionStats.successful}/${conversionStats.total} successful`, { 
      requestId, 
      failed: conversionStats.failed,
      failedUrls: conversionStats.failedUrls.slice(0, 5),
      duration: Date.now() - startTime
    });

    return {
      convertedResults,
      conversionStats
    };
  } catch (error) {
    logger.error(`Base64 conversion failed: ${error.message}`, { 
      requestId, 
      duration: Date.now() - startTime,
      stats: conversionStats
    });
    throw error;
  }
}

module.exports = {
  convertUrlToBase64,
  convertUrlsToBase64Batch,
  convertApifyResultsToBase64,
  extractImageUrlsFromResults
};