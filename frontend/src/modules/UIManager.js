// UI Manager Module
// ============================================
// Main UI coordinator that uses specialized managers for different functionalities

class UIManager {
  constructor() {
    // Initialize sub-managers
    this.elementsManager = new UIElementsManager();
    this.themeManager = new UIThemeManager(this.elementsManager);
    this.toastManager = new UIToastManager(this.elementsManager);
    this.progressManager = new UIProgressManager(this.elementsManager);
    this.dragDropManager = new UIDragDropManager(this.elementsManager);
    this.eventManager = new UIEventManager(this.elementsManager);

    // Legacy properties for backward compatibility
    this.elements = {};
    this.onStartClick = null;
    this.onPasteClick = null;
    this.onClearClick = null;

    const setup = () => {
      this.elements = this.elementsManager.initializeElements();
      this.themeManager.initializeTheme();
    };

    if (window.templatesReady) {
      setup();
    } else if (window.templatesReadyPromise instanceof Promise) {
      window.templatesReadyPromise.then(() => setup());
    } else {
      setup();
    }
  }

  init() {
    const runInit = () => {
      this.elements = this.elementsManager.initializeElements();

      // Setup event handlers in event manager
      this.eventManager.setEventHandler('onStartClick', this.onStartClick);
      this.eventManager.setEventHandler('onPasteClick', this.onPasteClick);
      this.eventManager.setEventHandler('onClearClick', this.onClearClick);

      this.eventManager.initEventListeners();
      this.dragDropManager.initializeDragAndDrop(this.onDropCallback);
      this.eventManager.toggleClearButton(); // Initial check for clear button visibility
    };

    if (window.templatesReady) {
      runInit();
    } else if (window.templatesReadyPromise instanceof Promise) {
      window.templatesReadyPromise.then(() => runInit());
    } else {
      runInit();
    }
  }

  initEventListeners() {
    const { startBtn, pasteBtn, clearBtn, searchInput } = this.elements;

    // Set up click handlers
    if (startBtn && this.onStartClick) {
      startBtn.addEventListener('click', this.onStartClick);
    }
    
    if (pasteBtn && this.onPasteClick) {
      pasteBtn.addEventListener('click', this.onPasteClick);
      
      // Prevent zoom on mobile devices when clicking paste button
      pasteBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
      }, { passive: false });
      
