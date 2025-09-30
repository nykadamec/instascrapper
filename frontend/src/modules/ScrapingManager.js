/**
 * ScrapingManager - Manages Instagram scraping functionality
 * Handles URL validation, API requests, and data processing
 */
class ScrapingManager {
  constructor() {
    console.log('ScrapingManager constructor called');
    
    // API configuration
    this.apiEndpoint = '/api/apify';
    this.abortController = null;
    
    // Validation patterns
    this.instagramRegex = /^https?:\/\/(www\.)?instagram\.com\/(p|reel|tv)\/([a-zA-Z0-9_-]+)\/?(?:\?.*)?$/;
    
    console.log('ScrapingManager initialized successfully');
  }

  /**
   * Initialize the scraping manager
   */
  init() {
    // No specific initialization needed for ScrapingManager
    console.log('ScrapingManager init called');
  }

  /**
   * Validate Instagram URL format
   */
  isValidInstagramUrl(url) {
    if (!url || typeof url !== 'string') {
      return false;
    }
    return this.instagramRegex.test(url.trim());
  }

  /**
   * Extract post ID from Instagram URL
   */
  extractPostIdFromUrl(url) {
    if (!url) return null;
    const match = url.match(/\/(p|reel|tv)\/([a-zA-Z0-9_-]+)/);
    return match ? match[2] : null;
  }

  /**
   * Create clean Instagram URL from any Instagram post URL
   */
  createCleanInstagramUrl(url) {
    if (!url) return url;
    const m = url.match(/\/(p|reel|tv)\/([a-zA-Z0-9_-]+)/);
    if (!m) return url;
    const type = m[1];
    const code = m[2];
    return `https://www.instagram.com/${type}/${code}/`;
  }

  /**
   * Validate URL input and update UI accordingly
   */
  validateUrlInput(inputElement) {
    if (!inputElement) return false;
    
    const url = inputElement.value.trim();
    const validationIcon = document.getElementById('url-validation');
    const errorIcon = document.getElementById('url-error');
    
    if (url.length === 0) {
      // Hide icons when input is empty
      validationIcon?.classList.add('hidden');
      errorIcon?.classList.add('hidden');
      inputElement.classList.remove('border-green-500', 'border-red-500');
      inputElement.classList.add('border-neutral-800');
      return false;
    }
    
    if (this.isValidInstagramUrl(url)) {
      // Valid URL - green color and check icon
      validationIcon?.classList.remove('hidden');
      errorIcon?.classList.add('hidden');
      inputElement.classList.remove('border-neutral-800', 'border-red-500');
      inputElement.classList.add('border-green-500');
      inputElement.classList.remove('pl-3');
      inputElement.classList.add('pl-10');
      return true;
    } else {
      // Invalid URL - red color and error icon
      errorIcon?.classList.remove('hidden');
      validationIcon?.classList.add('hidden');
      inputElement.classList.remove('border-neutral-800', 'border-green-500');
      inputElement.classList.add('border-red-500');
      inputElement.classList.remove('pl-3');
      inputElement.classList.add('pl-10');
      return false;
    }
  }

