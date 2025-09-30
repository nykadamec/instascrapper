const axios = require('axios');
const logger = require('./logger');

class HttpClient {
  constructor() {
    this.defaultTimeout = parseInt(process.env.API_TIMEOUT) || 30000;
    this.maxRetries = parseInt(process.env.MAX_RETRIES) || 3;
  }

  /**
   * Get a random user agent from the configured list
   */
  getRandomUserAgent() {
    const userAgents = [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
    ];
    return userAgents[Math.floor(Math.random() * userAgents.length)];
  }

  /**
   * Get default headers for Instagram requests
   */
  getInstagramHeaders(contentType = 'document') {
    const defaultHeaders = {
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept-Encoding': 'gzip, deflate, br',
      'Connection': 'keep-alive',
      'Upgrade-Insecure-Requests': '1',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Sec-Fetch-User': '?1',
      'Cache-Control': 'max-age=0',
      'Referer': 'https://www.instagram.com/'
    };

    const headers = {
      ...defaultHeaders,
      'User-Agent': this.getRandomUserAgent()
    };

    // Customize headers based on content type
    if (contentType === 'image') {
      headers['Accept'] = 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8';
      headers['Sec-Fetch-Dest'] = 'image';
      headers['Sec-Fetch-Mode'] = 'no-cors';
      headers['Sec-Fetch-Site'] = 'cross-site';
      headers['Cache-Control'] = 'no-cache';
      headers['Pragma'] = 'no-cache';
      headers['Origin'] = 'https://www.instagram.com';
    }

    return headers;
  }

  /**
   * Get CORS headers for responses
   */
  getCorsHeaders() {
    return {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Max-Age': '86400',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Timing-Allow-Origin': '*'
    };
  }

  /**
   * Validate if a URL is from an allowed Instagram domain
   */
  validateInstagramUrl(url) {
    try {
      const urlObj = new URL(url);
      // Definujeme výchozí povolené domény pro Instagram, když konfigurace není k dispozici
      const defaultAllowedDomains = [
        'cdninstagram.com',
        'fbcdn.net',
        'instagram.com',
        'facebook.com',
        'fbsbx.com'
      ];

      // Použijeme výchozí domény, protože config byl zrušen
      return defaultAllowedDomains.some(domain =>
        urlObj.hostname === domain || urlObj.hostname.endsWith('.' + domain)
      );
    } catch (error) {
      logger.error(`Invalid URL format: ${error.message}`);
      return false;
    }
  }

  /**
   * Make a request with retry logic
   */
  async requestWithRetry(requestConfig, maxRetries = this.maxRetries) {
    let lastError;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await axios(requestConfig);
        return response;
      } catch (error) {
        lastError = error;

        if (attempt < maxRetries) {
          // Exponential backoff
          const delay = Math.pow(2, attempt) * 1000;
          logger.debug(`Retry attempt ${attempt + 1}/${maxRetries} after ${delay}ms`, {
            url: requestConfig.url,
            error: error.message
          });
          await this.delay(delay);
        }
      }
    }

    throw lastError;
  }

  /**
   * Delay helper for retry logic
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Fetch Instagram content as stream (for proxying)
   */
  async fetchInstagramStream(url) {
    if (!this.validateInstagramUrl(url)) {
      throw new Error('Domain not allowed');
    }

    const headers = this.getInstagramHeaders();

    const requestConfig = {
      method: 'GET',
      url: url,
      headers: headers,
      responseType: 'stream',
      timeout: this.defaultTimeout,
      maxRedirects: 5,
      validateStatus: function (status) {
        return status >= 200 && status < 400;
      }
    };

    return this.requestWithRetry(requestConfig);
  }

  /**
   * Fetch Instagram image as arraybuffer (for data URL conversion)
   */
  async fetchInstagramImage(url) {
    if (!this.validateInstagramUrl(url)) {
      throw new Error('Domain not allowed');
    }

    const headers = this.getInstagramHeaders('image');

    const requestConfig = {
      method: 'GET',
      url: url,
      headers: headers,
      responseType: 'arraybuffer',
      timeout: 15000, // Shorter timeout for images
      maxRedirects: 5,
      validateStatus: function (status) {
        return status >= 200 && status < 400;
      }
    };

    return this.requestWithRetry(requestConfig);
  }

  /**
   * Convert image response to data URL
   */
  responseToDataUrl(response) {
    const contentType = response.headers['content-type'] || 'image/jpeg';
    const base64 = Buffer.from(response.data).toString('base64');
    return `data:${contentType};base64,${base64}`;
  }

  /**
   * Get content type from URL
   */
  getContentTypeFromUrl(url) {
    if (url.match(/\.(jpg|jpeg|png|gif|webp|bmp|svg)/i)) {
      return 'image';
    } else if (url.match(/\.(mp4|webm|ogg|mov)/i)) {
      return 'video';
    }
    return 'document';
  }

  /**
   * Get cache control headers based on content type
   */
  getCacheControlHeaders(url) {
    const contentType = this.getContentTypeFromUrl(url);

    if (contentType === 'image' || contentType === 'video') {
      return {
        'Cache-Control': 'public, max-age=3600'
      };
    }

    return {
      'Cache-Control': 'no-cache, no-store, must-revalidate'
    };
  }

  /**
   * Set response headers for proxied content
   */
  setProxyResponseHeaders(res, originalResponse, url) {
    const corsHeaders = this.getCorsHeaders();
    const cacheHeaders = this.getCacheControlHeaders(url);

    // Copy headers from original response (excluding CORS headers)
    Object.keys(originalResponse.headers).forEach(key => {
      if (!key.toLowerCase().startsWith('access-control-')) {
        res.setHeader(key, originalResponse.headers[key]);
      }
    });

    // Add CORS headers
    Object.keys(corsHeaders).forEach(key => {
      res.setHeader(key, corsHeaders[key]);
    });

    // Add cache headers
    Object.keys(cacheHeaders).forEach(key => {
      res.setHeader(key, cacheHeaders[key]);
    });

    // Set content type based on URL
    const contentType = this.getContentTypeFromUrl(url);
    if (contentType === 'image') {
      res.setHeader('Content-Type', originalResponse.headers['content-type'] || 'image/jpeg');
    } else if (contentType === 'video') {
      res.setHeader('Content-Type', originalResponse.headers['content-type'] || 'video/mp4');
    } else {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
    }
  }
}

module.exports = new HttpClient();
