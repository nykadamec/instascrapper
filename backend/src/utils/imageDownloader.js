const fs = require('fs');
const path = require('path');
const httpClient = require('./httpClient');
const logger = require('./logger');
const r2Utils = require('./r2Utils');
const cloudflareUtils = require('./cloudflare');

/**
 * Download and save images to Cloudflare R2
 * @param {string} imageUrl - The image URL to download
 * @param {string} userId - User ID for folder structure
 * @param {string} postCode - Instagram post code
 * @param {number} imageIndex - Index of the image in the post
 * @param {Object} [options] - Optional download options
 * @returns {Promise<{success: boolean, r2Key?: string, r2Url?: string, error?: string}>}
 */
async function downloadImage(imageUrl, userId, postCode, imageIndex, options = {}) {
  const { timeout = 15000 } = options;

  if (!imageUrl) {
    logger.warn('Empty image URL provided for download');
    return { success: false, error: 'Image URL is required' };
  }

  if (!userId || !postCode) {
    logger.warn('Missing userId or postCode for download');
    return { success: false, error: 'UserId and postCode are required' };
  }

  try {
    // Generování R2 klíče a URL
    const r2Key = cloudflareUtils.generateR2ImageKey(userId, postCode, imageIndex);
    const r2Url = cloudflareUtils.generateR2ImageUrl(userId, postCode, imageIndex);

    // Kontrola, zda obrázek již existuje v R2
    const exists = await r2Utils.imageExists(r2Key);
    if (exists) {
      logger.debug(`Image already exists in R2: ${r2Key}`);
      return {
        success: true,
        r2Key: r2Key,
        r2Url: r2Url,
        cached: true
      };
    }

    logger.debug(`Downloading image: ${imageUrl.substring(0, 100)}...`);

    // Download image using existing httpClient
    const response = await httpClient.fetchInstagramImage(imageUrl);

    if (!response || response.status < 200 || response.status >= 300) {
      throw new Error(`HTTP ${response?.status || 'unknown'}: ${response?.statusText || 'Request failed'}`);
    }

    // Upload obrázku do R2
    const uploadResult = await r2Utils.uploadImage(response.data, r2Key);

    if (!uploadResult) {
      throw new Error('Failed to upload image to R2');
    }

    logger.debug(`Successfully downloaded and uploaded image: ${r2Key}`);

    return {
      success: true,
      r2Key: r2Key,
      r2Url: r2Url,
      cached: false
    };
  } catch (error) {
    logger.error(`Failed to download image: ${error.message}`, {
      imageUrl: imageUrl.substring(0, 100) + '...',
      userId,
      postCode,
      imageIndex,
      error: error.message
    });
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Download multiple images (sequential to avoid rate limits)
 * @param {Array<{url: string, userId: string, postCode: string, imageIndex: number}>} imageData - Array of image download data
 * @param {Object} [options] - Optional batch options
 * @returns {Promise<Array<{success: boolean, originalUrl?: string, r2Key?: string, r2Url?: string, error?: string}>>}
 */
async function downloadImagesBatch(imageData, options = {}) {
  const results = [];
  let successful = 0;
  let failed = 0;
  let cached = 0;
  
  for (let i = 0; i < imageData.length; i++) {
    const { url, userId, postCode, imageIndex } = imageData[i];
    logger.info(`Downloading image ${i + 1}/${imageData.length}: ${url.substring(0, 80)}...`);
    
    const result = await downloadImage(url, userId, postCode, imageIndex, options);
    
    results.push({
      ...result,
      originalUrl: url,
      index: i
    });
    
    if (result.success) {
      successful++;
      if (result.cached) {
        cached++;
      }
    } else {
      failed++;
    }
    
    // Small delay between requests to be respectful
    if (i < imageData.length - 1) {
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
  
  const stats = { total: imageData.length, successful, failed, cached };
  logger.info('Batch download completed', { stats });
  
  return { 
    success: true, 
    results, 
    stats 
  };
}

/**
 * Extract post code from Instagram URL
 * @param {string} url - Instagram URL
 * @returns {string|null} - Post code or null if not found
 */
function extractPostCodeFromUrl(url) {
  const postCodeMatch = url.match(/\/p\/([a-zA-Z0-9_-]+)/) || url.match(/\/reel\/([a-zA-Z0-9_-]+)/);
  return postCodeMatch ? postCodeMatch[1] : null;
}

/**
 * Download Apify results and save images to Cloudflare R2
 * @param {Array} results - Apify results with URLs
 * @param {string} userId - User ID for folder structure
 * @param {string} postUrl - Original Instagram post URL
 * @param {string} [requestId] - Request ID for logging
 * @returns {Promise<{downloadedResults: Array, downloadStats: Object}>}
 */
async function downloadApifyResultsImages(results, userId, postUrl, requestId = null) {
  const postCode = extractPostCodeFromUrl(postUrl);
  
  if (!postCode) {
    throw new Error('Could not extract post code from URL');
  }

  const downloadStats = {
    total: 0,
    successful: 0,
    failed: 0,
    cached: 0,
    failedUrls: []
  };

  const downloadedResults = await Promise.all(
    results.map(async (result) => {
      const downloadedItem = { ...result };
      let imageIndex = 0;

      // Download main image
      if (result.url) {
        downloadStats.total++;
        const downloadResult = await downloadImage(result.url, userId, postCode, imageIndex, { timeout: 15000 });
        if (downloadResult.success) {
          downloadedItem.r2Key = downloadResult.r2Key;
          downloadedItem.r2Url = downloadResult.r2Url;
          downloadStats.successful++;
          if (downloadResult.cached) {
            downloadStats.cached++;
          }
        } else {
          downloadedItem.r2Key = null;
          downloadedItem.r2Url = null;
          downloadStats.failed++;
          downloadStats.failedUrls.push(result.url);
          logger.error(`Failed to download main image: ${downloadResult.error}`, { requestId, url: result.url.substring(0, 100) + '...' });
        }
        imageIndex++;
      }

      // Download child posts
      if (result.childPosts && result.childPosts.length > 0) {
        downloadedItem.childPosts = await Promise.all(
          result.childPosts.map(async (child) => {
            const downloadedChild = { ...child };
            if (child.url) {
              downloadStats.total++;
              const childDownloadResult = await downloadImage(child.url, userId, postCode, imageIndex, { timeout: 15000 });
              if (childDownloadResult.success) {
                downloadedChild.r2Key = childDownloadResult.r2Key;
                downloadedChild.r2Url = childDownloadResult.r2Url;
                downloadStats.successful++;
                if (childDownloadResult.cached) {
                  downloadStats.cached++;
                }
              } else {
                downloadedChild.r2Key = null;
                downloadedChild.r2Url = null;
                downloadStats.failed++;
                downloadStats.failedUrls.push(child.url);
                logger.error(`Failed to download child image: ${childDownloadResult.error}`, { requestId, url: child.url.substring(0, 100) + '...' });
              }
              imageIndex++;
            }
            return downloadedChild;
          })
        );
      }

      return downloadedItem;
    })
  );

  logger.info(`Image download completed: ${downloadStats.successful}/${downloadStats.total} successful (${downloadStats.cached} cached)`, { 
    requestId, 
    failed: downloadStats.failed,
    failedUrls: downloadStats.failedUrls.slice(0, 5)
  });

  return {
    downloadedResults,
    downloadStats
  };
}

module.exports = {
  downloadImage,
  downloadImagesBatch,
  extractPostCodeFromUrl,
  downloadApifyResultsImages
};