  /**
   * Main scraping method
   */
  async scrapeInstagram(url, sessionManager, progressCallback, errorCallback) {
    console.log(`scrapeInstagram called with URL: '${url}'`);
    console.log(`sessionManager available: ${!!sessionManager}`);

    if (!url) {
      console.warn('No URL provided - please enter an Instagram URL');
      if (errorCallback) errorCallback('Please enter an Instagram URL first');
      return null;
    }

    // Validate URL format
    if (!this.isValidInstagramUrl(url)) {
      console.error('Invalid Instagram URL format');
      if (errorCallback) {
        errorCallback('Please enter a valid Instagram post URL (e.g., https://www.instagram.com/p/POST_ID/)');
      }
      return null;
    }

    const cleanUrl = this.createCleanInstagramUrl(url);
    console.log(`Original URL: ${url}`);
    console.log(`Clean URL for Apify: ${cleanUrl}`);

    try {
      // Handle session management
      let createdNewSession = false;
      const existingSessionId = sessionManager?.sessionId || localStorage.getItem('currentSessionId');
      
      if (existingSessionId) {
        console.log(`Using existing session: ${existingSessionId}`);
        sessionManager.sessionId = existingSessionId;
        localStorage.setItem('currentSessionId', existingSessionId);
        if (progressCallback) progressCallback(20, 'Using existing session...', 'Session ready - 1 second');
      } else {
        console.log('Creating new session and starting scrape...');
        if (progressCallback) progressCallback(10, 'Initializing...', 'Creating new session - 2-3 seconds');

        // Create new session on server
        this.abortController = new AbortController();
        const resp = await fetch(`${sessionManager.apiEndpoint}/create`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
          signal: this.abortController.signal
        });

        if (!resp.ok) {
          const errText = await resp.text().catch(() => '');
          console.error(`Session creation failed: ${resp.status} - ${errText}`);
          throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
        }

        const json = await resp.json();
        if (!(json && json.success && json.session)) {
          throw new Error(json.error || 'Failed to create session');
        }

        sessionManager.sessionId = json.session.id;
        sessionManager.currentSession = json.session;
        localStorage.setItem('currentSessionId', sessionManager.sessionId);
        createdNewSession = true;
        if (progressCallback) progressCallback(20, 'Session ready, validating URL...', 'Session created - 1 second');
      }

      if (progressCallback) progressCallback(30, 'Connecting to Instagram...', 'Validating URL - 2 seconds');

      // Prepare Apify input
      const input = {
        directUrls: [cleanUrl],
        resultsType: 'posts',
        resultsLimit: 200,
        searchType: 'hashtag',
        searchLimit: 1,
        addParentData: false
      };

      console.log(`Apify input: ${JSON.stringify(input, null, 2)}`);
      if (progressCallback) progressCallback(50, 'Processing post data...', 'Fetching Instagram data - 3-5 seconds');

      // Create abort controller for this request
      this.abortController = new AbortController();

      // Add userId to input for image downloads
      const userId = (sessionManager && typeof sessionManager.getUserId === 'function')
        ? sessionManager.getUserId()
        : 'default';
      const inputWithUserId = {
        ...input,
        userId: userId,
        // Pass optional custom Apify token if enabled in settings
        useCustomApifyToken: !!(window.userSettingsManager && window.userSettingsManager.settings?.useCustomApifyToken),
        apifyToken: (window.userSettingsManager && window.userSettingsManager.settings?.useCustomApifyToken)
          ? (window.userSettingsManager.settings.apifyToken || '')
          : undefined
      };

      // Make scraping request
      const scrapeResponse = await fetch(this.apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(inputWithUserId),
        signal: this.abortController.signal
      });

      if (progressCallback) progressCallback(70, 'Downloading images...', 'Processing images - 2-3 seconds');

