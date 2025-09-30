// Consolidated Apify Service - combines functionality from apify-scraper.js, apifyService.js, and apifyImageProcessor.js
const axios = require('axios');
const fs = require('fs').promises;
const path = require('path');
const logger = require('../utils/logger');
const httpClient = require('../utils/httpClient');
const { ValidationError, ConfigurationError, ExternalServiceError } = require('../middleware/errorHandler');

class ApifyService {
  constructor() {
    this.apiToken = process.env.APIFY_TOKEN;
    this.actorId = "shu8hvrXbJbY3Eb9W"; // Instagram post scraper actor
    this.baseUrl = 'https://api.apify.com/v2';
    this.initialized = false;
  }

  /**
   * Initialize the service with token validation
   */

  // FIXME:initialize not show at console
  initialize() {
    if (!this.apiToken) {
      logger.warn('APIFY_TOKEN not configured - scraping functionality disabled');
      return false;
    }

    this.initialized = true;
    logger.info('🔑 Apify service initialized successfully');
    logger.info(`📋 Actor ID: ${this.actorId}`);
    logger.info(`🔐 Token length: ${this.apiToken.length}`);
    return true;
  }

  /**
   * Check if service is available
   */
  isAvailable(overrideToken = null) {
    return (!!overrideToken) || (this.initialized && !!this.apiToken);
  }

  /**
   * Validate Instagram URL format
   */
  validateInstagramUrl(url) {
    if (!url) {
      return { valid: false, error: 'Instagram URL is required', field: 'url' };
    }

    if (!url.includes('instagram.com/p/') && !url.includes('instagram.com/reel/')) {
      return {
        valid: false,
        error: 'Invalid Instagram URL format',
        expectedFormat: 'instagram.com/p/POST_ID or instagram.com/reel/POST_ID'
      };
    }

    return { valid: true };
  }

  /**
   * Extract post code from Instagram URL
   */
  extractPostCode(url) {
    const match = url.match(/\/p\/([a-zA-Z0-9_-]+)/) || url.match(/\/reel\/([a-zA-Z0-9_-]+)/);
    return match ? match[1] : null;
  }

  /**
   * Core Apify scraping functionality
   */
  async scrapeInstagramPost(url, options = {}) {
    const scrapeStartTime = Date.now();
    const scrapeId = `scrape_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    try {
      // Validate URL
      const validation = this.validateInstagramUrl(url);
      if (!validation.valid) {
        throw new ValidationError(validation.error, validation.field);
      }

      // Extract post code
      const postCode = this.extractPostCode(url);
      if (!postCode) {
        throw new ValidationError('Invalid Instagram URL format', 'url');
      }

      logger.info('🔍', {
        id: scrapeId,
        type: 'SCRAPE_START',
        timestamp: new Date().toISOString(),
        postUrl: url,
        actorId: this.actorId
      });

      logger.apifyStart(scrapeId, url);

      // Prepare Actor input
      const input = options.apifyInput || {
        "directUrls": [`https://www.instagram.com/p/${postCode}/`],
        "resultsType": "posts",
        "resultsLimit": 200,
        "searchType": "hashtag",
        "searchLimit": 1,
        "addParentData": false
      };

      logger.info('🚀', {
        id: scrapeId,
        type: 'ACTOR_START',
        timestamp: new Date().toISOString(),
        input: input
      });

      logger.apifyActorRunning();

      // Start actor run
      const runStartTime = Date.now();
      const tokenToUse = options.apifyToken || this.apiToken;
      if (!tokenToUse) {
        throw new ConfigurationError('Apify API token not configured', 'APIFY_TOKEN');
      }
      const runResponse = await axios.post(
        `${this.baseUrl}/acts/${this.actorId}/runs?token=${tokenToUse}`,
        input,
        {
          headers: { 'Content-Type': 'application/json' },
          timeout: 300000 // 5 minutes timeout
        }
      );

      const run = runResponse.data.data;

      // Wait for run to complete
      let runStatus = run;
      const maxWaitTime = 300000; // 5 minutes maximum wait time
      const startWaitTime = Date.now();

