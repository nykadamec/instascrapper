const httpClient = require('../utils/httpClient');
const logger = require('../utils/logger');
const { ValidationError, ExternalServiceError } = require('../middleware/errorHandler');

class InstagramProxyService {
  /**
   * Proxy Instagram content with streaming
   */
  async proxyContent(url, res) {
    if (!url) {
      throw new ValidationError('URL parameter is required', 'url');
    }

    // Validate URL domain
    if (!httpClient.validateInstagramUrl(url)) {
      throw new ValidationError('Domain not allowed');
    }

    logger.proxyRequest(url);

    try {
      // Fetch content as stream
      const response = await httpClient.fetchInstagramStream(url);

      // Set response headers
      httpClient.setProxyResponseHeaders(res, response, url);

      // Pipe the response data
      response.data.pipe(res);

      logger.proxySuccess(url);

      return true;
    } catch (error) {
      logger.proxyError(url, error);

      if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
        throw new ExternalServiceError('Failed to connect to target server', 'Instagram');
      }

      if (error.code === 'ETIMEDOUT') {
        throw new ExternalServiceError('Request timeout', 'Instagram');
      }

      throw new ExternalServiceError('Proxy request failed', 'Instagram');
    }
  }

  /**
   * Convert single image to data URL
   */
  async convertImageToDataUrl(url) {
    if (!url) {
      throw new ValidationError('URL parameter is required', 'url');
    }

    logger.imageConversionStart(url);

    try {
      const response = await httpClient.fetchInstagramImage(url);
      const dataUrl = httpClient.responseToDataUrl(response);

      logger.imageConversionSuccess(url, dataUrl.length);

      return {
        success: true,
        dataUrl: dataUrl,
        contentType: response.headers['content-type'] || 'image/jpeg'
      };
    } catch (error) {
      // Try proxy fallback
      logger.debug('Trying proxy fallback for image conversion', { url, error: error.message });

      try {
        const proxyUrl = `/api/proxy-instagram?url=${encodeURIComponent(url)}`;

        return {
          success: true,
          proxyUrl: proxyUrl,
          fallback: true,
          message: 'Using proxy due to CORS restrictions'
        };
      } catch (proxyError) {
        throw new ExternalServiceError('Failed to convert image to data URL', 'Instagram');
      }
    }
  }

  /**
   * Convert multiple images to data URLs with retry logic
   */
  async batchConvertImages(urls) {
    if (!urls || !Array.isArray(urls)) {
      throw new ValidationError('URLs array is required', 'urls');
    }

    const requestId = logger.generateBatchId();
    const startTime = Date.now();

    logger.batchConversionStart(requestId, urls.length, urls);

    const results = [];
    const conversionErrors = [];

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      const imageStartTime = Date.now();

      try {
        const result = await this.convertSingleImageWithRetry(url);
        result.conversionTime = Date.now() - imageStartTime;
        result.imageIndex = i;
        results.push(result);
      } catch (error) {
        const conversionTime = Date.now() - imageStartTime;
        conversionErrors.push(error.message);

        // Try proxy fallback
        try {
          const proxyUrl = `/api/proxy-instagram?url=${encodeURIComponent(url)}`;
          results.push({
            url: url,
            success: true,
            proxyUrl: proxyUrl,
            fallback: true,
            message: 'Using proxy due to CORS restrictions',
            conversionTime: conversionTime,
            imageIndex: i
          });
        } catch (proxyError) {
          results.push({
            url: url,
            success: false,
            error: error.message,
            conversionTime: conversionTime,
            imageIndex: i
          });
        }
      }
    }

    const processingTime = Date.now() - startTime;
    const successful = results.filter(r => r.success).length;
    const totalSize = results
      .filter(r => r.success && r.dataUrl)
      .reduce((sum, r) => sum + (r.imageSize || 0), 0);

    const stats = {
      processingTime: processingTime,
      totalUrls: urls.length,
      successful: successful,
      failed: urls.length - successful,
      totalSize: totalSize,
      averageSize: successful > 0 ? Math.round(totalSize / successful) : 0,
      errors: conversionErrors.slice(0, 5), // Log first 5 errors
      proxyFallbacks: results.filter(r => r.fallback).length
    };

    logger.batchConversionComplete(requestId, stats);

    return {
      success: true,
      results: results,
      logId: requestId,
      processingTime: processingTime,
      stats: {
        total: urls.length,
        successful: successful,
        failed: urls.length - successful,
        proxyFallbacks: results.filter(r => r.fallback).length
      }
    };
  }

  /**
   * Convert single image with retry logic
   */
  async convertSingleImageWithRetry(url, maxRetries = 3) {
    let lastError;

    for (let retryCount = 0; retryCount < maxRetries; retryCount++) {
      try {
        const response = await httpClient.fetchInstagramImage(url);
        const imageSize = response.data.byteLength;
        const contentType = response.headers['content-type'] || 'image/jpeg';
        const dataUrl = httpClient.responseToDataUrl(response);

        return {
          url: url,
          success: true,
          dataUrl: dataUrl,
          contentType: contentType,
          imageSize: imageSize,
          retryCount: retryCount
        };
      } catch (error) {
        lastError = error;

        if (retryCount < maxRetries - 1) {
          // Exponential backoff delay
          const delay = Math.pow(2, retryCount + 1) * 1000;
          await httpClient.delay(delay);
        }
      }
    }

    throw lastError;
  }
}

module.exports = new InstagramProxyService();
