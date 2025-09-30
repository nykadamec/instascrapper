// Frontend Scraper Module
// ============================================

class FrontendScraper {
  constructor() {
    // Initialize modules
    this.uiManager = new UIManager();
    this.sessionManager = new SessionManager();
    this.modalManager = new ModalManager();
    this.scrapingManager = new ScrapingManager();
    this.clipboardDetector = new ClipboardDetector();

    // Legacy element references for backward compatibility
    this.searchInput = this.uiManager.elements.searchInput;
    this.startBtn = this.uiManager.elements.startBtn;
    this.pasteBtn = this.uiManager.elements.pasteBtn;
    this.clearBtn = this.uiManager.elements.clearBtn;
    this.clearSeparator = this.uiManager.elements.clearSeparator;
    this.loadingState = this.uiManager.elements.loadingState;
    this.errorState = this.uiManager.elements.errorState;
    this.errorMessage = this.uiManager.elements.errorMessage;
    this.emptyState = this.uiManager.elements.emptyState;

    // Fullscreen modal elements
    this.fullscreenModal = this.modalManager.fullscreenModal;
    this.modalImage = this.modalManager.modalImage;
    this.modalCaption = this.modalManager.modalCaption;
    this.modalCounter = this.modalManager.modalCounter;
    this.closeModal = this.modalManager.closeModal;
    this.prevImage = this.modalManager.prevImage;
    this.nextImage = this.modalManager.nextImage;
    this.imageContainer = this.modalManager.imageContainer;

    // Share, save and download elements
    this.shareImage = this.modalManager.shareImage;
    this.saveImageModal = this.modalManager.saveImageModal;
    this.downloadImage = this.modalManager.downloadImage;

    // Image gallery state
    this.allImages = [];
    this.currentImageIndex = 0;

    // Animation state
    this.isTransitioning = false;

    // Touch/swipe variables
    this.touchStartX = 0;
    this.touchStartY = 0;
    this.touchEndX = 0;
    this.touchEndY = 0;
    this.minSwipeDistance = 50;

    // AbortController for cancelling ongoing requests
    this.abortController = null;

    // Delegate animation methods to UIManager
    this.animateIn = this.uiManager.animateIn.bind(this.uiManager);
    this.animateOut = this.uiManager.animateOut.bind(this.uiManager);
  }