      while (runStatus.status === 'RUNNING' || runStatus.status === 'READY') {
        if (Date.now() - startWaitTime > maxWaitTime) {
          throw new Error(`Actor run timed out after ${maxWaitTime/1000} seconds. Status: ${runStatus.status}`);
        }

        await new Promise(resolve => setTimeout(resolve, 2000));

        try {
          const statusResponse = await axios.get(
            `${this.baseUrl}/actor-runs/${runStatus.id}?token=${tokenToUse}`,
            { timeout: 10000 }
          );
          runStatus = statusResponse.data.data;

          logger.debug('Actor status check', {
            id: scrapeId,
            runId: runStatus.id,
            status: runStatus.status,
            waitTime: Date.now() - startWaitTime
          });
        } catch (statusError) {
          throw new Error(`Failed to check actor status: ${statusError.message}`);
        }
      }

      const runTime = Date.now() - runStartTime;

      logger.info('✅', {
        id: scrapeId,
        type: 'ACTOR_RUN_COMPLETE',
        timestamp: new Date().toISOString(),
        runId: runStatus.id,
        runTime: runTime,
        defaultDatasetId: runStatus.defaultDatasetId,
        datasetUrl: `https://api.apify.com/v2/datasets/${runStatus.defaultDatasetId}/items?token=${tokenToUse}`
      });

      logger.apifyActorComplete(runStatus.id);

      // Fetch results from dataset
      const datasetStartTime = Date.now();
      const datasetResponse = await axios.get(
        `${this.baseUrl}/datasets/${runStatus.defaultDatasetId}/items?token=${tokenToUse}`
      );
      const items = datasetResponse.data;
      const datasetTime = Date.now() - datasetStartTime;

      logger.info('📦', {
        id: scrapeId,
        type: 'DATASET_FETCHED',
        timestamp: new Date().toISOString(),
        itemsCount: items.length,
        fetchTime: datasetTime
      });

      logger.apifyDatasetFetched(items.length);

      // Process results
      const processStartTime = Date.now();
      const results = this.processResults(items, scrapeId);
      const processTime = Date.now() - processStartTime;

      if (!results || results.length === 0) {
        throw new Error('Instagram post not accessible (may be age-restricted or requires login)');
      }

      const totalScrapeTime = Date.now() - scrapeStartTime;

      const scrapeCompleteLog = {
        id: scrapeId,
        type: 'SCRAPE_COMPLETE',
        timestamp: new Date().toISOString(),
        totalScrapeTime: totalScrapeTime,
        runTime: runTime,
        datasetTime: datasetTime,
        processTime: processTime,
        resultsCount: results.length,
        mediaTypes: results.map(r => r.type).reduce((acc, type) => {
          acc[type] = (acc[type] || 0) + 1;
          return acc;
        }, {}),
        carouselPosts: results.filter(r => r.childPosts && r.childPosts.length > 0).length,
        apifyProxyUrls: results.filter(r => r.url.includes('apifyusercontent.com')).length
      };
      logger.info('🎯', scrapeCompleteLog);