      if (!scrapeResponse.ok) {
        const errorData = await scrapeResponse.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || errorData.message || `HTTP ${scrapeResponse.status} error`);
      }

      const scrapeResult = await scrapeResponse.json();
      if (progressCallback) progressCallback(90, 'Finalizing...', 'Preparing results - 1 second');

      if (scrapeResult.success && scrapeResult.data) {
        console.log('Instagram data retrieved successfully');
        console.log(`Apify run completed: ${scrapeResult.data.runId || 'unknown'}`);
        console.log(`Dataset ID: ${scrapeResult.data.datasetId || 'unknown'}`);
        console.log(`Processing time: ${scrapeResult.data.processingTime || 'unknown'}ms`);
        
        if (progressCallback) progressCallback(100, 'Complete!', 'All done!');
        return scrapeResult.data;
      } else {
        console.error('Failed to retrieve Instagram data');
        const errorMsg = scrapeResult.error || 'Failed to retrieve Instagram data';
        if (errorCallback) errorCallback(errorMsg);
        return null;
      }

    } catch (error) {
      if (error.name === 'AbortError') {
        console.log('Scraping request was aborted');
        return null;
      } else {
        console.error(`Scraping error: ${error.message}`);
        this.handleScrapeError(error, errorCallback);
        return null;
      }
    } finally {
      // Reset abort controller
      this.abortController = null;
    }
  }

  /**
   * Handle scraping errors with user-friendly messages
   */
  handleScrapeError(error, errorCallback) {
    let userMessage = 'An error occurred while scraping Instagram data';
    const msg = (error && error.message) ? error.message : '';

    if (
      msg.includes('This content may be inappropriate') ||
      msg.includes('Log in to continue') ||
      msg.includes('unavailable for certain audiences') ||
      msg.includes('age-restricted') ||
      msg.includes('IG_CONTENT_RESTRICTED')
    ) {
      userMessage = 'This post is restricted for certain audiences and requires you to log in to Instagram. It cannot be processed.';
    } else if (msg.includes('401')) {
      userMessage = 'Authentication failed. Please check API configuration.';
    } else if (msg.includes('404')) {
      userMessage = 'Instagram post not found or invalid URL.';
    } else if (msg.includes('Not found') || msg.includes('not found')) {
      userMessage = 'Instagram post not found. Please check the URL and try again.';
    } else if (msg.includes('429')) {
      userMessage = 'Rate limit exceeded. Please try again later.';
    } else if (msg.includes('NetworkError') || msg.includes('Failed to fetch')) {
      userMessage = 'Network error. Please check your internet connection.';
    } else if (msg.includes('timeout')) {
      userMessage = 'Request timed out. Please try again.';
    }

    if (errorCallback) {
      errorCallback(userMessage);
    }
  }

  /**
   * Process Apify data and extract media items
   */
  processApifyData(apifyData) {
    console.log('Processing Apify data');
    
    const data = apifyData.data || apifyData;
    const results = data.results || [];

    if (results.length === 0) {
      console.warn('No results found');
      return { success: false, error: 'No Instagram data found for this URL' };
    }

    const processedResults = [];
    let allImages = [];

    results.forEach((item, index) => {
      const mediaItems = [];

      // Skip main image for carousel posts, show only child posts
        if (item.childPosts && item.childPosts.length > 0) {
          item.childPosts.forEach((child, childIndex) => {
            if (child.displayUrl || child.url) {
              const mediaItem = {
                type: child.type || 'image',
                url: child.publicPath || child.base64Data || child.displayUrl || child.url,
                publicPath: child.publicPath,
                base64Data: child.base64Data,
                caption: child.caption || item.caption || '',
                likes: this.formatLikes(child.likesCount || item.likesCount || 0),
                timestamp: child.timestamp || item.timestamp,
                id: `${item.id}_child_${childIndex}`,
                isChild: true,
                parentIndex: index
              };
              mediaItems.push(mediaItem);
              allImages.push({
                src: child.publicPath || child.base64Data || child.displayUrl || child.url,
                caption: child.caption || item.caption || '',
                type: child.type || 'image'
              });
            }
          });
        } else if (item.displayUrl || item.url) {
          // Single post
          const mediaItem = {
            type: item.type || 'image',
            url: item.publicPath || item.base64Data || item.displayUrl || item.url,
            publicPath: item.publicPath,
            base64Data: item.base64Data,
            caption: item.caption || '',
            likes: this.formatLikes(item.likesCount || 0),
            timestamp: item.timestamp,
            id: item.id || `post_${index}`,
            isChild: false,
            parentIndex: index
          };
          mediaItems.push(mediaItem);
          allImages.push({
            src: item.publicPath || item.base64Data || item.displayUrl || item.url,
            caption: item.caption || '',
            type: item.type || 'image'
          });
        }

      if (mediaItems.length > 0) {
        processedResults.push({
          originalItem: item,
          mediaItems: mediaItems,
          index: index
        });
      }
    });

    console.log(`Processed ${processedResults.length} posts with ${allImages.length} total images`);

    return {
      success: true,
      processedResults: processedResults,
      allImages: allImages,
      runInfo: {
        runId: data.runId,
        datasetId: data.datasetId,
        processingTime: data.processingTime
      }
    };
  }

  /**
   * Format likes count for display
   */
  formatLikes(likesCount) {
    if (!likesCount || likesCount === 0) return '0';
    
    if (likesCount >= 1000000) {
      return `${(likesCount / 1000000).toFixed(1)}M`;
    } else if (likesCount >= 1000) {
      return `${(likesCount / 1000).toFixed(1)}k`;
    } else {
      return likesCount.toString();
    }
  }

  /**
   * Abort current scraping request
   */
  abortScraping() {
    if (this.abortController) {
      console.log('Aborting scraping request');
      this.abortController.abort();
      this.abortController = null;
      return true;
    }
    return false;
  }

  /**
   * Check if scraping is currently in progress
   */
  isScraping() {
    return this.abortController !== null;
  }

  /**
   * Validate and prepare URL for scraping
   */
  prepareUrl(url) {
    if (!url || typeof url !== 'string') {
      return { valid: false, error: 'Invalid URL provided' };
    }

    const trimmedUrl = url.trim();
    
    if (!this.isValidInstagramUrl(trimmedUrl)) {
      return { 
        valid: false, 
        error: 'Please enter a valid Instagram post URL (e.g., https://www.instagram.com/p/POST_ID/)' 
      };
    }

    const cleanUrl = this.createCleanInstagramUrl(trimmedUrl);
    const postId = this.extractPostIdFromUrl(trimmedUrl);

    return {
      valid: true,
      originalUrl: trimmedUrl,
      cleanUrl: cleanUrl,
      postId: postId
    };
  }

  /**
   * Get scraping statistics
   */
  getStats() {
    return {
      isActive: this.isScraping(),
      apiEndpoint: this.apiEndpoint,
      hasAbortController: !!this.abortController
    };
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ScrapingManager;
}