      pasteBtn.addEventListener('touchend', (e) => {
        e.preventDefault();
        // Execute the paste functionality
        this.onPasteClick(e);
      }, { passive: false });
    }
    
    if (clearBtn && this.onClearClick) {
      clearBtn.addEventListener('click', this.onClearClick);
      
      // Prevent zoom on mobile devices when clicking clear button
      clearBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
      }, { passive: false });
      
      clearBtn.addEventListener('touchend', (e) => {
        e.preventDefault();
        // Execute the clear functionality
        this.onClearClick(e);
      }, { passive: false });
    }

    // Add input event listener to show/hide clear button
    if (searchInput) {
      searchInput.addEventListener('input', () => this.toggleClearButton());

      // Add real-time URL validation
      searchInput.addEventListener('input', () => this.validateUrlInput());
    }
  }

  // ============================================
  // Element Initialization
  // ============================================
  
  initializeElements() {
    return {
      // Input elements
      searchInput: document.getElementById('searchInput'),
      startBtn: document.getElementById('startBtn'),
      pasteBtn: document.getElementById('pasteBtn'),
      clearBtn: document.getElementById('clearBtn'),
      clearSeparator: document.getElementById('clearSeparator'),
      
      // State elements
      loadingState: document.getElementById('loadingState'),
      errorState: document.getElementById('errorState'),
      errorMessage: document.getElementById('errorMessage'),
      emptyState: document.getElementById('emptyState'),
      
      // Progress elements
      loadingMessage: document.getElementById('loadingMessage'),
      
      // Session elements
      closeSessionBtn: document.getElementById('closeSessionBtn'),
      clearPostsBtn: document.getElementById('clearPostsBtn'),
      copyrightText: document.getElementById('copyrightText'),
      
      // Theme elements
      themeToggle: document.getElementById('themeToggle'),
      
      // Toast container
      toastContainer: document.getElementById('toastContainer'),

      // Confirm modal elements
      confirmModal: document.getElementById('confirmModal'),
      confirmTitle: document.getElementById('confirmTitle'),
      confirmMessage: document.getElementById('confirmMessage'),
      confirmOkBtn: document.getElementById('confirmOkBtn'),
      confirmCancelBtn: document.getElementById('confirmCancelBtn'),
      confirmOkText: document.getElementById('confirmOkText')
      ,
      // Action sheet elements
      actionSheet: document.getElementById('actionSheet'),
      actionSheetContent: document.getElementById('actionSheetContent'),
      actionSheetList: document.getElementById('actionSheetList'),
      actionSheetCancel: document.getElementById('actionSheetCancel'),
      actionSheetTitle: document.getElementById('actionSheetTitle')
    };
  }

  // ============================================
  // Theme Management
  // ============================================
  
  initializeTheme() {
    return this.themeManager.initializeTheme();
  }

  // ============================================
  // Progress Management
  // ============================================
  
  updateProgress(percentage, message = '', processDescription = '') {
    return this.progressManager.updateProgress(percentage, message, processDescription);
  }

  resetProgress() {
    return this.progressManager.resetProgress();
  }

  // ============================================
  // Toast Notifications
  // ============================================
  
  showToast(message, type = 'info') {
    return this.toastManager.showToast(message, type);
  }

  // ============================================
  // State Management
  // ============================================
  
  showLoadingState() {
    this.hideAllStates();
    if (this.elements.loadingState) {
      this.elements.loadingState.classList.remove('hidden');
      this.animateIn(this.elements.loadingState);
    }
  }

  showErrorState(message = '') {
    this.hideAllStates();
    if (this.elements.errorState) {
      this.elements.errorState.classList.remove('hidden');
      this.animateIn(this.elements.errorState);
    }
    if (this.elements.errorMessage && message) {
      // NOTE: Error messages are dynamic; caller should pass localized text
      this.elements.errorMessage.textContent = message;
    }
  }

  showEmptyState() {
    this.hideAllStates();
    if (this.elements.emptyState) {
      this.elements.emptyState.classList.remove('hidden');
      this.animateIn(this.elements.emptyState);
    }
  }

  hideAllStates() {
    const states = [this.elements.loadingState, this.elements.errorState, this.elements.emptyState];
    states.forEach(state => {
      if (state && !state.classList.contains('hidden')) {
        this.animateOut(state).then(() => {
          state.classList.add('hidden');
        });
      }
    });
  }

  resetUIState() {
    ConsoleManager.log('Resetting UI state...');
    
    // Clear input field
    if (this.elements.searchInput) {
      this.elements.searchInput.value = '';
    }
    this.toggleClearButton();
    
    // Reset progress
    this.resetProgress();
    
    // Show empty state
    this.showEmptyState();
    
    ConsoleManager.log('UI state reset to initial state');
  }

  // ============================================
  // Input Management
  // ============================================
  
  toggleClearButton() {
    return this.eventManager.toggleClearButton();
  }

  clearInput() {
    if (this.elements.searchInput) {
      this.elements.searchInput.value = '';
    }
    this.toggleClearButton();
    this.validateUrlInput(); // Reset validation visual indicators
    ConsoleManager.log('Input cleared');
  }

  setStartButtonLoading(isLoading) {
    const { startBtn } = this.elements;
    if (!startBtn) return;

    if (isLoading) {
      startBtn.disabled = true;
      if (!startBtn.dataset.originalIcon) {
        startBtn.dataset.originalIcon = startBtn.innerHTML;
      }
      startBtn.innerHTML = '<div class="animate-spin w-3 h-3 border-2 border-neutral-400 border-t-transparent rounded-full"></div>';
    } else {
      startBtn.disabled = false;
      if (startBtn.dataset.originalIcon) {
        startBtn.innerHTML = startBtn.dataset.originalIcon;
      }
      if (window.lucide) {
        lucide.createIcons();
      }
    }
  }

  /**
   * Validate URL input and update UI accordingly
   */
  validateUrlInput() {
    const { searchInput } = this.elements;
    if (!searchInput) return false;
    
    const url = searchInput.value.trim();
    const validationIcon = document.getElementById('url-validation');
    const errorIcon = document.getElementById('url-error');
    
    if (url.length === 0) {
      // Hide icons when input is empty and reset padding
      validationIcon?.classList.add('hidden');
      errorIcon?.classList.add('hidden');
      searchInput.classList.remove('border-green-500', 'border-red-500', 'pl-10');
      searchInput.classList.add('border-neutral-800', 'pl-3');
      return false;
    }
    
    // Instagram URL validation regex
    const instagramRegex = /^https?:\/\/(www\.)?instagram\.com\/(p|reel|tv)\/[A-Za-z0-9_-]+\/?(?:\?.*)?$/;
    
    if (instagramRegex.test(url)) {
      // Valid URL - green color and check icon
      validationIcon?.classList.remove('hidden');
      errorIcon?.classList.add('hidden');
      searchInput.classList.remove('border-neutral-800', 'border-red-500', 'pl-3');
      searchInput.classList.add('border-green-500', 'pl-10');
      return true;
    } else {
      // Invalid URL - red color and error icon
      errorIcon?.classList.remove('hidden');
      validationIcon?.classList.add('hidden');
      searchInput.classList.remove('border-neutral-800', 'border-green-500', 'pl-3');
      searchInput.classList.add('border-red-500', 'pl-10');
      return false;
    }
  }

  // ============================================
  // Drag & Drop Support
  // ============================================
  
  initializeDragAndDrop(onDropCallback) {
    this.onDropCallback = onDropCallback;
    return this.dragDropManager.initializeDragAndDrop(onDropCallback);
  }

  // ============================================
  // Clipboard Operations
  // ============================================
  
  async pasteFromClipboard() {
    const { pasteBtn, searchInput } = this.elements;
    if (!pasteBtn || !searchInput) return;
    
    const originalIcon = pasteBtn.innerHTML;

    try {
      // Try modern Clipboard API first
      if (navigator.clipboard && navigator.clipboard.readText) {
        ConsoleManager.log('Attempting to paste using Clipboard API');
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          searchInput.value = text.trim();
          ConsoleManager.log(`Text pasted using Clipboard API: ${text.substring(0, 50)}...`);
          this.showPasteSuccess(pasteBtn, originalIcon);
          this.validateUrlInput();
          return true;
        }
      }
      
      // Fallback to execCommand
      ConsoleManager.log('Attempting to paste using execCommand');
      
      // Focus input and use execCommand
      searchInput.focus();
      searchInput.select();
      
      // Use execCommand to paste
       const successful = document.execCommand('paste');
       if (successful && searchInput.value.trim()) {
         ConsoleManager.log(`Text pasted using execCommand: ${searchInput.value.substring(0, 50)}...`);
         
         // Reset zoom to 100% after paste
         setTimeout(() => {
           searchInput.blur();
           document.body.style.zoom = '1';
           document.documentElement.style.zoom = '1';
           // Also try viewport meta tag approach
           const viewport = document.querySelector('meta[name="viewport"]');
           if (viewport) {
             viewport.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no';
           }
         }, 100);
         
         this.showPasteSuccess(pasteBtn, originalIcon);
         this.validateUrlInput();
         return true;
       } else {
         ConsoleManager.log('Both Clipboard API and execCommand failed');
         // Silently fail without showing error message
         return false;
       }

    } catch (err) {
      ConsoleManager.error(`Paste operation failed: ${err.message}`);
      this.showPasteError(pasteBtn, originalIcon);
      return false;
    }
  }

  showPasteSuccess(pasteBtn, originalIcon) {
    pasteBtn.innerHTML = '<i data-lucide="check" class="w-3 h-3"></i>';
    if (window.lucide) lucide.createIcons();
    this.toggleClearButton();

    setTimeout(() => {
      pasteBtn.innerHTML = originalIcon;
      if (window.lucide) lucide.createIcons();
    }, 1000);
  }

  showPasteError(pasteBtn, originalIcon) {
    pasteBtn.innerHTML = '<i data-lucide="x" class="w-3 h-3"></i>';
    if (window.lucide) lucide.createIcons();

    setTimeout(() => {
      pasteBtn.innerHTML = originalIcon;
      if (window.lucide) lucide.createIcons();
    }, 2000);
  }

  // ============================================
  // Animation Helpers
  // ============================================
  
  animateIn(element) {
    if (window.Motion) {
      return Motion.animate(element,
        { opacity: [0, 1], scale: [0.9, 1] },
        { duration: 0.3, ease: "easeOut" }
      );
    }
    return Promise.resolve();
  }

  animateOut(element) {
    if (window.Motion) {
      return Motion.animate(element,
        { opacity: [1, 0], scale: [1, 0.9] },
        { duration: 0.2, ease: "easeIn" }
      ).finished;
    }
    return Promise.resolve();
  }

  // ============================================
  // Lazy Loading
  // ============================================
  
  initializeLazyLoading() {
    const imageObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const img = entry.target;
          img.src = img.dataset.src;
          img.classList.remove('blur-sm');
          img.classList.add('transition-all', 'duration-300');
          imageObserver.unobserve(img);
        }
      });
    }, { rootMargin: '50px' });

    // Observe all images with data-src
    document.querySelectorAll('img[data-src]').forEach(img => {
      imageObserver.observe(img);
    });
  }

  // ============================================
  // Utility Methods
  // ============================================
  
  getElement(id) {
    return this.elements[id] || document.getElementById(id);
  }

  updateElement(id, content) {
    const element = this.getElement(id);
    if (element) {
      element.textContent = content;
    }
  }

  /**
   * Show confirm dialog in app style
   * @param {Object} options { title, message, okText, cancelText, variant }
   * @returns {Promise<boolean>} resolves true if confirmed
   */
  showConfirmDialog(options = {}) {
    const {
      // NOTE: Defaults now sourced from i18n where available
      title = (window.t ? t('confirm.title') : 'Confirmation'),
      message = (window.t ? t('confirm.message') : 'Are you sure you want to continue?'),
      okText = (window.t ? t('confirm.ok') : 'Confirm'),
      cancelText = (window.t ? t('confirm.cancel') : 'Cancel'),
      variant = 'danger' // danger | primary
    } = options;

    const { confirmModal, confirmTitle, confirmMessage, confirmOkBtn, confirmCancelBtn, confirmOkText } = this.elements;
    if (!confirmModal || !confirmOkBtn || !confirmCancelBtn) {
      // Fallback na native confirm (localized message if available)
      return Promise.resolve(window.confirm(message));
    }

    // Nastavit texty
    if (confirmTitle) confirmTitle.textContent = title;
    if (confirmMessage) confirmMessage.textContent = message;
    if (confirmOkText) confirmOkText.textContent = okText;
    if (confirmCancelBtn) confirmCancelBtn.textContent = cancelText;

    // Styl varianty
    try {
      confirmOkBtn.classList.remove('bg-blue-600','hover:bg-blue-700','bg-red-600','hover:bg-red-700');
      if (variant === 'primary') {
        confirmOkBtn.classList.add('bg-blue-600','hover:bg-blue-700');
      } else {
        confirmOkBtn.classList.add('bg-red-600','hover:bg-red-700');
      }
    } catch (_) {}

    // Zobrazit modal
    confirmModal.classList.remove('hidden');
    if (window.Motion) {
      try { Motion.animate(confirmModal, { opacity: [0, 1] }, { duration: 0.15 }); } catch (_) {}
    }

    return new Promise((resolve) => {
      const onCancel = () => {
        cleanup();
        resolve(false);
      };
      const onOk = () => {
        cleanup();
        resolve(true);
      };

      const onBackdrop = (e) => {
        if (e.target === confirmModal) {
          onCancel();
        }
      };

      const onKey = (e) => {
        if (e.key === 'Escape') onCancel();
        if (e.key === 'Enter') onOk();
      };

      const cleanup = () => {
        confirmModal.classList.add('hidden');
        confirmOkBtn.removeEventListener('click', onOk);
        confirmCancelBtn.removeEventListener('click', onCancel);
        confirmModal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKey);
      };

      confirmOkBtn.addEventListener('click', onOk);
      confirmCancelBtn.addEventListener('click', onCancel);
      confirmModal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKey);
      // Focus na Cancel pro bezpečnější default
      try { confirmCancelBtn.focus(); } catch (_) {}
    });
  }

  /**
   * Show action sheet (bottom sheet) with actions
   * @param {Array<{id:string,label:string,icon?:string,variant?:'default'|'danger'}>} actions
   * @param {Object} options { title }
   * @returns {Promise<string|null>} resolves with selected action id or null (cancel)
   */
  showActionSheet(actions = [], options = {}) {
    const { title = '' } = options;
    const { actionSheet, actionSheetList, actionSheetCancel, actionSheetTitle, actionSheetContent } = this.elements;
    if (!actionSheet || !actionSheetList || !actionSheetCancel) return Promise.resolve(null);

    // Build list
    actionSheetList.innerHTML = '';
    actions.forEach((act) => {
      const btn = document.createElement('button');
      btn.className = `w-full text-left px-3 py-3 rounded-xl text-sm flex items-center gap-2 ${act.variant === 'danger' ? 'bg-red-600/10 text-red-300 hover:bg-red-600/20' : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'}`;
      btn.dataset.actionId = act.id;
      btn.innerHTML = `${act.icon ? `<i data-lucide="${act.icon}" class="w-4 h-4"></i>` : ''}<span>${act.label}</span>`;
      actionSheetList.appendChild(btn);
    });

    // Title
    if (actionSheetTitle) {
      if (title) {
        actionSheetTitle.textContent = title;
        actionSheetTitle.classList.remove('hidden');
      } else {
        actionSheetTitle.classList.add('hidden');
      }
    }

    // Prevent concurrent opens
    this._sheetOpen = true;

    // Stop propagation inside content to avoid backdrop interactions
    try {
      if (actionSheetContent) {
        const stop = (e) => { e.stopPropagation(); };
        actionSheetContent.addEventListener('click', stop, { passive: true });
        actionSheetContent.addEventListener('pointerdown', stop, { passive: true });
        actionSheetContent.addEventListener('touchstart', stop, { passive: true });
      }
    } catch (_) {}

    // Show sheet
    actionSheet.classList.remove('hidden');
    // Force visible state (skip Motion animations for reliability on iOS)
    try {
      if (actionSheetContent) {
        actionSheetContent.style.transform = 'translateY(0px)';
        actionSheetContent.style.opacity = '1';
      }
    } catch (_) {}

    if (window.lucide) {
      try { lucide.createIcons(); } catch (_) {}
    }

    return new Promise((resolve) => {
      const openedAt = Date.now();
      const allowBackdrop = () => Date.now() - openedAt > 300; // guard (kept for potential future use)
      const onCancel = () => { cleanup(); resolve(null); };
      // Swallow stray events for a short time on iOS (ghost click after long-press)
      const swallow = (e) => { try { e.stopPropagation(); e.stopImmediatePropagation(); } catch (_) {} };
      window.addEventListener('click', swallow, true);
      window.addEventListener('pointerup', swallow, true);
      window.addEventListener('touchend', swallow, true);
      setTimeout(() => {
        try {
          window.removeEventListener('click', swallow, true);
          window.removeEventListener('pointerup', swallow, true);
          window.removeEventListener('touchend', swallow, true);
        } catch (_) {}
      }, 450);

      const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
      const onClick = (e) => {
        const btn = e.target.closest('button[data-action-id]');
        if (btn) {
          const id = btn.dataset.actionId;
          cleanup();
          resolve(id);
        }
      };
      const cleanup = () => {
        actionSheet.classList.add('hidden');
        actionSheetCancel.removeEventListener('click', onCancel);
        document.removeEventListener('keydown', onKey);
        actionSheetList.removeEventListener('click', onClick);
        this._sheetOpen = false;
        // Reset inline styles for next open
        try {
          if (actionSheetContent) {
            actionSheetContent.style.transform = '';
            actionSheetContent.style.opacity = '';
          }
        } catch (_) {}
      };
      actionSheetCancel.addEventListener('click', onCancel);
      document.addEventListener('keydown', onKey);
      actionSheetList.addEventListener('click', onClick);
    });
  }
}

// Export for use in other modules
window.UIManager = UIManager;