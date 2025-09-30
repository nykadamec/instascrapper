// History Manager
// ============================================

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
    
    // Wait for DOM to be ready
    const waitForTemplates = () => {
      this.initializeEventListeners();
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
  }

  // Load configuration from server
  async loadConfig() {
    try {
      const response = await fetch('/config');
      const config = await response.json();
      window.CLOUDFLARE_R2_PUBLIC_BUCKET = config.CLOUDFLARE_R2_PUBLIC_BUCKET;
      window.CLOUDFLARE_ACCOUNT_ID = config.CLOUDFLARE_ACCOUNT_ID;
      window.CLOUDFLARE_R2_PUBLIC_ENDPOINT = config.CLOUDFLARE_R2_PUBLIC_ENDPOINT;
      console.log('Configuration loaded:', config);
    } catch (error) {
      console.warn('Failed to load configuration, using defaults:', error);
      window.CLOUDFLARE_R2_PUBLIC_BUCKET = 'instascrapper-data';
      window.CLOUDFLARE_ACCOUNT_ID = 'fc177d2153a86a2a5b3f91eef89da2bc';
      window.CLOUDFLARE_R2_PUBLIC_ENDPOINT = 'https://data.insta.adamec.pro';
    }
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
    console.log('renderHistory called, items count:', this.historyItems.length);
    
    const historyGrid = document.getElementById('historyGrid');
    const emptyState = document.getElementById('emptyHistoryState');

    if (!historyGrid) {
      console.error('historyGrid element not found in DOM');
      // Try to find alternative selectors
      const alternativeGrid = document.querySelector('.history-grid, [data-history-grid], .post-grid');
      if (alternativeGrid) {
        console.log('Found alternative history grid element');
        alternativeGrid.id = 'historyGrid'; // Set the expected ID
        return this.renderHistory(); // Retry with the found element
      }
      return;
    }

    if (!emptyState) {
      console.warn('emptyHistoryState element not found in DOM, continuing without empty state management');
    }

    // Don't render during loading
    if (this.isLoading) {
      console.log('History is loading, skipping render');
      return;
    }

    if (this.historyItems.length === 0) {
      console.log('No history items, showing empty state');
      historyGrid.innerHTML = '';
      if (emptyState) {
        emptyState.classList.remove('hidden');
        emptyState.style.display = 'block';
      }
      return;
    }

    console.log('Rendering history items...');
    if (emptyState) {
      emptyState.classList.add('hidden');
      emptyState.style.display = 'none';
    }

    // Ensure historyGrid is visible
    historyGrid.style.display = 'grid';
    historyGrid.classList.remove('hidden');

    // Apply current grid columns setting
    this.updateHistoryGridColsUi();

    const sizesAttr = this.getHistorySizesAttribute();
    let remainingPrioritySlots = this.getHistoryPriorityCap();

    const historyHTML = this.historyItems.map((item, index) => {
      // Validate item data
      if (!item || !item.id) {
        console.warn('Invalid history item at index', index, item);
        return '';
      }
      
      const firstImage = item.images && item.images.length > 0 ? item.images[0] : null;
      const timeAgo = this.getTimeAgo(item.searchedAt || item.timestamp);
      
      // Grouped mode: first image preview per post
      if (this.historyViewMode === 'grouped') {
        // Generate image URL from filename or fallback to URL-based generation
        let imageUrl = '';
        let fallbackUrl = '';
        if (firstImage) {
          if (firstImage.localPath && firstImage.localPath.startsWith('/api/downloads/')) {
            // Convert /api/downloads/ path to R2 URL
            try {
              const parts = firstImage.localPath.split('/');
              const userId = parts[3];
              const filename = parts[4] || '';
              const m = filename.match(/^([A-Za-z0-9_-]+)_(\d+)\.jpg$/);
              if (m) {
                const postCode = m[1];
                const idx = parseInt(m[2]);
                imageUrl = this.generateR2ImageUrl(userId, postCode, idx);
              } else {
                // Fallback if parsing fails
                imageUrl = this.generateImagePath(null, item.url);
              }
            } catch (e) {
              imageUrl = this.generateImagePath(null, item.url);
            }
          } else if (firstImage.filename) {
            imageUrl = this.generateImagePath(firstImage.filename);
          } else {
            imageUrl = this.generateImagePath(null, item.url);
          }
        }

        const safePostData = this.escapeHtmlAttribute(JSON.stringify(item));
        const safeImageUrl = this.escapeHtmlAttribute(imageUrl);
        const safeFallbackUrl = this.escapeHtmlAttribute(fallbackUrl);
        const { width, height } = this.getImageDimensions(firstImage);
        const altText = this.escapeHtmlAttribute(this.getHistoryImageAlt(item, firstImage, 0));
        let fetchPriorityAttr = '';
        if (firstImage && remainingPrioritySlots > 0) {
          fetchPriorityAttr = ' fetchpriority="high"';
          remainingPrioritySlots--;
        }

        return `
          <div class="post-item bg-neutral-900 rounded-xl overflow-hidden border border-neutral-800 hover:border-neutral-700 transition-all cursor-pointer group" data-post-data="${safePostData}">
            <div class="aspect-square relative overflow-hidden">
              ${firstImage ? `
                <img src="${safeImageUrl}"
                     alt="${altText}"
                     class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 blur-sm lazy-image"
                     loading="lazy"
                     decoding="async"
                     width="${width}"
                     height="${height}"
                     sizes="${sizesAttr}"${fetchPriorityAttr}
                     onload="this.classList.remove('blur-sm'); this.classList.add('transition-all', 'duration-300');"
                     onerror="if (this.dataset.fallback) { this.onerror=null; this.src=this.dataset.fallback; } else { this.style.display='none'; this.nextElementSibling.style.display='flex'; }"
                     data-fallback="${safeFallbackUrl}" />
                <div class="w-full h-full bg-neutral-800 flex items-center justify-center" style="display: none;">
                  <i data-lucide="image" class="w-8 h-8 text-neutral-600"></i>
                </div>
              ` : `
                <div class="w-full h-full bg-neutral-800 flex items-center justify-center">
                  <i data-lucide="image" class="w-8 h-8 text-neutral-600"></i>
                </div>
              `}
              
              <!-- History overlay -->
              <div class="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                <div class="absolute bottom-2 left-2 right-2">
                  <div class="text-white text-xs font-medium mb-1 truncate">${item.username || 'Unknown'}</div>
                  <div class="text-white/80 text-xs">${timeAgo}</div>
                </div>
              </div>

              <!-- Multiple images indicator -->
              ${item.images && item.images.length > 1 ? `
                <div class="absolute top-2 right-2 bg-black/60 backdrop-blur-sm rounded-full px-2 py-1">
                  <div class="flex items-center gap-1 text-white text-xs">
                    <i data-lucide="layers" class="w-3 h-3"></i>
                    <span>${item.images.length}</span>
                  </div>
                </div>
              ` : ''}

              <!-- Delete button -->
              <button class="delete-history-btn absolute top-2 left-2 bg-red-500/80 hover:bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all" data-item-id="${item.id}">
                <i data-lucide="x" class="w-3 h-3"></i>
              </button>
            </div>
          </div>
        `;
      }

      // All images mode: render each image as a separate card
      const cards = (Array.isArray(item.images) ? item.images : []).map((img, imgIdx) => {
        let imageUrl = '';
        let fallbackUrl = '';
        if (img) {
          // Backend now always provides r2Url, use it directly
          if (img.r2Url) {
            imageUrl = img.r2Url;
            fallbackUrl = img.url || '';
            console.debug(`Using R2 URL for image ${imgIdx}:`, imageUrl);
          } else if (img.url && img.url.startsWith('http')) {
            // Fallback to original Instagram URL if R2 URL not available
            imageUrl = img.url;
            console.warn(`No R2 URL found for image ${imgIdx}, using original URL`);
          } else {
            console.warn(`No valid image URL found for image ${imgIdx}`);
            imageUrl = '';
          }
        }

        const safePostData = this.escapeHtmlAttribute(JSON.stringify(item));
        const safeImageUrl = this.escapeHtmlAttribute(imageUrl);
        const safeFallbackUrl = this.escapeHtmlAttribute(fallbackUrl);
        const { width, height } = this.getImageDimensions(img);
        const altText = this.escapeHtmlAttribute(this.getHistoryImageAlt(item, img, imgIdx));
        let fetchPriorityAttr = '';
        if (remainingPrioritySlots > 0) {
          fetchPriorityAttr = ' fetchpriority="high"';
          remainingPrioritySlots--;
        }

        return `
          <div class="post-item bg-neutral-900 rounded-xl overflow-hidden border border-neutral-800 hover:border-neutral-700 transition-all cursor-pointer group" data-post-data="${safePostData}" data-image-index="${imgIdx}">
            <div class="aspect-square relative overflow-hidden bg-neutral-800 flex items-center justify-center">
              <div class="text-center text-neutral-400">
                <svg class="w-12 h-12 mx-auto mb-2 opacity-50" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 7v10h16V7H4zm8 2l3 3-1 1-2-2-2 2-1-1 3-3z"/>
                </svg>
                <div class="text-xs opacity-75">Post Image</div>
              </div>
              <div class="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                <div class="absolute bottom-2 left-2 right-2">
                  <div class="text-white text-xs font-medium mb-1 truncate">${item.username || 'Unknown'}</div>
                  <div class="text-white/80 text-xs">${timeAgo}</div>
                </div>
              </div>
              <button class="delete-history-btn absolute top-2 left-2 bg-red-500/80 hover:bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all" data-item-id="${item.id}">
                <i data-lucide="x" class="w-3 h-3"></i>
              </button>
            </div>
          </div>
        `;
      }).join('');

      return cards;
    }).filter(html => html !== '').join(''); // Filter out empty items

    historyGrid.innerHTML = historyHTML;
    console.log('History HTML rendered successfully, grid innerHTML length:', historyGrid.innerHTML.length);

    // Force a reflow to ensure the grid is displayed
    historyGrid.offsetHeight;

    // Re-initialize Lucide icons
    if (typeof lucide !== 'undefined' && lucide.createIcons) {
      lucide.createIcons();
    }

    // Update toggle button UI after render
    this.updateHistoryViewToggleUi();

    // Add event listeners for history items
    this.attachHistoryEventListeners();

    // Initialize lazy loading for history images
    this.initializeHistoryLazyLoading();
  }

  // Initialize lazy loading for history images
  initializeHistoryLazyLoading() {
    if (!('IntersectionObserver' in window)) {
      console.warn('IntersectionObserver not supported, lazy loading disabled');
      return;
    }

    // Optional: Ensure blur is removed if onload didn't fire for some reason
    const imageObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const img = entry.target;
          // If image is still blurred after being visible, force remove blur
          if (img.classList.contains('blur-sm') && img.complete && img.naturalHeight > 0) {
            img.classList.remove('blur-sm');
            img.classList.add('transition-all', 'duration-300');
          }
          imageObserver.unobserve(img);
        }
      });
    }, { rootMargin: '50px' });

    // Observe all history images that might still be blurred
    const historyGrid = document.getElementById('historyGrid');
    if (historyGrid) {
      historyGrid.querySelectorAll('img.lazy-image').forEach(img => {
        imageObserver.observe(img);
      });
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

    // Process images to ensure we store filenames instead of base64 data
    const processedImages = [];
    if (postData.images && Array.isArray(postData.images)) {
      postData.images.forEach((image, index) => {
        // If image already has localPath, use it; otherwise generate from URL
        if (image.localPath) {
          processedImages.push({
            localPath: image.localPath,
            caption: image.caption || '',
            type: image.type || 'Image',
            url: image.url || ''
          });
        } else {
          // Fallback: generate localPath from post URL if not provided
          const postCodeMatch = postData.url.match(/\/p\/([A-Za-z0-9_-]+)/);
          const postCode = postCodeMatch ? postCodeMatch[1] : 'unknown';
          const filename = `${postCode}_${index}.jpg`;
          const userId = this.getUserId();
          const localPath = `/api/downloads/${userId}/${filename}`;
          
          processedImages.push({
            localPath: localPath,
            caption: image.caption || '',
            type: image.type || 'Image',
            url: image.url || ''
          });
        }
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
    this.historyItems = [];
    this.clearCache();
    this.renderHistory();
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