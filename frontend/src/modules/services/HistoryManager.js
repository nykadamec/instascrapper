// History Manager - Optimized
// ============================================

// Performance monitoring
const PerformanceMetrics = {
    renderTimes: [],
    memoryUsage: [],
    
    recordRenderTime(duration) {
      this.renderTimes.push(duration);
      if (this.renderTimes.length > 10) this.renderTimes.shift();
    },
    
    recordMemoryUsage() {
      if (performance.memory) {
        this.memoryUsage.push({
          used: performance.memory.usedJSHeapSize,
          total: performance.memory.totalJSHeapSize,
          timestamp: Date.now()
        });
        if (this.memoryUsage.length > 5) this.memoryUsage.shift();
      }
    },
    
    getAverageRenderTime() {
      return this.renderTimes.reduce((a, b) => a + b, 0) / this.renderTimes.length || 0;
    }
  };
  
  // Optimized LRU Cache for history data
  class HistoryCache {
    constructor(maxSize = 50, maxSizeBytes = 20 * 1024 * 1024) {
      this.maxSize = maxSize;
      this.maxSizeBytes = maxSizeBytes;
      this.cache = new Map();
      this.currentSizeBytes = 0;
    }
    
    set(key, value) {
      const size = this._estimateSize(value);
      
      // Remove old entries if needed
      while (this.cache.size >= this.maxSize || this.currentSizeBytes + size > this.maxSizeBytes) {
        const firstKey = this.cache.keys().next().value;
        this.cache.delete(firstKey);
      }
      
      this.cache.set(key, { value, size, timestamp: Date.now() });
      this.currentSizeBytes += size;
    }
    
    get(key) {
      const item = this.cache.get(key);
      if (item) {
        // Move to end (LRU)
        this.cache.delete(key);
        this.cache.set(key, item);
        return item.value;
      }
      return null;
    }
    
    clear() {
      this.cache.clear();
      this.currentSizeBytes = 0;
    }
    
    _estimateSize(value) {
      return JSON.stringify(value).length * 2; // Rough estimate
    }
  }
  
  class HistoryManager {
    constructor() {
      console.log('HistoryManager constructor called');
  
      this.historyItems = [];
      this.maxHistoryItems = 50; // Limit history to 50 items
      this.apiEndpoint = '/api/history';
  
      // Performance optimizations
      this.loadTimeout = 10000; // 10 second timeout
      this.cacheTimestamp = null;
      this.cacheExpiry = 5 * 60 * 1000; // 5 minutes cache
      this.isLoading = false;
      
      // New performance features
      this.historyCache = new HistoryCache();
      this.abortController = null;
      this.historyImageObserver = null; // Lazy loading observer
  
      // Set default R2 bucket name immediately (will be updated by loadConfig)
      if (window.CLOUDFLARE_R2_PUBLIC_BUCKET === undefined) {
        window.CLOUDFLARE_R2_PUBLIC_BUCKET = 'instascrapper-data';
      }
  
      // Set default account ID immediately (will be updated by loadConfig)
      if (window.CLOUDFLARE_ACCOUNT_ID === undefined) {
        window.CLOUDFLARE_ACCOUNT_ID = 'fc177d2153a86a2a5b3f91eef89da2bc';
      }
  
      // Load configuration
      this.loadConfig();
  
      // Grid columns state: '2' | '3' | '4'
      try {
        const storedCols = localStorage.getItem('igdown_history_cols');
        this.historyGridCols = (storedCols === '2' || storedCols === '3' || storedCols === '4') ? storedCols : '3';
      } catch (_) {
        this.historyGridCols = '3';
      }
  
      // View mode state: 'grouped' | 'all'
      try {
        this.historyViewMode = localStorage.getItem('igdown_history_view') === 'all' ? 'all' : 'grouped';
      } catch (_) {
        this.historyViewMode = 'grouped';
      }
      
      // Enhanced DOM ready detection with performance monitoring
      const waitForTemplates = () => {
        this.initializeEventListeners();
        this.initializePerformanceMonitoring();
        this.loadHistoryFromServerOptimized();
      };
  
      const schedule = () => {
        const tabsExist = document.getElementById('historyContent');
        if (tabsExist) {
          waitForTemplates();
        } else {
          setTimeout(schedule, 50);
        }
      };
  
      if (window.templatesReady) {
        schedule();
      } else if (window.templatesReadyPromise instanceof Promise) {
        window.templatesReadyPromise.then(() => schedule());
      } else if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => schedule());
      } else {
        schedule();
      }
      
      // Cleanup on page unload
      this.setupCleanupHandlers();
    }
  
    // Load configuration from server
    async loadConfig() {
      if (this.abortController) {
        this.abortController.abort();
      }
      this.abortController = new AbortController();
      
      try {
        const response = await fetch('/config', {
          signal: this.abortController.signal,
          timeout: 5000
        });
        const config = await response.json();
        window.CLOUDFLARE_R2_PUBLIC_BUCKET = config.CLOUDFLARE_R2_PUBLIC_BUCKET;
        window.CLOUDFLARE_ACCOUNT_ID = config.CLOUDFLARE_ACCOUNT_ID;
        window.CLOUDFLARE_R2_PUBLIC_ENDPOINT = config.CLOUDFLARE_R2_PUBLIC_ENDPOINT;
        console.log('Configuration loaded:', config);
      } catch (error) {
        if (error.name !== 'AbortError') {
          console.warn('Failed to load configuration, using defaults:', error);
        }
        window.CLOUDFLARE_R2_PUBLIC_BUCKET = 'instascrapper-data';
        window.CLOUDFLARE_ACCOUNT_ID = 'fc177d2153a86a2a5b3f91eef89da2bc';
        window.CLOUDFLARE_R2_PUBLIC_ENDPOINT = 'https://data.insta.adamec.pro';
      }
    }
  
    // New: Performance monitoring setup
    initializePerformanceMonitoring() {
      // Track memory usage every 30 seconds
      setInterval(() => {
        PerformanceMetrics.recordMemoryUsage();
      }, 30000);
      
      // Cleanup old metrics
      setInterval(() => {
        if (this.historyCache.cache.size > this.maxHistoryItems * 1.5) {
          this.cleanupCache();
        }
      }, 60000);
    }
  
    // New: Cleanup handlers for memory management
    setupCleanupHandlers() {
      // Cleanup on page unload
      window.addEventListener('beforeunload', () => {
        this.cleanup();
      });
      
      // Cleanup when tab becomes inactive
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.pauseBackgroundTasks();
        } else {
          this.resumeBackgroundTasks();
        }
      });
    }
  
    // New: Cleanup method
    cleanup() {
      if (this.abortController) {
        this.abortController.abort();
      }
      this.historyCache.clear();
      
      // Clean up event listeners
      const historyGrid = document.getElementById('historyGrid');
      if (historyGrid) {
        historyGrid.removeEventListener('click', this.handleHistoryClick);
        historyGrid.removeEventListener('touchstart', this.handleTouchStart);
        historyGrid.removeEventListener('scroll', this.handleScroll);
      }
    }
  
    // New: Cache cleanup
    cleanupCache() {
      const now = Date.now();
      for (const [key, item] of this.historyCache.cache.entries()) {
        if (now - item.timestamp > this.cacheExpiry) {
          this.historyCache.cache.delete(key);
        }
      }
    }
  
    // New: Pause background tasks
    pauseBackgroundTasks() {
      // Stop any background loading/rendering
      if (this.abortController) {
        this.abortController.abort();
      }
    }
  
    // New: Resume background tasks
    resumeBackgroundTasks() {
      // Resume normal operation
      this.abortController = new AbortController();
    }
  
  
    // New: Create history element (separated from render method)
    createHistoryElement(item, index) {
      const div = document.createElement('div');
      div.className = 'post-item bg-neutral-900 rounded-xl overflow-hidden border border-neutral-800 hover:border-neutral-700 transition-all cursor-pointer group';
      div.dataset.index = index;
      div.dataset.postData = JSON.stringify(item);
      
      const firstImage = item.images && item.images.length > 0 ? item.images[0] : null;
      const timeAgo = this.getTimeAgo(item.searchedAt || item.timestamp);
      
      div.innerHTML = `
        <div class="aspect-square relative overflow-hidden">
          ${firstImage ? `
            <img data-src="${firstImage.r2Url || ''}"
                 alt="${this.getHistoryImageAlt(item, firstImage, 0)}"
                 class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 blur-sm lazy-image"
                 decoding="async"
                 width="300"
                 height="300" />
            <div class="w-full h-full bg-neutral-800 flex items-center justify-center" style="display: none;">
              <i data-lucide="image" class="w-8 h-8 text-neutral-600"></i>
            </div>
          ` : `
            <div class="w-full h-full bg-neutral-800 flex items-center justify-center">
              <i data-lucide="image" class="w-8 h-8 text-neutral-600"></i>
            </div>
          `}
          
          <div class="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
            <div class="absolute bottom-2 left-2 right-2">
              <div class="text-white text-xs font-medium mb-1 truncate">${item.username || 'Unknown'}</div>
              <div class="text-white/80 text-xs">${timeAgo}</div>
            </div>
          </div>
          
          ${item.images && item.images.length > 1 ? `
            <div class="absolute top-2 right-2 bg-black/60 backdrop-blur-sm rounded-full px-2 py-1">
              <div class="flex items-center gap-1 text-white text-xs">
                <i data-lucide="layers" class="w-3 h-3"></i>
                <span>${item.images.length}</span>
              </div>
            </div>
          ` : ''}
          
          <button class="delete-history-btn absolute top-2 left-2 bg-red-500/80 hover:bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all" data-item-id="${item.id}">
            <i data-lucide="x" class="w-3 h-3"></i>
          </button>
        </div>
      `;
      
      return div;
    }
  
    // Cache management
    isCacheValid() {
      if (!this.cacheTimestamp || !this.historyItems.length) {
        return false;
      }
      
      const now = Date.now();
      return (now - this.cacheTimestamp) < this.cacheExpiry;
    }
  
    updateCache() {
      this.cacheTimestamp = Date.now();
      // History is now stored only in history.json, no localStorage caching
    }
  
    clearCache() {
      this.cacheTimestamp = null;
      try {
        localStorage.removeItem('historyCache');
        localStorage.removeItem('historyCacheTimestamp');
      } catch (error) {
        console.warn('Failed to clear cache:', error);
      }
    }
  
    // Enhanced localStorage cache methods with error handling
    setCachedData(key, data) {
      try {
        // Check localStorage availability and size first
        if (!this.isLocalStorageAvailable()) {
          console.warn('localStorage not available');
          return false;
        }
  
        // Compress data before storing
        const compressedData = this.compressHistoryData(data);
        const dataString = JSON.stringify(compressedData);
        
        // Check if data size is reasonable (max 1MB for safety)
        if (dataString.length > 1000000) {
          console.warn('Data too large for localStorage, skipping cache');
          return false;
        }
  
        localStorage.setItem(key, dataString);
        localStorage.setItem(key + 'Timestamp', Date.now().toString());
        return true;
      } catch (error) {
        console.warn('Failed to cache data to localStorage:', error);
        // Try to free up space by clearing old data
        this.clearOldCacheData();
        return false;
      }
    }
  
    // Check if localStorage is available and has space
    isLocalStorageAvailable() {
      try {
        const test = '__localStorage_test__';
        localStorage.setItem(test, test);
        localStorage.removeItem(test);
        return true;
      } catch (e) {
        return false;
      }
    }
  
    // Get estimated localStorage usage
    getLocalStorageUsage() {
      let total = 0;
      try {
        for (let key in localStorage) {
          if (localStorage.hasOwnProperty(key)) {
            total += localStorage[key].length + key.length;
          }
        }
      } catch (e) {
        console.warn('Could not calculate localStorage usage:', e);
      }
      return total;
    }
  
    compressHistoryData(data) {
      if (!Array.isArray(data)) return data;
      
      return data.map(item => ({
        // Keep only essential fields
        id: item.id,
        url: item.url,
        username: item.username,
        timestamp: item.timestamp,
        type: item.type,
        // Compress caption/description
        caption: item.caption ? item.caption.substring(0, 200) : '',
        description: item.description ? item.description.substring(0, 300) : '',
        // Limit images drastically and remove base64 data
        images: item.images ? item.images.slice(0, 2).map(img => ({
          url: img.url,
          caption: img.caption ? img.caption.substring(0, 50) : '',
          // Never store base64 data in localStorage - too large
          isBase64: false
        })) : [],
        // Remove other potentially large fields
        likes: item.likes || 0,
        comments: item.comments || 0
      }));
    }
  
    clearOldCacheData() {
      try {
        const keysToRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && (key.endsWith('Cache') || key.endsWith('CacheTimestamp'))) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach(key => localStorage.removeItem(key));
        console.log('Cleared old cache data');
      } catch (error) {
        console.warn('Failed to clear old cache data:', error);
      }
    }
  
    // TODO: Add more aggressive cleanup method
    performAggressiveCleanup() {
      try {
        console.log('Performing aggressive localStorage cleanup...');
        
        // Clear all cache data
        this.clearOldCacheData();
        
        // Clear other potential large data
        const keysToCheck = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key) keysToCheck.push(key);
        }
        
        // Remove large items (except our history)
        keysToCheck.forEach(key => {
          if (key !== 'igdown_history' && key !== 'igdown_history_timestamp') {
            try {
              const value = localStorage.getItem(key);
              if (value && value.length > 100000) { // Remove items larger than 100KB
                localStorage.removeItem(key);
                console.log(`Removed large localStorage item: ${key}`);
              }
            } catch (e) {
              // If we can't read it, remove it
              localStorage.removeItem(key);
              console.log(`Removed unreadable localStorage item: ${key}`);
            }
          }
        });
        
        console.log('Aggressive cleanup completed');
      } catch (error) {
        console.warn('Failed to perform aggressive cleanup:', error);
      }
    }
  
    // TODO: Add storage monitoring
    getStorageInfo() {
      try {
        let totalSize = 0;
        let itemCount = 0;
        
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key) {
            const value = localStorage.getItem(key);
            if (value) {
              totalSize += key.length + value.length;
              itemCount++;
            }
          }
        }
        
        return {
          totalSize,
          itemCount,
          totalSizeMB: (totalSize / (1024 * 1024)).toFixed(2),
          // Estimate available space (most browsers limit to ~5-10MB)
          estimatedLimit: 5 * 1024 * 1024, // 5MB
          usagePercent: ((totalSize / (5 * 1024 * 1024)) * 100).toFixed(1)
        };
      } catch (error) {
        console.warn('Failed to get storage info:', error);
        return { totalSize: 0, itemCount: 0, totalSizeMB: '0', estimatedLimit: 0, usagePercent: '0' };
      }
    }
  
    getCachedData(key) {
      try {
        const data = localStorage.getItem(key);
        const timestamp = localStorage.getItem(key + 'Timestamp');
        
        if (!data || !timestamp) return null;
        
        const age = Date.now() - parseInt(timestamp);
        if (age < 10 * 60 * 1000) {
          return JSON.parse(data);
        }
        
        // Clean up old cache
        localStorage.removeItem(key);
        localStorage.removeItem(key + 'Timestamp');
        return null;
      } catch (error) {
        console.warn('Failed to load cached data from localStorage:', error);
        return null;
      }
    }
  
    initializeEventListeners() {
      // Clear history button
      document.addEventListener('click', (e) => {
        if (e.target.closest('#clearHistoryBtn')) {
          // Add click effect
          const btn = e.target.closest('#clearHistoryBtn');
          this.addClickEffect(btn);
          
          (async () => {
            try {
              const scraper = window.FrontendScraper && typeof window.FrontendScraper.getInstance === 'function'
                ? window.FrontendScraper.getInstance() : null;
              const ui = scraper ? scraper.uiManager : (window.uiManager || new UIManager());
              const ok = await ui.showConfirmDialog({
                // NOTE: Localized confirm for clearing all history
                title: (window.t ? t('history.deleteTitle') : 'Delete history'),
                message: (window.t ? t('history.deleteMsg') : 'Are you sure you want to clear all search history?'),
                okText: (window.t ? t('history.deleteOk') : 'Delete'),
                cancelText: (window.t ? t('history.deleteCancel') : 'Cancel'),
                variant: 'danger'
              });
              if (ok) {
                this.clearHistory();
              }
            } catch (_) {
              if (confirm(window.t ? t('history.deleteMsg') : 'Are you sure you want to clear all search history?')) {
                this.clearHistory();
              }
            }
          })();
        }
  
        // Toggle history view button
        if (e.target.closest('#toggleHistoryViewBtn')) {
          const btn = e.target.closest('#toggleHistoryViewBtn');
          this.addClickEffect(btn);
          this.historyViewMode = this.historyViewMode === 'grouped' ? 'all' : 'grouped';
          try { localStorage.setItem('igdown_history_view', this.historyViewMode); } catch (_) {}
          this.updateHistoryViewToggleUi();
          this.renderHistory();
        }
  
        // Toggle history columns button (2/3/4)
        if (e.target.closest('#toggleHistoryColsBtn')) {
          const btn = e.target.closest('#toggleHistoryColsBtn');
          this.addClickEffect(btn);
          // Cycle 2 -> 3 -> 4 -> 2
          if (this.historyGridCols === '2') {
            this.historyGridCols = '3';
          } else if (this.historyGridCols === '3') {
            this.historyGridCols = '4';
          } else {
            this.historyGridCols = '2';
          }
          try { localStorage.setItem('igdown_history_cols', this.historyGridCols); } catch (_) {}
          this.updateHistoryGridColsUi();
        }
  
        // Delete individual history item
        if (e.target.closest('.delete-history-btn')) {
          const itemId = e.target.closest('.delete-history-btn').dataset.itemId;
          this.removeHistoryItem(itemId);
        }
  
        // Open history item in fullscreen
        if (e.target.closest('#historyGrid .post-item')) {
          const postItem = e.target.closest('.post-item');
          const postData = JSON.parse(postItem.dataset.postData);
          
          if (postData.images && postData.images.length > 0) {
            // NOTE: Using the new direct method instead of the problematic openHistoryInFullscreen
            this.openHistoryInFullscreenDirect(postData);
          }
        }
      });
    }
  
    updateHistoryGridColsUi() {
      try {
        const btn = document.getElementById('toggleHistoryColsBtn');
        const label = btn ? btn.querySelector('.btn-text') : null;
        if (label) { label.textContent = this.historyGridCols; }
        const grid = document.getElementById('historyGrid');
        if (grid) {
          grid.classList.remove('grid-cols-2', 'grid-cols-3', 'grid-cols-4');
          grid.classList.add(`grid-cols-${this.historyGridCols}`);
        }
        if (typeof lucide !== 'undefined' && lucide.createIcons) { lucide.createIcons(); }
      } catch (_) {}
    }
  
    updateHistoryViewToggleUi() {
      try {
        const btn = document.getElementById('toggleHistoryViewBtn');
        if (!btn) return;
        const icon = btn.querySelector('i[data-lucide]');
        const label = btn.querySelector('.btn-text');
        if (this.historyViewMode === 'grouped') {
          if (icon) icon.setAttribute('data-lucide', 'layers');
          if (label) label.textContent = (window.t ? t('history.viewGrouped') : 'Grouped');
        } else {
          if (icon) icon.setAttribute('data-lucide', 'grid');
          if (label) label.textContent = (window.t ? t('history.viewAll') : 'All images');
        }
        if (typeof lucide !== 'undefined' && lucide.createIcons) {
          lucide.createIcons();
        }
      } catch (_) {}
    }
  
    openHistoryInFullscreenAtIndex(postData, imageIndex = 0) {
      // Convert history images to the format expected by fullscreen modal
      const convertedImages = postData.images.map(image => ({
        src: image.localPath || image.dataUrl || image.url,
        caption: image.caption || 'Instagram Image',
        isBase64: !!image.dataUrl
      }));
  
      // Wait for frontendScraper to be available
      const waitForScraper = (attempts = 0) => {
        if (window.frontendScraper && typeof window.frontendScraper.showFullscreenModal === 'function') {
          // Use the same fullscreen logic as other posts
          const originalImages = window.frontendScraper.allImages || [];
          const originalIndex = window.frontendScraper.currentImageIndex || 0;
  
          window.frontendScraper.allImages = convertedImages;
          window.frontendScraper.currentImageIndex = imageIndex;
          window.frontendScraper.showFullscreenModal(imageIndex);
  
          // Restore original images when modal closes
          const modal = document.getElementById('fullscreenModal');
          const closeHandler = () => {
            window.frontendScraper.allImages = originalImages;
            window.frontendScraper.currentImageIndex = originalIndex;
            modal.removeEventListener('click', closeHandler);
          };
          if (modal) {
            modal.addEventListener('click', closeHandler);
          }
        } else if (attempts < 50) {
          setTimeout(() => waitForScraper(attempts + 1), 100);
        }
      };
      waitForScraper();
    }
  
    openHistoryInFullscreen(postData) {
      // Convert history images to the format expected by fullscreen modal
      const convertedImages = postData.images.map(image => ({
        src: image.localPath || image.dataUrl || image.url,
        caption: image.caption || 'Instagram Image',
        isBase64: !!image.dataUrl
      }));
  
      // Wait for frontendScraper to be available
      const waitForScraper = (attempts = 0) => {
        if (window.frontendScraper && typeof window.frontendScraper.showFullscreenModal === 'function') {
          // Use the same fullscreen logic as other posts
          const originalImages = window.frontendScraper.allImages || [];
          const originalIndex = window.frontendScraper.currentImageIndex || 0;
  
          window.frontendScraper.allImages = convertedImages;
          window.frontendScraper.currentImageIndex = 0;
          window.frontendScraper.showFullscreenModal(0);
  
          // Restore original images when modal closes
          const modal = document.getElementById('fullscreenModal');
          const closeHandler = () => {
            window.frontendScraper.allImages = originalImages;
            window.frontendScraper.currentImageIndex = originalIndex;
            modal.removeEventListener('click', closeHandler);
            document.removeEventListener('keydown', keyHandler);
          };
  
          const keyHandler = (e) => {
            if (e.key === 'Escape') {
              closeHandler();
            }
          };
  
          setTimeout(() => {
            const closeBtn = document.getElementById('closeModal');
            if (closeBtn) {
              closeBtn.addEventListener('click', closeHandler, { once: true });
            }
            document.addEventListener('keydown', keyHandler);
          }, 100);
        } else if (attempts < 10) {
          // Retry with exponential backoff (200ms, 400ms, 800ms, etc. up to 5000ms)
          const delay = Math.min(200 * Math.pow(2, attempts), 5000);
          setTimeout(() => waitForScraper(attempts + 1), delay);
        } else {
          console.error('FrontendScraper not available or showFullscreenModal method missing after 10 attempts');
          // Fallback: open first image in new tab
          if (convertedImages.length > 0) {
            window.open(convertedImages[0].src, '_blank');
          }
        }
      };
  
      waitForScraper();
    }
  
    /**
     * Open history in fullscreen modal using ModalManager directly
     * TODO: This is the new improved method that doesn't depend on FrontendScraper
     * @param {Object} postData - Post data containing images
     */
    openHistoryInFullscreenDirect(postData, startIndex = 0) {
      try {
        // Convert history images to the format expected by fullscreen modal
        // Backend always provides r2Url now
        const convertedImages = postData.images.map(image => {
          const imageSrc = image.r2Url || image.url || '';
          
          if (image.r2Url) {
            console.debug('Using R2 URL for modal:', imageSrc);
          } else {
            console.warn('No R2 URL found, using fallback:', imageSrc);
          }
          
          return {
            src: imageSrc,
            caption: image.caption || (window.t ? t('modal.instagramImage') : 'Instagram Image'),
            isBase64: false
          };
        });
  
        console.log('History fullscreen modal - converted images:', convertedImages.length);
        console.log('First image src:', convertedImages[0]?.src);
        console.log('First image caption:', convertedImages[0]?.caption);
  
        // Try to get ModalManager instance directly from FrontendScraper
        let modalManager = null;
        
        // First try to get from FrontendScraper singleton
        if (window.FrontendScraper && typeof window.FrontendScraper.getInstance === 'function') {
          const scraperInstance = window.FrontendScraper.getInstance();
          if (scraperInstance && scraperInstance.modalManager) {
            modalManager = scraperInstance.modalManager;
          }
        }
  
        // Fallback: try to find modal elements directly and create a simple modal handler
        if (!modalManager) {
          console.warn('ModalManager not found, using direct modal manipulation');
          this.openHistoryInFullscreenFallback(convertedImages);
          return;
        }
  
        // Use ModalManager to show the modal
        modalManager.setImages(convertedImages);
        const safeIndex = (typeof startIndex === 'number' && startIndex >= 0 && startIndex < convertedImages.length) ? startIndex : 0;
        modalManager.showModal(safeIndex);
  
        console.log('Fullscreen modal opened successfully using ModalManager');
  
      } catch (error) {
        console.error('Error opening fullscreen modal:', error);
        // Fallback: open first image in new tab
        if (postData.images && postData.images.length > 0) {
          const firstImage = postData.images[0];
          const imageUrl = firstImage.r2Url || firstImage.url;
          if (imageUrl) {
            window.open(imageUrl, '_blank');
          }
        }
      }
    }
  
    /**
     * Fallback method for opening fullscreen modal when ModalManager is not available
     * FIXME: This is a temporary fallback - should be removed once ModalManager is properly initialized
     * @param {Array} convertedImages - Array of converted image objects
     */
    openHistoryInFullscreenFallback(convertedImages) {
      const modal = document.getElementById('fullscreenModal');
      const modalImage = document.getElementById('modalImage');
      const modalCounter = document.getElementById('modalCounter');
      const closeBtn = document.getElementById('closeModal');
  
      if (!modal || !modalImage) {
        console.error('Fullscreen modal elements not found in DOM');
        // Open first image in new tab as last resort
        if (convertedImages.length > 0) {
          window.open(convertedImages[0].src, '_blank');
        }
        return;
      }
  
      // Set up basic modal functionality
      let currentIndex = 0;
      
      const showImage = (index) => {
        if (index >= 0 && index < convertedImages.length) {
          const image = convertedImages[index];
          modalImage.src = image.src;
          modalImage.alt = image.caption || (window.t ? t('modal.instagramImage') : 'Instagram Image');
          
          if (modalCounter) {
            modalCounter.textContent = `${index + 1} / ${convertedImages.length}`;
          }
          
          currentIndex = index;
        }
      };
  
      // Show modal
      modal.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
      
      // Show first image
      showImage(0);
  
      // Set up close handler
      const closeHandler = () => {
        modal.classList.add('hidden');
        document.body.style.overflow = '';
        
        // Remove event listeners
        if (closeBtn) closeBtn.removeEventListener('click', closeHandler);
        document.removeEventListener('keydown', keyHandler);
        modal.removeEventListener('click', backgroundClickHandler);
      };
  
      const keyHandler = (e) => {
        switch(e.key) {
          case 'Escape':
            closeHandler();
            break;
          case 'ArrowLeft':
            if (currentIndex > 0) showImage(currentIndex - 1);
            break;
          case 'ArrowRight':
            if (currentIndex < convertedImages.length - 1) showImage(currentIndex + 1);
            break;
        }
      };
  
      const backgroundClickHandler = (e) => {
        if (e.target === modal) {
          closeHandler();
        }
      };
  
      // Add event listeners
      if (closeBtn) closeBtn.addEventListener('click', closeHandler);
      document.addEventListener('keydown', keyHandler);
      modal.addEventListener('click', backgroundClickHandler);
  
      console.log('Fallback fullscreen modal opened successfully');
    }
  
    // Helper method for click effects
    addClickEffect(button) {
      if (!button) return;
      
      button.classList.add('clicked');
      setTimeout(() => {
        button.classList.remove('clicked');
      }, 150);
    }
  
    escapeHtmlAttribute(value) {
      if (value === null || value === undefined) return '';
      return String(value)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }
  
    getImageDimensions(image) {
      const fallbackSize = 1080;
      if (!image) {
        return { width: fallbackSize, height: fallbackSize };
      }
      const width = Number(image.width) || fallbackSize;
      const height = Number(image.height) || fallbackSize;
      return { width, height };
    }
  
    getHistoryImageAlt(item, image, index = 0) {
      const baseUser = (item && item.username && item.username !== 'Unknown') ? item.username : 'Instagram user';
      const caption = image && typeof image.caption === 'string' ? image.caption.trim() : '';
      if (caption) {
        return `${baseUser}: ${caption.substring(0, 120)}`;
      }
      if (item && typeof item.caption === 'string' && item.caption.trim()) {
        return `${baseUser}: ${item.caption.trim().substring(0, 120)}`;
      }
      const timeAgo = this.getTimeAgo(item?.searchedAt || item?.timestamp);
      return `${baseUser} history image ${index + 1}, saved ${timeAgo}`;
    }
  
    getHistorySizesAttribute() {
      if (this.historyGridCols === '4') {
        return '(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw';
      }
      if (this.historyGridCols === '2') {
        return '(min-width: 1280px) 50vw, (min-width: 768px) 50vw, 100vw';
      }
      // default for 3 columns
      return '(min-width: 1280px) 33vw, (min-width: 768px) 50vw, 100vw';
    }
  
    getHistoryPriorityCap() {
      const parsed = parseInt(this.historyGridCols, 10);
      const columns = Math.min(4, Math.max(2, isNaN(parsed) ? 3 : parsed));
      return columns * 2;
    }
  
    renderHistory() {
      const startTime = performance.now();
      console.log('renderHistory called, items count:', this.historyItems.length);
      
      const historyGrid = document.getElementById('historyGrid');
      const emptyState = document.getElementById('emptyHistoryState');
  
      if (!historyGrid) {
        console.error('historyGrid element not found in DOM');
        const alternativeGrid = document.querySelector('.history-grid, [data-history-grid], .post-grid');
        if (alternativeGrid) {
          console.log('Found alternative history grid element');
          alternativeGrid.id = 'historyGrid';
          return this.renderHistory();
        }
        return;
      }
  
      // Don't render during loading
      if (this.isLoading) {
        console.log('History is loading, skipping render');
        return;
      }
  
      // Handle empty state
      if (this.historyItems.length === 0) {
        console.log('No history items, showing empty state');
        historyGrid.innerHTML = '';
        if (emptyState) {
          emptyState.classList.remove('hidden');
          emptyState.style.display = 'block';
        }
        return;
      }
  
      if (emptyState) {
        emptyState.classList.add('hidden');
        emptyState.style.display = 'none';
      }
  
      // Ensure historyGrid is visible
      historyGrid.style.display = 'grid';
      historyGrid.classList.remove('hidden');
  
      // Apply current grid columns setting
      this.updateHistoryGridColsUi();
  
      // Render all items
      this.renderAllItems();
  
      // Update toggle button UI after render
      this.updateHistoryViewToggleUi();
  
      // Initialize lazy loading for history images
      this.initializeHistoryLazyLoading();
      
      const renderTime = performance.now() - startTime;
      PerformanceMetrics.recordRenderTime(renderTime);
      console.log(`History rendered in ${renderTime.toFixed(2)}ms`);
    }
  
  
    // New: Render all items (for small lists)
    renderAllItems() {
      const startTime = performance.now();
      const historyGrid = document.getElementById('historyGrid');
      if (!historyGrid) return;
  
      const fragment = document.createDocumentFragment();
      const sizesAttr = this.getHistorySizesAttribute();
      let remainingPrioritySlots = this.getHistoryPriorityCap();
  
      if (this.historyViewMode === 'all') {
        // All images mode: render each image as separate item
        this.historyItems.forEach((item, itemIndex) => {
          if (!item || !item.id || !item.images || item.images.length === 0) return;
  
          item.images.forEach((image, imageIndex) => {
            const element = this.createAllImagesElement(item, image, itemIndex, imageIndex, sizesAttr, remainingPrioritySlots);
            if (element) {
              fragment.appendChild(element);
              if (remainingPrioritySlots > 0) remainingPrioritySlots--;
            }
          });
        });
      } else {
        // Grouped mode: render one item per post (default behavior)
        this.historyItems.forEach((item, index) => {
          if (!item || !item.id) return;
  
          const element = this.createOptimizedHistoryElement(item, index, sizesAttr, remainingPrioritySlots);
          if (element) {
            fragment.appendChild(element);
            if (remainingPrioritySlots > 0) remainingPrioritySlots--;
          }
        });
      }
  
      historyGrid.innerHTML = '';
      historyGrid.appendChild(fragment);
  
      // Re-initialize Lucide icons for new elements
      if (typeof lucide !== 'undefined' && lucide.createIcons) {
        lucide.createIcons();
      }
  
      console.log(`${this.historyViewMode === 'all' ? 'All images' : 'Grouped'} view rendered in ${(performance.now() - startTime).toFixed(2)}ms`);
    }
  
    // New: Create all images element (one per image)
    createAllImagesElement(item, image, itemIndex, imageIndex, sizesAttr, remainingPrioritySlots) {
      const timeAgo = this.getTimeAgo(item.searchedAt || item.timestamp);
      const imageUrl = image.r2Url || '';
      const altText = this.getHistoryImageAlt(item, image, imageIndex);
      const fetchPriorityAttr = remainingPrioritySlots > 0 ? ' fetchpriority="high"' : '';
  
      const div = document.createElement('div');
      div.className = 'post-item bg-neutral-900 rounded-xl overflow-hidden border border-neutral-800 hover:border-neutral-700 transition-all cursor-pointer group';
      div.dataset.postData = JSON.stringify(item);
      div.dataset.imageIndex = imageIndex;
  
      div.innerHTML = `
        <div class="aspect-square relative overflow-hidden">
          <img data-src="${imageUrl}"
               alt="${altText}"
               class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 blur-sm lazy-image"
               decoding="async"
               width="300"
               height="300"
               sizes="${sizesAttr}"${fetchPriorityAttr} />
          <div class="w-full h-full bg-neutral-800 flex items-center justify-center" style="display: none;">
            <i data-lucide="image" class="w-8 h-8 text-neutral-600"></i>
          </div>
  
          <div class="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
            <div class="absolute bottom-2 left-2 right-2">
              <div class="text-white text-xs font-medium mb-1 truncate">${item.username || 'Unknown'}</div>
              <div class="text-white/80 text-xs">${timeAgo}</div>
              ${item.images && item.images.length > 1 ? `<div class="text-white/60 text-xs">${imageIndex + 1}/${item.images.length}</div>` : ''}
            </div>
          </div>
        </div>
      `;
  
      // Add click handler to open in fullscreen
      div.addEventListener('click', () => {
        this.openHistoryInFullscreenAtIndex(item, imageIndex);
      });
  
      return div;
    }
  
    // New: Create optimized history element
    createOptimizedHistoryElement(item, index, sizesAttr, remainingPrioritySlots) {
      const firstImage = item.images && item.images.length > 0 ? item.images[0] : null;
      const timeAgo = this.getTimeAgo(item.searchedAt || item.timestamp);
      
      const div = document.createElement('div');
      div.className = 'post-item bg-neutral-900 rounded-xl overflow-hidden border border-neutral-800 hover:border-neutral-700 transition-all cursor-pointer group';
      div.dataset.index = index;
      div.dataset.postData = JSON.stringify(item);
      
      // Use template literals for better performance
      let imageUrl = '';
      if (firstImage?.r2Url) {
        imageUrl = firstImage.r2Url;
      }
      
      const altText = this.getHistoryImageAlt(item, firstImage, 0);
      const fetchPriorityAttr = remainingPrioritySlots > 0 ? ' fetchpriority="high"' : '';
      
      div.innerHTML = `
        <div class="aspect-square relative overflow-hidden">
          ${firstImage ? `
            <img data-src="${imageUrl}"
                 alt="${altText}"
                 class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 blur-sm lazy-image"
                 decoding="async"
                 width="300"
                 height="300"
                 sizes="${sizesAttr}"${fetchPriorityAttr} />
            <div class="w-full h-full bg-neutral-800 flex items-center justify-center" style="display: none;">
              <i data-lucide="image" class="w-8 h-8 text-neutral-600"></i>
            </div>
          ` : `
            <div class="w-full h-full bg-neutral-800 flex items-center justify-center">
              <i data-lucide="image" class="w-8 h-8 text-neutral-600"></i>
            </div>
          `}
          
          <div class="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
            <div class="absolute bottom-2 left-2 right-2">
              <div class="text-white text-xs font-medium mb-1 truncate">${item.username || 'Unknown'}</div>
              <div class="text-white/80 text-xs">${timeAgo}</div>
            </div>
          </div>
          
          ${item.images && item.images.length > 1 ? `
            <div class="absolute top-2 right-2 bg-black/60 backdrop-blur-sm rounded-full px-2 py-1">
              <div class="flex items-center gap-1 text-white text-xs">
                <i data-lucide="layers" class="w-3 h-3"></i>
                <span>${item.images.length}</span>
              </div>
            </div>
          ` : ''}
          
          <button class="delete-history-btn absolute top-2 left-2 bg-red-500/80 hover:bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all" data-item-id="${item.id}">
            <i data-lucide="x" class="w-3 h-3"></i>
          </button>
        </div>
      `;
      
      return div;
    }
  
    // Initialize lazy loading for history images using Intersection Observer
    initializeHistoryLazyLoading() {
      if (!('IntersectionObserver' in window)) {
        console.warn('IntersectionObserver not supported, lazy loading disabled');
        // Fallback: load all images immediately
        const historyGrid = document.getElementById('historyGrid');
        if (historyGrid) {
          historyGrid.querySelectorAll('img[data-src]').forEach(img => {
            this.loadLazyImage(img);
          });
        }
        return;
      }
  
      // Disconnect existing observer to prevent duplicates
      if (this.historyImageObserver) {
        this.historyImageObserver.disconnect();
      }
  
      // Create optimized Intersection Observer with better performance
      this.historyImageObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const img = entry.target;
            
            // Add loading state
            img.classList.add('loading');
            
            // Load image with slight delay for smoother UX
            requestAnimationFrame(() => {
              this.loadLazyImage(img);
            });
            
            // Stop observing once loaded
            this.historyImageObserver.unobserve(img);
          }
        });
      }, {
        rootMargin: '200px', // Larger preload area for better UX
        threshold: 0.01 // Load as soon as any part is visible
      });
  
      // Observe all lazy images in history grid
      const historyGrid = document.getElementById('historyGrid');
      if (historyGrid) {
        const lazyImages = historyGrid.querySelectorAll('img[data-src]');
        lazyImages.forEach((img, index) => {
          // Add small delay for progressive loading
          setTimeout(() => {
            if (img && img.dataset.src) {
              this.historyImageObserver.observe(img);
            }
          }, index * 50); // Stagger loading by 50ms per image
        });
      }
    }
  
    // Load lazy image by setting src from data-src
    loadLazyImage(img) {
      if (!img || !img.dataset.src) return;
  
      const src = img.dataset.src;
      const srcset = img.dataset.srcset;
  
      // Add loading indicator
      img.classList.add('loading');
      
      // Create new image object to preload
      const tempImg = new Image();
      
      tempImg.onload = () => {
        // Set loading source
        if (srcset) {
          img.srcset = srcset;
        }
        img.src = src;
  
        // Remove data attributes
        delete img.dataset.src;
        delete img.dataset.srcset;
        
        // Remove loading state and add smooth transition
        img.classList.remove('loading', 'blur-sm');
        img.classList.add('transition-all', 'duration-500', 'ease-out');
        
        // Add subtle fade-in effect
        img.style.opacity = '0';
        requestAnimationFrame(() => {
          img.style.opacity = '1';
        });
      };
      
      tempImg.onerror = () => {
        console.warn('Failed to load lazy image:', src);
        img.classList.remove('loading');
        
        // Hide the image and show fallback with animation
        img.style.opacity = '0';
        setTimeout(() => {
          img.style.display = 'none';
          const fallback = img.nextElementSibling;
          if (fallback) {
            fallback.style.display = 'flex';
            fallback.classList.add('animate-fade-in');
          }
        }, 300);
      };
      
      // Start loading
      tempImg.src = src;
      if (srcset) {
        tempImg.srcset = srcset;
      }
    }
  
    // Add method to attach event listeners to history items
    attachHistoryEventListeners() {
      const historyGrid = document.getElementById('historyGrid');
      if (!historyGrid) return;
  
      // Add click listeners for post items
      historyGrid.addEventListener('click', (e) => {
        const postItem = e.target.closest('.post-item');
        const deleteBtn = e.target.closest('.delete-history-btn');
  
        if (deleteBtn) {
          e.stopPropagation();
          const itemId = deleteBtn.dataset.itemId;
          if (itemId) {
            this.removeHistoryItem(itemId);
          }
        } else if (postItem) {
          try {
            const postData = JSON.parse(postItem.dataset.postData);
            const imgIdxAttr = postItem.getAttribute('data-image-index');
            const startIndex = imgIdxAttr ? parseInt(imgIdxAttr, 10) : 0;
            // NOTE: Using the new direct method instead of the problematic openHistoryInFullscreen
            this.openHistoryInFullscreenDirect(postData, isNaN(startIndex) ? 0 : startIndex);
          } catch (error) {
            console.error('Error parsing post data:', error);
          }
        }
      });
  
      // Long-press to open action sheet on touch devices
      let longPressTimer = null;
      let longPressEffectTimer = null;
      let longPressTarget = null;
      let longPressTriggered = false;
      let touchStartTs = 0;
      let touchStartX = 0;
      let touchStartY = 0;
      let touchMoved = false;
      const LONG_PRESS_MS = 700;
  
      const addFluidOverlay = (postItem) => {
        try {
          if (postItem.querySelector('.longpress-fluid')) return;
          const fluid = document.createElement('div');
          fluid.className = 'longpress-fluid';
          fluid.innerHTML = '<div class="blob blob-1"></div><div class="blob blob-2"></div><div class="blob blob-3"></div>';
          // Ensure container is positioned and above image
          const container = postItem.querySelector('.aspect-square.relative') || postItem.firstElementChild || postItem;
          try {
            const style = window.getComputedStyle(container);
            if (style.position === 'static') {
              container.style.position = 'relative';
            }
            // Raise overlay above image but below delete button (which is top-2 left-2)
            container.style.zIndex = (parseInt(container.style.zIndex || '0', 10) + 0).toString();
          } catch (_) {}
          container.appendChild(fluid);
          requestAnimationFrame(() => { fluid.style.opacity = '1'; });
        } catch (_) {}
      };
  
      const removeFluidOverlay = (postItem) => {
        try {
          const fluid = postItem.querySelector('.longpress-fluid');
          if (fluid) {
            fluid.style.opacity = '0';
            setTimeout(() => { try { fluid.remove(); } catch (_) {} }, 120);
          }
        } catch (_) {}
      };
  
      const startPress = (target, itemId, postData) => {
        clearTimeout(longPressTimer);
        clearTimeout(longPressEffectTimer);
        longPressTarget = { itemId, postData, element: target };
        longPressTriggered = false;
        // Visual feedback shortly after press begins
        longPressEffectTimer = setTimeout(() => {
          try { target && target.classList.add('longpress-active'); } catch (_) {}
          addFluidOverlay(target);
        }, 120);
        longPressTimer = setTimeout(async () => {
          try {
            longPressTriggered = true;
            const scraper = window.FrontendScraper && typeof window.FrontendScraper.getInstance === 'function'
              ? window.FrontendScraper.getInstance() : null;
            const ui = scraper ? scraper.uiManager : (window.uiManager || new UIManager());
            if (ui && ui._sheetOpen) {
              // If a sheet is already open, do nothing
              cancelPress();
              return;
            }
            const action = await ui.showActionSheet([
              { id: 'open', label: 'Otevřít', icon: 'maximize', variant: 'default' },
              { id: 'delete', label: 'Smazat z historie', icon: 'trash-2', variant: 'danger' }
            ]);
            // Remove visual state
            try { longPressTarget?.element?.classList.remove('longpress-active'); } catch (_) {}
            if (longPressTarget?.element) removeFluidOverlay(longPressTarget.element);
            if (action === 'open' && longPressTarget?.postData) {
              this.openHistoryInFullscreenDirect(longPressTarget.postData);
            }
            if (action === 'delete' && longPressTarget?.itemId) {
              this.removeHistoryItem(longPressTarget.itemId);
            }
          } catch (_) {}
        }, LONG_PRESS_MS);
      };
  
      const cancelPress = () => {
        clearTimeout(longPressTimer);
        clearTimeout(longPressEffectTimer);
        try { longPressTarget?.element?.classList.remove('longpress-active'); } catch (_) {}
        try { if (longPressTarget?.element) removeFluidOverlay(longPressTarget.element); } catch (_) {}
        try { if (longPressTarget?.element) longPressTarget.element.style.zIndex = ''; } catch (_) {}
        longPressTarget = null;
      };
  
      historyGrid.addEventListener('touchstart', (e) => {
        const postItem = e.target.closest('.post-item');
        const deleteBtn = e.target.closest('.delete-history-btn');
        if (!postItem || deleteBtn) return;
        try {
          const postData = JSON.parse(postItem.dataset.postData);
          const itemId = postItem.querySelector('.delete-history-btn')?.dataset.itemId;
          // Elevate overlay above image during long press
          try { postItem.style.zIndex = '45'; } catch (_) {}
          // Track start for tap detection
          const t = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0] : (e.touches && e.touches[0]);
          if (t) {
            touchStartTs = Date.now();
            touchStartX = t.clientX;
            touchStartY = t.clientY;
            touchMoved = false;
          }
          startPress(postItem, itemId, postData);
        } catch (_) {}
      }, { passive: true });
  
      historyGrid.addEventListener('touchend', (e) => {
        // Prevent the immediate click bubbling that could close the sheet
        e.preventDefault();
        e.stopPropagation();
        const now = Date.now();
        const dt = now - touchStartTs;
        const wasTap = dt < LONG_PRESS_MS - 50 && !touchMoved && !longPressTriggered;
        if (wasTap && longPressTarget && longPressTarget.postData) {
          try { this.openHistoryInFullscreenDirect(longPressTarget.postData); } catch (_) {}
        }
        cancelPress();
        // consume a microtask to let overlay attach backdrop listener
        setTimeout(() => {}, 0);
      }, { passive: false });
      historyGrid.addEventListener('touchmove', (e) => {
        const t = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0] : (e.touches && e.touches[0]);
        if (!t) return;
        const dx = Math.abs(t.clientX - touchStartX);
        const dy = Math.abs(t.clientY - touchStartY);
        if (dx > 10 || dy > 10) {
          touchMoved = true;
          cancelPress();
        }
      }, { passive: true });
      historyGrid.addEventListener('touchcancel', cancelPress, { passive: true });
  
      // Prevent iOS context menu/select on long press
      historyGrid.addEventListener('contextmenu', (e) => {
        e.preventDefault();
      });
    }
  
  
    getTimeAgo(dateString) {
      const date = new Date(dateString);
      const now = new Date();
      const diffInSeconds = Math.floor((now - date) / 1000);
  
      if (diffInSeconds < 60) return 'Just now';
      if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
      if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
      if (diffInSeconds < 2592000) return `${Math.floor(diffInSeconds / 86400)}d ago`;
      return date.toLocaleDateString();
    }
  
    // Placeholder methods - implement full functionality as needed
    async loadHistoryFromServerOptimized() {
      console.log('Loading history from file system...');
      this.isLoading = true;
      
      try {
        // Load from API with auth
        const authHeaders = window.authManager?.getAuthHeaders() || {};
        const response = await fetch(`${this.apiEndpoint}`, {
          headers: authHeaders
        });
        
        if (response.ok) {
          const responseData = await response.json();
  
          if (responseData.success && Array.isArray(responseData.history)) {
            this.historyItems = responseData.history;
            console.log(`Loaded ${this.historyItems.length} history items from file system`);
            
            // Ensure we're not in loading state before rendering
            this.isLoading = false;
            
            // Add a small delay to ensure DOM is ready
            setTimeout(() => {
              console.log('Rendering history after server load...');
              this.renderHistory();
            }, 100);
            
          } else {
            console.warn('Invalid history data format from server');
            this.isLoading = false;
            this.historyItems = [];
            this.renderHistory();
          }
        } else {
          console.warn('Failed to load history from server');
          this.isLoading = false;
          this.historyItems = [];
          this.renderHistory();
        }
      } catch (error) {
        console.error('Error loading history from server:', error);
        this.isLoading = false;
        this.historyItems = [];
        this.renderHistory();
      }
    }
  
    /**
     * Get current user ID from session or generate default
     * @returns {string} User ID
     */
    getUserId() {
      // Try to get from session manager
      if (window.sessionManager && window.sessionManager.currentSession) {
        const userId = window.sessionManager.currentSession.userId;
        if (userId) return userId;
      }
      
      // Try to get from localStorage
      let userId = localStorage.getItem('userId');
      if (!userId) {
        // Generate a default userId (UUID format)
        userId = '36fd8f15-a230-4a2f-a680-60fdb3e7d3b8'; // TODO - CHANGE TO UUID GENERATOR WHEN USER REGISTER 
        localStorage.setItem('userId', userId);
      }
      
      return userId;
    }
  
    // Generate R2 storage URL for image
    generateImagePath(filename, postUrl = null) {
      try {
        const userId = this.getUserId();
  
        // If filename is provided, parse it and generate R2 URL
        if (filename) {
          // filename is in format: {postCode}_{imageIndex}.jpg
          const m = filename.match(/^([A-Za-z0-9_-]+)_(\d+)\.jpg$/);
          if (m) {
            const postCode = m[1];
            const imageIndex = parseInt(m[2]);
            return this.generateR2ImageUrl(userId, postCode, imageIndex);
          }
          // Fallback if parsing fails
          console.warn('Could not parse filename:', filename);
          return '';
        }
  
        // Fallback: generate from postUrl and imageIndex (for backward compatibility)
        if (postUrl) {
          const postCodeMatch = postUrl.match(/\/p\/([A-Za-z0-9_-]+)/);
          if (!postCodeMatch) {
            console.warn('Could not extract post code from URL:', postUrl);
            return '';
          }
  
          const postCode = postCodeMatch[1];
          // Use imageIndex 0 as default for single image fallback
          return this.generateR2ImageUrl(userId, postCode, 0);
        }
  
        return '';
      } catch (error) {
        console.error('Error generating image path:', error);
        return '';
      }
    }
  
    // Generate R2 storage URL for image
    generateR2ImageUrl(userId, postCode, imageIndex) {
      try {
        const filename = `${imageIndex}.jpg`;
        return `https://data.insta.adamec.pro/${userId}/${postCode}/${filename}`;
      } catch (error) {
        console.error('Error generating R2 image URL:', error);
        return '';
      }
    }
  
    async addHistoryItem(postData) {
      console.log('addHistoryItem called with:', postData);
  
      if (!postData || !postData.url) {
        console.warn('Invalid post data provided to addHistoryItem');
        return;
      }
  
      // Process images to ensure we store R2 data instead of local paths
      const processedImages = [];
      if (postData.images && Array.isArray(postData.images)) {
        postData.images.forEach((image, index) => {
          // Extract post code from URL for R2 key generation
          const postCodeMatch = postData.url.match(/\/p\/([A-Za-z0-9_-]+)/) || postData.url.match(/\/reel\/([A-Za-z0-9_-]+)/);
          const postCode = postCodeMatch ? postCodeMatch[1] : 'unknown';
          const userId = this.getUserId();
  
          // Generate R2 URLs for the image
          const r2Url = this.generateR2ImageUrl(userId, postCode, index);
          const r2Key = `${userId}/${postCode}/${index}.jpg`;
  
          processedImages.push({
            r2Key: r2Key,
            r2Url: r2Url,
            caption: image.caption || '',
            type: image.type || 'Image',
            url: image.url || ''
          });
        });
      }
  
      // Create history item with timestamp and unique ID
      const historyItem = {
        id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        url: postData.url,
        username: postData.username || 'Unknown',
        caption: postData.caption || '',
        images: processedImages, // Use processed images with filenames
        timestamp: Date.now(),
        addedAt: new Date().toISOString()
      };
  
      // Add to beginning of array
      this.historyItems.unshift(historyItem);
  
      // Limit history size
      const maxItems = 50;
      if (this.historyItems.length > maxItems) {
        this.historyItems = this.historyItems.slice(0, maxItems);
      }
  
      // Save to API with auth
      try {
        const authHeaders = window.authManager?.getAuthHeaders() || {};
        const response = await fetch(`${this.apiEndpoint}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders
          },
          body: JSON.stringify(historyItem)
        });
  
        if (response.ok) {
          console.log('History item saved to file system');
        } else {
          console.warn('Failed to save history item to server');
        }
      } catch (error) {
        console.error('Error saving history item to server:', error);
      }
  
      // Update cache timestamp (but don't save to localStorage)
      this.updateCache();
  
      // Re-render history
      this.renderHistory();
  
      console.log(`History item added. Total items: ${this.historyItems.length}`);
    }
  
    async reloadHistory() {
      console.log('reloadHistory called');
      this.isLoading = true;
      try {
        const authHeaders = window.authManager?.getAuthHeaders() || {};
        const resp = await fetch(`${this.apiEndpoint}`, {
          headers: authHeaders
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const responseData = await resp.json();
        this.historyItems = (responseData.success && Array.isArray(responseData.history)) ? responseData.history : [];
        this.updateCache();
      } catch (e) {
        console.warn('Failed to reload history:', e.message);
        this.historyItems = [];
      } finally {
        this.isLoading = false;
        this.renderHistory();
      }
    }
  
    async clearHistory() {
      console.log('clearHistory called');
      try {
        // Abort any ongoing requests
        if (this.abortController) {
          this.abortController.abort();
        }
  
        // Disconnect lazy loading observer
        if (this.historyImageObserver) {
          this.historyImageObserver.disconnect();
          this.historyImageObserver = null;
        }
  
        const authHeaders = window.authManager?.getAuthHeaders() || {};
        const resp = await fetch(`${this.apiEndpoint}`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders
          }
        });
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
      } catch (e) {
        console.warn('Server clear history failed, clearing locally', e.message);
      }
      
      // Clear cache and items
      this.historyItems = [];
      this.clearCache();
      
      // Clear UI
      const historyGrid = document.getElementById('historyGrid');
      if (historyGrid) {
        historyGrid.innerHTML = '';
      }
      
      // Show empty state
      this.showEmptyHistoryState();
      
      // Re-initialize lazy loading observer for future use
      setTimeout(() => {
        this.initializeHistoryLazyLoading();
      }, 100);
    }
  
    async removeHistoryItem(itemId) {
      console.log('removeHistoryItem called with:', itemId);
      
      if (!itemId) {
        console.warn('No item ID provided for removal');
        return;
      }
  
      // Show confirmation dialog (custom modal)
      try {
        const scraper = window.FrontendScraper && typeof window.FrontendScraper.getInstance === 'function'
          ? window.FrontendScraper.getInstance() : null;
        const ui = scraper ? scraper.uiManager : (window.uiManager || new UIManager());
        const ok = await ui.showConfirmDialog({
          // NOTE: Localized confirm for deleting single history item
          title: (window.t ? t('history.deleteItemTitle') : 'Remove from history'),
          message: (window.t ? t('history.deleteItemMsg') : 'Are you sure you want to remove this item from history?'),
          okText: (window.t ? t('history.deleteOk') : 'Delete'),
          cancelText: (window.t ? t('history.deleteCancel') : 'Cancel'),
          variant: 'danger'
        });
        if (!ok) return;
      } catch (_) {
        if (!confirm(window.t ? t('history.deleteItemMsg') : 'Are you sure you want to remove this item from history?')) {
          return;
        }
      }
  
      try {
        // Remove from local array first for immediate UI update
        const originalLength = this.historyItems.length;
        this.historyItems = this.historyItems.filter(item => item.id !== itemId);
        
        if (this.historyItems.length === originalLength) {
          console.warn('Item not found in local history:', itemId);
          return;
        }
  
        // Update UI immediately
        this.renderHistory();
  
        // Call API to remove from server
        const authHeaders = window.authManager?.getAuthHeaders() || {};
        const response = await fetch(`${this.apiEndpoint}/${itemId}`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders
          }
        });
  
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
  
        if (response && response.ok) {
          console.log('History item successfully removed from server');
          // Update cache timestamp
          this.updateCache();
        } else {
          console.warn('Failed to remove history item from server, but removed locally');
          // Could optionally reload from server here to sync
        }
      } catch (error) {
        console.error('Error removing history item:', error);
        // Optionally reload history to ensure consistency
        this.reloadHistory();
      }
    }
  
    saveHistoryToLocalStorage() {
      try {
        console.log('Saving history to localStorage:', this.historyItems.length, 'items');
        
        // Check if localStorage is available
        if (!this.isLocalStorageAvailable()) {
          console.warn('localStorage not available, skipping save');
          return;
        }
  
        // Get current storage usage
        const currentUsage = this.getLocalStorageUsage();
        console.log('Current localStorage usage:', Math.round(currentUsage / 1024), 'KB');
        
        // Create a compressed version for localStorage
        const compressedHistory = this.compressHistoryData(this.historyItems);
        const dataString = JSON.stringify(compressedHistory);
        const dataSize = dataString.length;
        
        console.log('Compressed data size:', Math.round(dataSize / 1024), 'KB');
        
        // Progressive size reduction strategy
        let finalHistory = compressedHistory;
        
        // If data is larger than 500KB, reduce to 30 items
        if (dataSize > 500000) {
          console.log('Data size > 500KB, reducing to 30 most recent items');
          finalHistory = compressedHistory.slice(0, 30);
        }
        
        // If still too large (> 300KB), reduce to 20 items
        if (JSON.stringify(finalHistory).length > 300000) {
          console.log('Data still large, reducing to 20 most recent items');
          finalHistory = compressedHistory.slice(0, 20);
        }
        
        // If still too large (> 200KB), reduce to 10 items with minimal data
        if (JSON.stringify(finalHistory).length > 200000) {
          console.log('Data still large, creating minimal history with 10 items');
          finalHistory = this.historyItems.slice(0, 10).map(item => ({
            id: item.id,
            url: item.url,
            username: item.username,
            timestamp: item.timestamp,
            type: item.type
          }));
        }
  
        localStorage.setItem('igdown_history', JSON.stringify(finalHistory));
        localStorage.setItem('igdown_history_timestamp', Date.now().toString());
        console.log('History saved successfully to localStorage');
      } catch (error) {
        console.error('Error saving search history to localStorage:', error);
        
        // If localStorage is full, try aggressive cleanup and retry
        if (error.name === 'QuotaExceededError') {
          console.log('localStorage quota exceeded, performing aggressive cleanup...');
          this.performAggressiveCleanup();
          
          try {
            // Keep only the most recent 5 items with absolute minimal data
            const minimalHistory = this.historyItems.slice(0, 5).map(item => ({
              id: item.id,
              url: item.url,
              username: item.username,
              timestamp: item.timestamp,
              type: item.type
            }));
            
            localStorage.setItem('igdown_history', JSON.stringify(minimalHistory));
            localStorage.setItem('igdown_history_timestamp', Date.now().toString());
            console.log('Saved ultra-minimal history to localStorage (5 items)');
          } catch (e) {
            console.error('Failed to save even minimal history:', e);
            // Clear history storage completely as last resort
            try {
              localStorage.removeItem('igdown_history');
              localStorage.removeItem('igdown_history_timestamp');
              console.log('Cleared history storage completely due to persistent quota issues');
            } catch (clearError) {
              console.error('Failed to clear localStorage:', clearError);
            }
          }
        }
      }
    }
  
    loadHistoryFromLocalStorage() {
      try {
        console.log('Loading history from localStorage...');
        
        const history = localStorage.getItem('igdown_history');
        const parsed = history ? JSON.parse(history) : [];
        console.log('Parsed history items:', parsed.length, 'items');
        return parsed;
      } catch (error) {
        console.error('Error loading search history from localStorage:', error);
        // Clear corrupted data
        localStorage.removeItem('igdown_history');
        localStorage.removeItem('igdown_history_timestamp');
        return [];
      }
    }
  }
  
  // Export for global access
  window.HistoryManager = HistoryManager;