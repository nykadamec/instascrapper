// UI Event Manager
// ============================================
// Handles event listeners and user interactions

class UIEventManager {
  constructor(elementsManager) {
    this.elementsManager = elementsManager;
    this.eventHandlers = {
      onStartClick: null,
      onPasteClick: null,
      onClearClick: null
    };
  }

  /**
   * Initialize event listeners
   */
  initEventListeners() {
    this.setupButtonListeners();
    this.setupInputListeners();
    this.setupKeyboardListeners();

    console.log('Event listeners initialized');
  }

  /**
   * Setup button event listeners
   */
  setupButtonListeners() {
    const { startBtn, pasteBtn, clearBtn } = this.elementsManager.getAllElements();

    // Start button
    if (startBtn && this.eventHandlers.onStartClick) {
      startBtn.addEventListener('click', this.eventHandlers.onStartClick);
    }

    // Paste button with mobile support
    if (pasteBtn && this.eventHandlers.onPasteClick) {
      pasteBtn.addEventListener('click', this.eventHandlers.onPasteClick);

      // Prevent zoom on mobile devices
      pasteBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
      }, { passive: false });

      pasteBtn.addEventListener('touchend', (e) => {
        e.preventDefault();
        // Execute the paste functionality
        this.eventHandlers.onPasteClick(e);
      }, { passive: false });
    }

    // Clear button with mobile support
    if (clearBtn && this.eventHandlers.onClearClick) {
      clearBtn.addEventListener('click', this.eventHandlers.onClearClick);

      // Prevent zoom on mobile devices
      clearBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
      }, { passive: false });

      clearBtn.addEventListener('touchend', (e) => {
        e.preventDefault();
        // Execute the clear functionality
        this.eventHandlers.onClearClick(e);
      }, { passive: false });
    }
  }

  /**
   * Setup input event listeners
   */
  setupInputListeners() {
    const { searchInput } = this.elementsManager.getAllElements();

    if (searchInput) {
      // Handle Enter key
      searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && this.eventHandlers.onStartClick) {
          this.eventHandlers.onStartClick(e);
        }
      });

      // Handle input changes for clear button visibility
      searchInput.addEventListener('input', () => {
        this.toggleClearButton();
      });

      // Initialize clear button state on load
      this.toggleClearButton();
    }
  }

  /**
   * Setup keyboard event listeners
   */
  setupKeyboardListeners() {
    // Global keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      // Ctrl/Cmd + K to focus search input
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        const searchInput = this.elementsManager.getElement('searchInput');
        if (searchInput) {
          searchInput.focus();
        }
      }

      // Escape to clear search
      if (e.key === 'Escape') {
        const searchInput = this.elementsManager.getElement('searchInput');
        if (searchInput && searchInput.value) {
          searchInput.value = '';
          this.toggleClearButton();
        }
      }
    });
  }

  /**
   * Toggle clear button visibility based on input content
   */
  toggleClearButton() {
    const { searchInput, clearBtn, pasteBtn } = this.elementsManager.getAllElements();

    if (!searchInput || !clearBtn || !pasteBtn) return;

    const hasValue = searchInput.value.trim().length > 0;
    console.log('toggleClearButton called, hasValue:', hasValue, 'input value:', searchInput.value);

    if (hasValue) {
      clearBtn.style.display = 'flex';
      clearBtn.style.visibility = 'visible';
      clearBtn.style.transform = 'translateX(10px) scale(0.8)';
      clearBtn.style.opacity = '0';
      // Trigger animation
      setTimeout(() => {
        clearBtn.style.opacity = '1';
        clearBtn.style.transform = 'translateX(0) scale(1)';
      }, 0);
      pasteBtn.style.borderTopLeftRadius = '0px';
      pasteBtn.style.borderBottomLeftRadius = '0px';
    } else {
      clearBtn.style.opacity = '0';
      clearBtn.style.visibility = 'hidden';
      clearBtn.style.transform = 'translateX(10px) scale(0.8)';
      pasteBtn.style.borderTopLeftRadius = '10px';
      pasteBtn.style.borderBottomLeftRadius = '10px';
      // Delay display none to allow transition
      setTimeout(() => {
        if (searchInput.value.trim().length === 0) {
          clearBtn.style.display = 'none';
        }
      }, 300);
    }
  }

  /**
   * Set event handler
   */
  setEventHandler(eventName, handler) {
    if (this.eventHandlers.hasOwnProperty(eventName)) {
      this.eventHandlers[eventName] = handler;
    }
  }

  /**
   * Get event handler
   */
  getEventHandler(eventName) {
    return this.eventHandlers[eventName];
  }

  /**
   * Remove all event listeners (cleanup)
   */
  removeAllListeners() {
    // This would need to store references to added listeners for proper cleanup
    console.log('Event listener cleanup not fully implemented');
  }
}

// Export for global access
window.UIEventManager = UIEventManager;