  clearAllCachedData() {
    try {
      // Clear localStorage
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('instagram_') || key.startsWith('scraper_') || key.startsWith('history_') || key.startsWith('saved_'))) {
          keysToRemove.push(key);
        }
      }
      
      keysToRemove.forEach(key => {
        try {
          localStorage.removeItem(key);
        } catch (e) {
          console.warn('Failed to remove localStorage key:', key, e);
        }
      });

      // Clear sessionStorage
      try {
        sessionStorage.clear();
      } catch (e) {
        console.warn('Failed to clear sessionStorage:', e);
      }
    } catch (error) {
      console.error('Error clearing cached data:', error);
    }
  }

  init() {
    // Set up UI Manager callbacks BEFORE initialization
    this.uiManager.onStartClick = () => this.validateAndScrape();
    this.uiManager.onPasteClick = () => this.pasteFromClipboard();
    this.uiManager.onClearClick = () => this.clearInput();
    
    // Initialize UI Manager
    this.uiManager.init();

    this.setupFastModeListeners();

    // Initialize Modal Manager
    this.modalManager.init();
    
    // Set up Modal Manager callbacks - delegate to ModalManager methods
    this.modalManager.onImageSave = () => this.modalManager.saveCurrentImage();
    this.modalManager.onImageShare = () => this.modalManager.shareCurrentImage();
    this.modalManager.onImageDownload = () => this.modalManager.downloadCurrentImage();

    // Initialize Scraping Manager
    this.scrapingManager.init();

    // Initialize Clipboard Detector
    this.initClipboardDetector();

    // Initialize other components
    this.initLazyLoading();
    this.registerBeforeUnload();

    // Set up session autosave
    if (this.sessionManager && typeof this.sessionManager.startAutosave === 'function') {
      this.sessionManager.startAutosave();
    }
  }

  /**
   * Restore from session - placeholder method for compatibility
   */
  restoreFromSession() {
    console.log('FrontendScraper: restoreFromSession called');
    // This method is called from app.js but functionality is handled by SessionManager
    // No specific action needed here as session restoration is managed by SessionManager
  }

  /**
   * Initialize clipboard detector for automatic Instagram URL detection
   */
  initClipboardDetector() {
    console.log('Initializing clipboard detector...');

    // Set up callback for when Instagram URL is detected
    this.clipboardDetector.setOnInstagramUrlDetected((instagramData) => {
      console.log('🎯 FrontendScraper: Instagram URL detected in clipboard:', instagramData);

      // Check if we're not currently scraping and input is empty or contains different URL
      const currentInputValue = this.searchInput?.value?.trim() || '';
      const isInputEmpty = !currentInputValue;
      const isDifferentUrl = currentInputValue && currentInputValue !== instagramData.url;

      console.log('🔍 Input check:', { currentInputValue, isInputEmpty, isDifferentUrl });

      if (isInputEmpty || isDifferentUrl) {
        console.log('📱 Showing clipboard modal for user confirmation');
        // Show clipboard modal for user confirmation
        this.modalManager.showClipboardModal(instagramData);
      } else {
        console.log('⏭️ Input already contains URL or scraping in progress, skipping clipboard modal');
      }
    });

    // Set up modal manager callbacks
    this.modalManager.onClipboardAuto = () => {
      console.log('🚀 User chose automatic clipboard processing');
      this.processClipboardUrl();
    };

    this.modalManager.onClipboardIgnore = () => {
      console.log('User ignored clipboard detection');
    };

    // Initialize the detector
    this.clipboardDetector.init().then((success) => {
      if (success) {
        console.log('Clipboard detector initialized successfully');
      } else {
        console.log('Clipboard detector initialization failed or disabled');
      }
    }).catch((error) => {
      console.warn('Error initializing clipboard detector:', error);
    });
  }

  /**
   * Process clipboard URL - insert into input and start scraping
   */
  async processClipboardUrl() {
    console.log('🔄 Starting clipboard URL processing...');

    try {
      // Get URL from clipboard
      console.log('📋 Reading clipboard for processing...');
      const clipboardText = await navigator.clipboard.readText();
      console.log('📄 Got clipboard text for processing:', clipboardText);

      const validation = this.clipboardDetector.validateInstagramUrl(clipboardText.trim());
      console.log('🔍 Validation result:', validation);

      if (validation.isValid && validation.isComplete) {
        console.log('✅ Processing valid clipboard URL:', validation.cleanUrl);

        // Insert URL into input field
        if (this.searchInput) {
          console.log('📝 Inserting URL into input field');
          this.searchInput.value = validation.cleanUrl;
          this.searchInput.focus();

          // Trigger input validation UI update
          if (this.uiManager && typeof this.uiManager.validateUrlInput === 'function') {
            console.log('🎨 Updating input validation UI');
            this.uiManager.validateUrlInput();
          }

          // Show success message
          if (this.uiManager && typeof this.uiManager.showTemporaryMessage === 'function') {
            console.log('💬 Showing success message');
            this.uiManager.showTemporaryMessage('clipboard.urlInserted');
          }
        } else {
          console.warn('⚠️ Search input not found');
        }

        // Small delay to allow UI update, then start scraping
        console.log('⏳ Waiting 300ms before starting scrape...');
        setTimeout(() => {
          console.log('🚀 Starting scrape process');
          this.validateAndScrape();
        }, 300);
      } else {
        console.warn('❌ Invalid or incomplete URL in clipboard');
        if (this.uiManager && typeof this.uiManager.showTemporaryMessage === 'function') {
          this.uiManager.showTemporaryMessage('clipboard.invalidUrl', 'error');
        }
      }
    } catch (error) {
      console.error('❌ Error processing clipboard URL:', error);
      if (this.uiManager && typeof this.uiManager.showTemporaryMessage === 'function') {
        this.uiManager.showTemporaryMessage('clipboard.clipboardError', 'error');
      }
    }
  }

  initLazyLoading() {
    if ('IntersectionObserver' in window) {
      const imageObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const img = entry.target;
            img.src = img.dataset.src;
            img.classList.remove('lazy');
            observer.unobserve(img);
          }
        });
      });

      document.querySelectorAll('img[data-src]').forEach(img => {
        imageObserver.observe(img);
      });
    }
  }

  validateAndScrape() {
    console.log('validateAndScrape called');
    
    if (!this.searchInput || !this.searchInput.value.trim()) {
      this.showToast('Please enter an Instagram URL first', 'warning');
      return;
    }

    const url = this.searchInput.value.trim();
    
    if (!this.scrapingManager.isValidInstagramUrl(url)) {
      this.showToast('Please enter a valid Instagram post URL', 'error');
      return;
    }

    // Duplicate detection (warn on repeat)
    try {
      const lastUrl = localStorage.getItem('lastScrapedUrl');
      if (lastUrl && lastUrl === url) {
        this.showToast('Tato URL byla již zpracována. Pokračuji…', 'info');
      }
      localStorage.setItem('lastScrapedUrl', url);
    } catch (_) {}

    // Start the scraping process
    this.startScrapingProcess(url);
  }

  async startScrapingProcess(url) {
    console.log('Starting scraping process for URL:', url);

    try {
      // Clear posts grid before starting new scraping
      this.clearPostsGrid();

      // Ensure Posts tab is visible to the user during run
      try {
        if (window.tabManager && typeof window.tabManager.setActiveTab === 'function') {
          window.tabManager.setActiveTab('posts');
        }
      } catch (_) {}

      // Show loading state
      this.uiManager.showLoadingState();
      
      // Progress callback
      const progressCallback = (percent, message, timeEstimate) => {
        this.uiManager.updateProgress(percent, message, timeEstimate);
      };
      
      // Error callback
      const errorCallback = (error) => {
        this.uiManager.showErrorState(error);
        this.showToast(error, 'error');
      };
      
      // Start scraping
      const result = await this.scrapingManager.scrapeInstagram(
        url, 
        this.sessionManager, 
        progressCallback, 
        errorCallback
      );
      
      if (result) {
        // Process the result
        const processedData = this.scrapingManager.processApifyData(result);
        
        if (processedData.success) {
          this.displayResults(processedData);
          this.showToast('Scraping completed successfully!', 'success');
          
          // Add to history after successful scraping
          this.addToHistory(url, processedData);
        } else {
          this.uiManager.showErrorState(processedData.error);
          this.showToast(processedData.error, 'error');
        }
      }
      
    } catch (error) {
      console.error('Scraping process error:', error);
      this.uiManager.showErrorState('An error occurred during scraping');
      this.showToast('An error occurred during scraping', 'error');
    }
  }

  displayResults(processedData) {
    console.log('Displaying results:', processedData);
    
    // Store images for modal
    this.allImages = processedData.allImages || [];
    
    // Hide loading state
    this.uiManager.hideAllStates();
    
    // Get the posts grid element
    const postsGrid = document.getElementById('postsGrid');
    if (!postsGrid) {
      console.error('Posts grid element not found');
      return;
    }

    // Note: Grid is already cleared at the start of scraping process
    
    // Check if we have results to display
    if (!processedData.processedResults || processedData.processedResults.length === 0) {
      this.uiManager.showEmptyState();
      return;
    }
    
    // Create grid items for each media item
    processedData.processedResults.forEach((result, resultIndex) => {
      result.mediaItems.forEach((mediaItem, mediaIndex) => {
        const gridItem = this.createGridItem(mediaItem, resultIndex, mediaIndex);
        postsGrid.appendChild(gridItem);
      });
    });

    // Enhance skeletons and aspect-ratio placeholders
    try {
      // Ensure stable aspect squares and shimmer
      const placeholders = postsGrid.querySelectorAll('.post-skeleton');
      placeholders.forEach(ph => {
        ph.classList.add('bg-gradient-to-r','from-neutral-800','via-neutral-700','to-neutral-800','bg-[length:200%_100%]','animate-pulse');
      });
    } catch (_) {}
    
    // Set images for modal manager
    if (this.modalManager && this.modalManager.setImages) {
      this.modalManager.setImages(this.allImages);
    }
    
    // Initialize lazy loading for new images
    this.initLazyLoading();
    
    // Re-initialize Lucide icons
    if (window.lucide && window.lucide.createIcons) {
      window.lucide.createIcons();
    }
    
    console.log('Results displayed successfully');
  }
  
  createGridItem(mediaItem, resultIndex, mediaIndex) {
    const gridItem = document.createElement('div');
    gridItem.className = 'relative aspect-square bg-neutral-900 rounded-lg overflow-hidden cursor-pointer hover:scale-105 transition-transform duration-200';
    
    // Create image element
    const img = document.createElement('img');
    img.className = 'w-full h-full object-cover';
    // Set image source prioritizing local path, then base64, then URL
    const primarySrc = mediaItem.publicPath || mediaItem.base64Data || mediaItem.url;
    img.src = primarySrc;
    img.alt = mediaItem.caption || 'Instagram post';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.setAttribute('fetchpriority','low');

    // Compute robust fallback between static and API path forms
    try {
      let fallbackSrc = '';
      if (typeof primarySrc === 'string') {
        if (primarySrc.startsWith('/src/data/')) {
          // /src/data/{userId}/download/{postCode}/{index}.jpg -> /api/images/{userId}/{postCode}_{index}.jpg
          const parts = primarySrc.split('/');
          // ['', 'src', 'data', userId, 'download', postCode, index.jpg]
          const userId = parts[3];
          const postCode = parts[5];
          const idx = (parts[6] || '0.jpg').replace('.jpg','');
          fallbackSrc = `/api/downloads/${userId}/${postCode}_${idx}.jpg`;
        } else if (primarySrc.startsWith('/api/downloads/')) {
          // Už se nepoužívají lokální /src/data/ cesty - fallback zůstává prázdný
          fallbackSrc = '';
        }
      }

      // Add resilient error handling with fallback + small retries
      let retries = 0;
      const maxRetries = 2;
      const tryFallbackOrRetry = function(imgEl) {
        const usedFallback = imgEl.getAttribute('data-used-fallback') === '1';
        const f = imgEl.getAttribute('data-fallback');
        if (f && !usedFallback) {
          imgEl.setAttribute('data-used-fallback', '1');
          imgEl.src = f;
          return;
        }
        if (retries < maxRetries) {
          retries += 1;
          const baseSrc = imgEl.src.split('?')[0];
          setTimeout(() => {
            imgEl.src = `${baseSrc}?v=${Date.now()}`;
          }, 350 * retries);
        }
      };

      if (fallbackSrc) {
        img.setAttribute('data-fallback', fallbackSrc);
      }
      img.onerror = function() { tryFallbackOrRetry(this); };
    } catch (e) {
      // ignore fallback errors
    }
    
    // Add click handler to open modal
    const imageSrc = mediaItem.publicPath || mediaItem.base64Data || mediaItem.url;
    const imageIndex = this.allImages.findIndex(image => image.src === imageSrc);
    gridItem.addEventListener('click', () => {
      if (this.modalManager && this.modalManager.showModal) {
        this.modalManager.showModal(imageIndex >= 0 ? imageIndex : 0);
      }
    });
    
    // Create overlay with post info
    const overlay = document.createElement('div');
    overlay.className = 'absolute inset-0 bg-black/0 hover:bg-black/20 transition-colors duration-200 flex items-end';
    
    // Create info container
    const infoContainer = document.createElement('div');
    infoContainer.className = 'p-2 text-white text-xs opacity-0 hover:opacity-100 transition-opacity duration-200';
    
    // Add likes if available
    if (mediaItem.likes) {
      const likesSpan = document.createElement('span');
      likesSpan.className = 'flex items-center gap-1';
      likesSpan.innerHTML = `<i data-lucide="heart" class="w-3 h-3"></i> ${mediaItem.likes}`;
      infoContainer.appendChild(likesSpan);
    }
    
    // Add media type indicator for videos
    if (mediaItem.type === 'video') {
      const videoIndicator = document.createElement('div');
      videoIndicator.className = 'absolute top-2 right-2 bg-black/50 rounded-full p-1';
      videoIndicator.innerHTML = '<i data-lucide="play" class="w-3 h-3 text-white"></i>';
      gridItem.appendChild(videoIndicator);
    }
    
    // Shimmer skeleton placeholder (behind image)
    const skeleton = document.createElement('div');
    skeleton.className = 'post-skeleton absolute inset-0';

    // Assemble the grid item
    overlay.appendChild(infoContainer);
    gridItem.appendChild(skeleton);
    gridItem.appendChild(img);
    gridItem.appendChild(overlay);

    // Remove skeleton after image loads
    img.addEventListener('load', () => {
      try { skeleton.remove(); } catch (_) {}
    }, { once: true });
    img.addEventListener('error', () => {
      try { skeleton.remove(); } catch (_) {}
    }, { once: true });
    
    return gridItem;
  }

  async pasteFromClipboard() {
    console.log('FrontendScraper pasteFromClipboard called');
    
    // Use UIManager's paste functionality which handles multiple clipboard methods
    const success = await this.uiManager.pasteFromClipboard();
    
    if (success) {
      // After successful paste, validate the URL
      const inputValue = this.searchInput.value.trim();
      
      if (inputValue) {
        // Extract URLs from the pasted text
        const urlRegex = /(https?:\/\/[^\s]+)/g;
        const urls = inputValue.match(urlRegex);
        
        if (urls && urls.length > 0) {
          const url = urls[0];
          
          // Validate if it's an Instagram URL
          if (this.scrapingManager.isValidInstagramUrl(url)) {
            this.showToast('Valid Instagram URL pasted successfully', 'success');
            
            // Auto-validate the URL input
            setTimeout(() => {
              this.uiManager.validateUrlInput();
              this.triggerFastMode(url);
            }, 100);
          } else {
            this.showToast('URL pasted, but it doesn\'t appear to be a valid Instagram URL', 'warning');
          }
        } else {
          // No URL found in pasted text
          this.showToast('Text pasted - please enter a valid Instagram URL', 'info');
        }
        
        // Trigger input validation
        this.uiManager.validateUrlInput();
      }
    }
  }

  clearInput() {
    this.searchInput.value = '';
    this.uiManager.toggleClearButton();
    this.uiManager.validateUrlInput(); // Reset validation visual indicators
    this.lastFastModeUrl = '';
  }

  setupFastModeListeners() {
    const input = this.searchInput;
    if (!input) return;

    this.lastFastModeUrl = '';

    const handleInputChange = () => {
      const currentUrl = input.value.trim();
      const isValid = this.uiManager.validateUrlInput();
      if (!currentUrl) {
        this.lastFastModeUrl = '';
        return;
      }
      if (isValid) {
        this.triggerFastMode(currentUrl);
      }
    };

    input.addEventListener('input', () => handleInputChange());
    input.addEventListener('blur', () => handleInputChange());
  }

  triggerFastMode(url) {
    try {
      const fastModeEnabled = !!(window.userSettingsManager && window.userSettingsManager.settings?.fastMode);
      if (!fastModeEnabled) return;
      const trimmedUrl = (url || '').trim();
      if (!trimmedUrl) return;
      if (!this.scrapingManager.isValidInstagramUrl(trimmedUrl)) return;
      if (this.lastFastModeUrl === trimmedUrl) return;
      this.lastFastModeUrl = trimmedUrl;
      if (this.startBtn && typeof this.startBtn.click === 'function') {
        this.startBtn.click();
      } else {
        this.validateAndScrape();
      }
    } catch (error) {
      console.error('Fast mode trigger failed:', error);
    }
  }

  showToast(message, type = 'info') {
    if (this.uiManager && typeof this.uiManager.showToast === 'function') {
      this.uiManager.showToast(message, type);
    }
  }

  registerBeforeUnload() {
    window.addEventListener('beforeunload', (e) => {
      if (this.sessionManager && typeof this.sessionManager.saveCurrentSession === 'function') {
        try {
          this.sessionManager.saveCurrentSession();
        } catch (error) {
          console.error('Error saving session before unload:', error);
        }
      }
    });
  }

  isValidInstagramUrl(url) {
    return /^https?:\/\/(www\.)?instagram\.com\/(p|reel|tv)\/[A-Za-z0-9_-]+\/?(?:\?.*)?$/.test(url);
  }

  updateCopyrightText() {
    // Update copyright text with current year
    const copyrightElement = document.querySelector('.copyright-text');
    if (copyrightElement) {
      const currentYear = new Date().getFullYear();
      copyrightElement.textContent = `© ${currentYear} Instagram Downloader. All rights reserved.`;
    }
  }

  addToHistory(url, processedData) {
    try {
      // Check if HistoryManager is available
      if (!window.historyManager || typeof window.historyManager.addHistoryItem !== 'function') {
        console.warn('HistoryManager not available, skipping history addition');
        return;
      }

      // Extract post code from URL for filename generation
      const postCodeMatch = url.match(/\/p\/([A-Za-z0-9_-]+)/);
      const postCode = postCodeMatch ? postCodeMatch[1] : null;
      
      if (!postCode) {
        console.warn('Could not extract post code from URL for history:', url);
        return;
      }

      // Convert images to filename references instead of base64 data
      const imageFilenames = [];
      if (processedData.allImages && Array.isArray(processedData.allImages)) {
        processedData.allImages.forEach((image, index) => {
          // Už se nepoužívají lokální /src/data/ cesty
          const staticPath = null;
          const localPath = staticPath || image.publicPath || '';

          imageFilenames.push({
            localPath: localPath,
            caption: image.caption || '',
            type: image.type || 'Image',
            url: image.url || ''
          });
        });
      }

      // Extract post data from processedData
      const postData = {
        url: url,
        username: processedData.processedResults?.[0]?.username || 'Unknown',
        caption: processedData.processedResults?.[0]?.caption || '',
        images: imageFilenames, // Use filenames instead of base64 data
        timestamp: Date.now(),
        type: 'post'
      };

      // Add to history
      window.historyManager.addHistoryItem(postData);
      console.log('Successfully added post to history with', imageFilenames.length, 'image filenames');
    } catch (error) {
      console.error('Error adding post to history:', error);
    }
  }

  /**
   * Clear the posts grid before starting new scraping
   */
  clearPostsGrid() {
    const postsGrid = document.getElementById('postsGrid');
    if (postsGrid) {
      postsGrid.innerHTML = '';
      console.log('Posts grid cleared before new scraping');
    }
  }

  static getInstance() {
    if (!FrontendScraper.instance) {
      FrontendScraper.instance = new FrontendScraper();
    }
    return FrontendScraper.instance;
  }
}

// Export to global scope
window.FrontendScraper = FrontendScraper;