      return {
        runId: run.id,
        datasetId: run.defaultDatasetId,
        datasetUrl: `https://api.apify.com/v2/datasets/${run.defaultDatasetId}/items?token=${tokenToUse}`,
        results: results,
        scrapeId: scrapeId,
        totalScrapeTime: totalScrapeTime,
        stats: {
          totalMedia: results.length,
          mediaTypes: scrapeCompleteLog.mediaTypes,
          carouselPosts: scrapeCompleteLog.carouselPosts
        }
      };

    } catch (error) {
      const totalScrapeTime = Date.now() - scrapeStartTime;
      logger.error('💥', {
        id: scrapeId,
        type: 'SCRAPE_ERROR',
        timestamp: new Date().toISOString(),
        error: error.message,
        stack: error.stack,
        totalScrapeTime: totalScrapeTime
      });
      logger.apifyError(error);
      throw error;
    }
  }

  /**
   * Process Apify results into standardized format
   */
  processResults(items, scrapeId) {
    const results = [];

    items.forEach((item, index) => {
      logger.apifyProcessingItem(index + 1, item.type, item.caption);

      // Check if this is a carousel post (has child posts)
      if (item.childPosts && item.childPosts.length > 0) {
        logger.apifyCarouselPost(item.childPosts.length);
        item.childPosts.forEach((child, childIndex) => {
          const childMediaUrl = child.displayUrl;
          if (childMediaUrl) {
            logger.apifyChildPromoted(childIndex + 1, childMediaUrl);

            results.push({
              type: child.type || 'image',
              url: childMediaUrl,
              caption: item.caption || '',
              shortcode: item.shortcode,
              timestamp: item.timestamp,
              isMain: false,
              originalIndex: childIndex,
              childPosts: []
            });
          }
        });
      } else {
        // Single posts
        const mediaUrl = item.displayUrl;

        if (mediaUrl) {
          const mainResult = {
            type: item.type || 'image',
            url: mediaUrl,
            caption: item.caption || '',
            shortcode: item.shortcode,
            timestamp: item.timestamp,
            isMain: true,
            childPosts: []
          };
          results.push(mainResult);
          logger.apifySinglePost(mediaUrl);
        }

        // Extract video URL if available
        if (item.videoUrl && !mediaUrl) {
          const videoResult = {
            type: 'video',
            url: item.videoUrl,
            caption: item.caption || '',
            shortcode: item.shortcode,
            timestamp: item.timestamp,
            isMain: true,
            childPosts: []
          };
          results.push(videoResult);
          logger.apifyVideo(item.videoUrl);
        }
      }
    });

    logger.apifyTotalExtracted(results.length);
    return results;
  }

  /**
   * Convert image URLs to base64
   */
  async convertUrlToBase64(imageUrl, options = {}) {
    const { timeout = 15000 } = options;

    if (!imageUrl) {
      logger.warn('Empty image URL provided for conversion');
      return { success: false, error: 'Image URL is required' };
    }

    try {
      logger.debug(`Converting image to base64: ${imageUrl.substring(0, 100)}...`);

      const response = await httpClient.fetchInstagramImage(imageUrl);

      if (!response || response.status < 200 || response.status >= 300) {
        throw new Error(`HTTP ${response?.status || 'unknown'}: ${response?.statusText || 'Request failed'}`);
      }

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
   * Save base64 data to file
   */
  async saveBase64ToFile(base64Data, filePath) {
    try {
      const dir = path.dirname(filePath);
      await fs.mkdir(dir, { recursive: true });

      let imageData = base64Data;
      if (base64Data.startsWith('data:')) {
        imageData = base64Data.split(',')[1];
      }

      const buffer = Buffer.from(imageData, 'base64');
      await fs.writeFile(filePath, buffer);

      const fileSize = (await fs.stat(filePath)).size;
      logger.debug(`Successfully saved image to file: ${filePath} (${fileSize} bytes)`);

      return {
        success: true,
        filePath: filePath,
        fileSize: fileSize
      };
    } catch (error) {
      logger.error(`Failed to save base64 image to file: ${error.message}`, {
        filePath,
        error: error.message
      });
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Process images array and save to files
   */
  async processImagesArray(images, downloadDir, postCode, userId, startIndex = 0) {
    const postDir = path.join(downloadDir, postCode);
    await fs.mkdir(postDir, { recursive: true });

    const updatedImages = [];

    for (let i = 0; i < images.length; i++) {
      const image = images[i];
      const updatedImage = { ...image };

      if (image.base64Data) {
        try {
          const imageIndex = startIndex + i;
          const filename = `${postCode}_${imageIndex}.jpg`;
          const simpleFilename = `${imageIndex}.jpg`;
          const filePath = path.join(postDir, simpleFilename);

          const base64Data = image.base64Data.replace(/^data:image\/[a-z]+;base64,/, '');
          const buffer = Buffer.from(base64Data, 'base64');

          await fs.writeFile(filePath, buffer);

          updatedImage.localPath = filePath;
          updatedImage.publicPath = `/api/downloads/${userId}/${filename}`;
          updatedImage.fileSize = buffer.length;

          logger.info(`Saved image to ${filePath}`);
        } catch (error) {
          logger.error(`Failed to save image ${i} for post ${postCode}:`, error);
        }
      }

      updatedImages.push(updatedImage);
    }

    return updatedImages;
  }

  /**
   * Main API methods with different processing modes
   */

  /**
   * Scrape and return raw results with direct URLs
   */
  async scrapeWithDirectUrls(postUrl, requestId = null) {
    if (!requestId) {
      requestId = logger.generateRequestId();
    }

    if (!this.isAvailable()) {
      throw new ConfigurationError('Apify API token not configured', 'APIFY_TOKEN');
    }

    logger.processSummaryStart(requestId, 'APIFY_SCRAPE_DIRECT');
    const startTime = Date.now();

    try {
      const result = await this.scrapeInstagramPost(postUrl);

      const processingTime = Date.now() - startTime;
      logger.requestSuccess(requestId, { processingTime, resultsCount: result.results.length });

      logger.processSummaryComplete(requestId, 'APIFY_SCRAPE_DIRECT', {
        total: result.results.length,
        successful: result.results.length
      }, processingTime);

      return {
        success: true,
        data: result,
        logId: requestId,
        processingTime: processingTime
      };
    } catch (error) {
      logger.processSummaryError(requestId, 'APIFY_SCRAPE_DIRECT', error.message, {});
      logger.requestError(requestId, error);
      throw this.handleApifyError(error);
    }
  }

  /**
   * Scrape and convert images to base64
   */
  async scrapeAndConvertToBase64(postUrl, requestId = null) {
    if (!requestId) {
      requestId = logger.generateRequestId();
    }

    if (!this.isAvailable()) {
      throw new ConfigurationError('Apify API token not configured', 'APIFY_TOKEN');
    }

    logger.processSummaryStart(requestId, 'APIFY_SCRAPE_BASE64');
    const startTime = Date.now();

    try {
      const scrapeResult = await this.scrapeInstagramPost(postUrl);

      logger.apifyConversionStart(scrapeResult.results.length);

      const conversionStats = {
        total: 0,
        successful: 0,
        failed: 0,
        failedUrls: []
      };

      const convertedResults = await Promise.all(
        scrapeResult.results.map(async (result) => {
          const convertedItem = { ...result };

          // Convert main image
          if (result.url) {
            conversionStats.total++;
            const conversionResult = await this.convertUrlToBase64(result.url, { timeout: 10000 });
            if (conversionResult.success) {
              convertedItem.base64Data = conversionResult.dataUrl;
              conversionStats.successful++;
            } else {
              convertedItem.base64Data = null;
              conversionStats.failed++;
              conversionStats.failedUrls.push(result.url);
            }
          }

          // Convert child posts
          if (result.childPosts && result.childPosts.length > 0) {
            convertedItem.childPosts = await Promise.all(
              result.childPosts.map(async (child) => {
                const convertedChild = { ...child };
                if (child.url) {
                  conversionStats.total++;
                  const childConversionResult = await this.convertUrlToBase64(child.url, { timeout: 10000 });
                  if (childConversionResult.success) {
                    convertedChild.base64Data = childConversionResult.dataUrl;
                    conversionStats.successful++;
                  } else {
                    convertedChild.base64Data = null;
                    conversionStats.failed++;
                    conversionStats.failedUrls.push(child.url);
                  }
                }
                return convertedChild;
              })
            );
          }

          return convertedItem;
        })
      );

      const conversionTime = Date.now() - scrapeResult.totalScrapeTime;
      const totalTime = Date.now() - startTime;

      logger.apifyConversionComplete(conversionStats.successful, conversionStats.total, conversionTime);

      const finalResult = {
        ...scrapeResult,
        results: convertedResults,
        conversionStats: conversionStats,
        conversionTime: conversionTime
      };

      logger.requestSuccess(requestId, {
        processingTime: totalTime,
        resultsCount: convertedResults.length,
        conversionStats
      });

      logger.processSummaryComplete(requestId, 'APIFY_SCRAPE_BASE64', {
        total: conversionStats.total,
        successful: conversionStats.successful,
        failed: conversionStats.failed
      }, totalTime);

      return {
        success: true,
        data: finalResult,
        logId: requestId,
        processingTime: totalTime
      };
    } catch (error) {
      logger.processSummaryError(requestId, 'APIFY_SCRAPE_BASE64', error.message, {});
      logger.requestError(requestId, error);
      throw this.handleApifyError(error);
    }
  }

  /**
   * Scrape and download images to filesystem
   */
  async scrapeAndDownloadImages(postUrl, userId = 'default', requestId = null) {
    if (!requestId) {
      requestId = logger.generateRequestId();
    }

    if (!this.isAvailable()) {
      throw new ConfigurationError('Apify API token not configured', 'APIFY_TOKEN');
    }

    logger.processSummaryStart(requestId, 'APIFY_SCRAPE_DOWNLOAD');
    const startTime = Date.now();

    try {
      const scrapeResult = await this.scrapeInstagramPost(postUrl);
      const postCode = this.extractPostCode(postUrl);

      logger.info(`Starting image downloads for ${scrapeResult.results.length} results`);

      const downloadDir = path.join(__dirname, '..', 'data', userId, 'download');
      await fs.mkdir(downloadDir, { recursive: true });

      const downloadStats = {
        total: 0,
        successful: 0,
        failed: 0,
        cached: 0,
        failedUrls: []
      };

      const downloadedResults = await Promise.all(
        scrapeResult.results.map(async (result) => {
          const downloadedItem = { ...result };
          // Použijeme originalIndex z výsledku nebo nastavíme výchozí hodnotu
          let imageIndex = result.originalIndex !== undefined ? result.originalIndex : 0;

          // Download main image
          if (result.url) {
            downloadStats.total++;
            const downloadResult = await this.downloadImage(result.url, userId, postCode, imageIndex, downloadDir);
            if (downloadResult.success) {
              downloadedItem.localPath = downloadResult.filePath;
              downloadedItem.publicPath = downloadResult.publicPath;
              downloadedItem.fileSize = downloadResult.fileSize;
              downloadStats.successful++;
              if (downloadResult.cached) {
                downloadStats.cached++;
              }
            } else {
              downloadedItem.localPath = null;
              downloadedItem.publicPath = null;
              downloadStats.failed++;
              downloadStats.failedUrls.push(result.url);
            }
            imageIndex++;
          }

          // Download child posts
          if (result.childPosts && result.childPosts.length > 0) {
            downloadedItem.childPosts = await Promise.all(
              result.childPosts.map(async (child, childIndex) => {
                const downloadedChild = { ...child };
                if (child.url) {
                  downloadStats.total++;
                  // Pro child posty použijeme správný index
                  const childImageIndex = imageIndex + childIndex;
                  const childDownloadResult = await this.downloadImage(child.url, userId, postCode, childImageIndex, downloadDir);
                  if (childDownloadResult.success) {
                    downloadedChild.localPath = childDownloadResult.filePath;
                    downloadedChild.publicPath = childDownloadResult.publicPath;
                    downloadedChild.fileSize = childDownloadResult.fileSize;
                    downloadStats.successful++;
                    if (childDownloadResult.cached) {
                      downloadStats.cached++;
                    }
                  } else {
                    downloadedChild.localPath = null;
                    downloadedChild.publicPath = null;
                    downloadStats.failed++;
                    downloadStats.failedUrls.push(child.url);
                  }
                }
                return downloadedChild;
              })
            );
          }

          return downloadedItem;
        })
      );

      const downloadTime = Date.now() - scrapeResult.totalScrapeTime;
      const totalTime = Date.now() - startTime;

      logger.info(`Image downloads completed: ${downloadStats.successful}/${downloadStats.total} successful (${downloadStats.cached} cached)`, {
        requestId,
        totalTime,
        userId
      });

      const finalResult = {
        ...scrapeResult,
        results: downloadedResults,
        downloadStats: downloadStats,
        downloadTime: downloadTime
      };

      logger.requestSuccess(requestId, {
        processingTime: totalTime,
        resultsCount: downloadedResults.length,
        downloadStats
      });

      logger.processSummaryComplete(requestId, 'APIFY_SCRAPE_DOWNLOAD', {
        total: downloadStats.total,
        successful: downloadStats.successful,
        failed: downloadStats.failed,
        cached: downloadStats.cached
      }, totalTime);

      return {
        success: true,
        data: finalResult,
        logId: requestId,
        processingTime: totalTime
      };
    } catch (error) {
      logger.processSummaryError(requestId, 'APIFY_SCRAPE_DOWNLOAD', error.message, {});
      logger.requestError(requestId, error);
      throw this.handleApifyError(error);
    }
  }

  /**
   * Scrape, convert to base64 and save images to filesystem
   */
  async scrapeAndProcessImages(postUrl, userId = 'default', requestId = null) {
    if (!requestId) {
      requestId = logger.generateRequestId();
    }

    if (!this.isAvailable()) {
      throw new ConfigurationError('Apify API token not configured', 'APIFY_TOKEN');
    }

    logger.processSummaryStart(requestId, 'APIFY_SCRAPE_PROCESS');
    const startTime = Date.now();

    try {
      const scrapeResult = await this.scrapeInstagramPost(postUrl);
      const postCode = this.extractPostCode(postUrl);

      logger.info(`Starting image processing for ${scrapeResult.results.length} results`);

      const processingStats = {
        total: 0,
        converted: 0,
        saved: 0,
        failed: 0,
        failedUrls: []
      };

      const processedResults = await Promise.all(
        scrapeResult.results.map(async (result) => {
          const processedItem = { ...result };
          // Použijeme originalIndex z výsledku nebo nastavíme výchozí hodnotu
          let imageIndex = result.originalIndex !== undefined ? result.originalIndex : 0;

          // Process main image
          if (result.url) {
            processingStats.total++;
            const conversionResult = await this.convertUrlToBase64(result.url, { timeout: 15000 });
            if (conversionResult.success) {
              processedItem.base64Data = conversionResult.dataUrl;
              processingStats.converted++;

              // Save to file
              const downloadDir = path.join(__dirname, '..', 'data', userId, 'download', postCode);
              const filename = `${imageIndex}.jpg`;
              const filePath = path.join(downloadDir, filename);

              const saveResult = await this.saveBase64ToFile(conversionResult.dataUrl, filePath);
              if (saveResult.success) {
                processedItem.localPath = saveResult.filePath;
                processedItem.publicPath = `/api/downloads/${userId}/${postCode}_${filename}`;
                processedItem.fileSize = saveResult.fileSize;
                processingStats.saved++;
              } else {
                processingStats.failed++;
                processingStats.failedUrls.push(result.url);
              }
            } else {
              processedItem.base64Data = null;
              processingStats.failed++;
              processingStats.failedUrls.push(result.url);
            }
            imageIndex++;
          }

          // Process child posts
          if (result.childPosts && result.childPosts.length > 0) {
            processedItem.childPosts = await Promise.all(
              result.childPosts.map(async (child, childIndex) => {
                const processedChild = { ...child };
                if (child.url) {
                  processingStats.total++;
                  const childConversionResult = await this.convertUrlToBase64(child.url, { timeout: 15000 });
                  if (childConversionResult.success) {
                    processedChild.base64Data = childConversionResult.dataUrl;
                    processingStats.converted++;

                    // Save to file
                    const downloadDir = path.join(__dirname, '..', 'data', userId, 'download', postCode);
                    // Pro child posty použijeme správný index
                    const childImageIndex = imageIndex + childIndex;
                    const filename = `${childImageIndex}.jpg`;
                    const filePath = path.join(downloadDir, filename);

                    const saveResult = await this.saveBase64ToFile(childConversionResult.dataUrl, filePath);
                    if (saveResult.success) {
                      processedChild.localPath = saveResult.filePath;
                      processedChild.publicPath = `/api/downloads/${userId}/${postCode}_${filename}`;
                      processedChild.fileSize = saveResult.fileSize;
                      processingStats.saved++;
                    } else {
                      processingStats.failed++;
                      processingStats.failedUrls.push(child.url);
                    }
                  } else {
                    processedChild.base64Data = null;
                    processingStats.failed++;
                    processingStats.failedUrls.push(child.url);
                  }
                }
                return processedChild;
              })
            );
          }

          return processedItem;
        })
      );

      const processingTime = Date.now() - scrapeResult.totalScrapeTime;
      const totalTime = Date.now() - startTime;

      logger.info(`Image processing completed: ${processingStats.converted}/${processingStats.total} converted, ${processingStats.saved}/${processingStats.total} saved`, {
        requestId,
        totalTime,
        userId
      });

      const finalResult = {
        ...scrapeResult,
        results: processedResults,
        processingStats: processingStats,
        processingTime: processingTime
      };

      logger.requestSuccess(requestId, {
        processingTime: totalTime,
        resultsCount: processedResults.length,
        processingStats
      });

      logger.processSummaryComplete(requestId, 'APIFY_SCRAPE_PROCESS', {
        total: processingStats.total,
        converted: processingStats.converted,
        saved: processingStats.saved,
        failed: processingStats.failed
      }, totalTime);

      return {
        success: true,
        data: finalResult,
        logId: requestId,
        processingTime: totalTime
      };
    } catch (error) {
      logger.processSummaryError(requestId, 'APIFY_SCRAPE_PROCESS', error.message, {});
      logger.requestError(requestId, error);
      throw this.handleApifyError(error);
    }
  }

  /**
   * Download single image with caching
   */
  async downloadImage(imageUrl, userId, postCode, imageIndex, downloadDir) {
    const postDir = path.join(downloadDir, postCode);
    await fs.mkdir(postDir, { recursive: true });

    const filename = `${imageIndex}.jpg`;
    const filePath = path.join(postDir, filename);
    const publicPath = `/api/downloads/${userId}/${postCode}_${filename}`;

    // Check if file already exists
    try {
      await fs.access(filePath);
      logger.debug(`Image already exists: ${filename}`);
      return {
        success: true,
        filePath: filePath,
        publicPath: publicPath,
        cached: true
      };
    } catch (error) {
      // File doesn't exist, download it
    }

    try {
      logger.debug(`Downloading image: ${imageUrl.substring(0, 100)}...`);

      const response = await httpClient.fetchInstagramImage(imageUrl);

      if (!response || response.status < 200 || response.status >= 300) {
        throw new Error(`HTTP ${response?.status || 'unknown'}: ${response?.statusText || 'Request failed'}`);
      }

      await fs.writeFile(filePath, response.data);

      const fileSize = (await fs.stat(filePath)).size;
      logger.debug(`Successfully downloaded image: ${filename} (${fileSize} bytes)`);

      return {
        success: true,
        filePath: filePath,
        publicPath: publicPath,
        fileSize: fileSize,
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
   * Handle Apify-specific errors
   */
  handleApifyError(error) {
    if (error.message.includes('rate limit')) {
      return new ExternalServiceError('Apify rate limit exceeded', 'Apify');
    }

    if (error.message.includes('authentication')) {
      return new ConfigurationError('Invalid Apify API token', 'APIFY_TOKEN');
    }

    if (error.message.includes('timeout')) {
      return new ExternalServiceError('Apify request timeout', 'Apify');
    }

    if (error.message.includes('Not found')) {
      return new ExternalServiceError('Instagram post not found or unavailable', 'Apify');
    }

    // Detect Instagram audience/age restriction or login-required messages
    if (
      error.message.includes('This content may be inappropriate') ||
      error.message.includes('Log in to continue') ||
      error.message.includes('unavailable for certain audiences') ||
      error.message.includes('age-restricted')
    ) {
      const e = new ExternalServiceError('Instagram content requires login or is age-restricted', 'Instagram');
      e.code = 'IG_CONTENT_RESTRICTED';
      return e;
    }

    return new ExternalServiceError('Failed to scrape with Apify', 'Apify');
  }

  /**
   * Check if there are any active Apify runs
   */
  async hasActiveRuns() {
    if (!this.isAvailable()) {
      return false;
    }

    try {
      const response = await axios.get(
        `${this.baseUrl}/acts/${this.actorId}/runs?token=${this.apiToken}&limit=10`,
        { timeout: 10000 }
      );

      const runs = response.data.data;
      const activeRuns = runs.filter(run => 
        run.status === 'RUNNING' || run.status === 'READY'
      );

      return activeRuns.length > 0;
    } catch (error) {
      // NOTE: Only verbose in debug mode to avoid noisy terminal
      logger.debug('Failed to check active runs', { error: error.message });
      return false;
    }
  }

  /**
   * Get status of specific Apify run
   */
  async getRunStatus(runId) {
    if (!this.isAvailable()) {
      throw new ConfigurationError('Apify API token not configured', 'APIFY_TOKEN');
    }

    try {
      const response = await axios.get(
        `${this.baseUrl}/actor-runs/${runId}?token=${this.apiToken}`,
        { timeout: 10000 }
      );

      return response.data.data.status;
    } catch (error) {
      logger.error('Failed to get run status', { 
        runId: runId,
        error: error.message 
      });
      throw new Error(`Failed to get run status: ${error.message}`);
    }
  }

  /**
   * Get service status and configuration
   */
  getStatus() {
    return {
      available: this.isAvailable(),
      tokenConfigured: !!this.apiToken,
      actorId: this.actorId,
      baseUrl: this.baseUrl,
      initialized: this.initialized
    };
  }

  /**
   * Reinitialize service (useful for token updates)
   */
  reinitialize() {
    this.initialized = false;
    return this.initialize();
  }
}

// Export singleton instance
module.exports = new ApifyService();
