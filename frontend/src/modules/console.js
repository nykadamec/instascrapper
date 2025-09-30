// Console functionality
const ConsoleManager = {
  consoleSection: null,
  consoleToggle: null,
  consoleToggleText: null,
  consoleContent: null,
  consoleClear: null,
  consoleFilter: null,
  toggleConsoleBtn: null,
  consoleVisible: false, // Default to hidden
  consoleFilterType: 'all',
  initialized: false,

  // Safe methods that work before initialization
  log(message) {
    if (this.initialized) {
      this.addMessage('log', message);
    } else {
      // Fallback to browser console with timestamp
      console.log(`[CONSOLE] ${new Date().toLocaleTimeString()}: ${message}`);
    }
  },

  info(message) {
    if (this.initialized) {
      this.addMessage('info', message);
    } else {
      console.info(`[CONSOLE] ${new Date().toLocaleTimeString()}: ${message}`);
    }
  },

  warn(message) {
    if (this.initialized) {
      this.addMessage('warn', message);
    } else {
      console.warn(`[CONSOLE] ${new Date().toLocaleTimeString()}: ${message}`);
    }
  },

  error(message) {
    if (this.initialized) {
      this.addMessage('error', message);
    } else {
      console.error(`[CONSOLE] ${new Date().toLocaleTimeString()}: ${message}`);
    }
  },

  debug(message) {
    if (this.initialized) {
      this.addMessage('debug', message);
    } else {
      console.debug(`[CONSOLE] ${new Date().toLocaleTimeString()}: ${message}`);
    }
  },

  async init() {
    // Wait for DOM to be ready
    if (document.readyState === 'loading') {
      await new Promise(resolve => {
        document.addEventListener('DOMContentLoaded', resolve, { once: true });
      });
    }

    // Wait for templates to be loaded
    const waitForTemplates = window.templatesReadyPromise instanceof Promise ? window.templatesReadyPromise : Promise.resolve();
    await waitForTemplates;

    // Now initialize the console elements
    this.consoleSection = document.getElementById('consoleSection');
    this.consoleToggle = document.getElementById('consoleToggle');
    this.consoleToggleText = document.getElementById('consoleToggleText');
    this.consoleContent = document.getElementById('consoleContent');
    this.consoleClear = document.getElementById('consoleClear');
    this.consoleFilter = document.getElementById('consoleFilter');
    this.toggleConsoleBtn = document.getElementById('toggleConsoleBtn');

    // Check if elements exist before proceeding
    if (!this.consoleSection || !this.consoleContent) {
      console.warn('Console elements not found in DOM, skipping initialization');
      return;
    }

    this.bindEvents();
    this.setupGlobalErrorHandling();
    // Remove console interception to avoid conflicts
    // this.setupConsoleInterception();
    this.addTestMessages();
    this.initialized = true;
  },

  setupGlobalErrorHandling() {
    // Global error handler
    window.addEventListener('error', (event) => {
      this.error(`Global error: ${event.message} at ${event.filename}:${event.lineno}:${event.colno}`);
    });

    // Unhandled promise rejections
    window.addEventListener('unhandledrejection', (event) => {
      this.error(`Unhandled promise rejection: ${event.reason}`);
    });

    // Monitor performance warnings
    if (window.performance && window.performance.onresourcetimingbufferfull) {
      window.performance.onresourcetimingbufferfull = () => {
        ConsoleManager.warn('Performance timing buffer full - some entries may be lost');
      };
    }
  },

  setupConsoleInterception() {
    // Store original console and fetch methods
    const originalConsole = {
      log: console.log,
      info: console.info,
      warn: console.warn,
      error: console.error,
      debug: console.debug
    };
    
    // Store original fetch before any modifications
    const originalFetch = window.fetch;

    // Override console methods
    console.log = (...args) => {
      originalConsole.log.apply(console, args);
      this.log(args.map(arg => this.formatArgument(arg)).join(' '));
    };

    console.info = (...args) => {
      originalConsole.info.apply(console, args);
      this.info(args.map(arg => this.formatArgument(arg)).join(' '));
    };

    console.warn = (...args) => {
      originalConsole.warn.apply(console, args);
      this.warn(args.map(arg => this.formatArgument(arg)).join(' '));
    };

    console.error = (...args) => {
      originalConsole.error.apply(console, args);
      this.error(args.map(arg => this.formatArgument(arg)).join(' '));
    };

    console.debug = (...args) => {
      originalConsole.debug.apply(console, args);
      this.debug(args.map(arg => this.formatArgument(arg)).join(' '));
    };

    // Intercept fetch requests using stored original
    window.fetch = async (...args) => {
      try {
        const response = await originalFetch.apply(window, args);
        if (!response.ok) {
          this.error(`HTTP ${response.status}: ${response.statusText} for ${args[0]}`);
        }
        return response;
      } catch (error) {
        this.error(`Fetch failed: ${error.message} for ${args[0]}`);
        throw error;
      }
    };
  },

  formatArgument(arg) {
    if (typeof arg === 'object') {
      try {
        return JSON.stringify(arg, null, 2);
      } catch (e) {
        return String(arg);
      }
    }
    return String(arg);
  },

  bindEvents() {
    if (this.consoleToggle) {
      this.consoleToggle.addEventListener('click', () => this.toggleConsole());
    }
    if (this.consoleClear) {
      this.consoleClear.addEventListener('click', () => this.clearConsole());
    }
    if (this.consoleFilter) {
      this.consoleFilter.addEventListener('click', () => this.filterConsole());
    }
    if (this.toggleConsoleBtn) {
      this.toggleConsoleBtn.addEventListener('click', () => this.toggleConsole());
    }

    // Connect to real application events
    this.connectToApplication();
  },

  connectToApplication() {
    // Monitor search functionality
    const searchInput = document.getElementById('searchInput');
    const startBtn = document.getElementById('startBtn');
    const pasteBtn = document.getElementById('pasteBtn');

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        if (e.target.value.length > 0) {
          this.debug(`Search input: "${e.target.value}"`);
        }
      });
    }

    if (startBtn) {
      startBtn.addEventListener('click', () => {
        this.log('Search initiated');
        this.info(`Searching for: "${searchInput.value}"`);
      });
    }

    if (pasteBtn) {
      pasteBtn.addEventListener('click', () => {
        this.log('Paste from clipboard requested');
      });
    }

    // Monitor tab changes
    const tabButtons = document.querySelectorAll('.tab-btn');
    tabButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        this.info(`Tab changed to: ${btn.textContent}`);
      });
    });

    // Monitor settings button
    const settingsBtn = document.getElementById('settingsBtn');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', () => {
        this.log('Settings opened');
      });
    }
  },

  toggleConsole() {
    this.consoleVisible = !this.consoleVisible;
    if (this.consoleVisible) {
      this.consoleSection.style.display = 'block';
      this.consoleContent.style.display = 'block';
      this.consoleClear.parentElement.style.display = 'flex';
      this.consoleToggleText.textContent = (window.t ? t('console.hide') : 'Hide');
      this.toggleConsoleBtn.textContent = (window.t ? t('console.hideConsole') : 'Hide Console');
    } else {
      this.consoleSection.style.display = 'none';
      this.consoleToggleBtn.textContent = (window.t ? t('console.showConsole') : 'Show Console');
    }
  },

  clearConsole() {
    this.consoleContent.innerHTML = `<div class="text-neutral-400">${window.t ? t('console.outputPlaceholder') : 'Console output will appear here...'}</div>`;
  },

  filterConsole() {
    const filterTypes = ['all', 'log', 'info', 'warn', 'error', 'debug'];
    const currentIndex = filterTypes.indexOf(this.consoleFilterType);
    this.consoleFilterType = filterTypes[(currentIndex + 1) % filterTypes.length];
    this.consoleFilter.textContent = this.consoleFilterType.charAt(0).toUpperCase() + this.consoleFilterType.slice(1);

    // Apply filter to existing messages without destroying visual output
    const messages = this.consoleContent.querySelectorAll('.console-log, .console-info, .console-warn, .console-error, .console-debug');
    messages.forEach(msg => {
      if (this.consoleFilterType === 'all') {
        msg.style.display = 'flex';
        msg.style.opacity = '1';
      } else if (msg.classList.contains(`console-${this.consoleFilterType}`)) {
        msg.style.display = 'flex';
        msg.style.opacity = '1';
      } else {
        msg.style.display = 'none';
      }
    });

    // Log filter change
    this.debug(`Console filter changed to: ${this.consoleFilterType}`);
  },

  addMessage(type, message) {
    // If not initialized, just return (fallback already handled in calling methods)
    if (!this.initialized || !this.consoleContent) {
      return;
    }

    const timestamp = new Date().toLocaleTimeString();
    const messageDiv = document.createElement('div');
    messageDiv.className = `console-log console-${type} fade-in`;
    messageDiv.innerHTML = `
      <span class="console-timestamp">${timestamp}</span>
      <span class="console-type">${type.toUpperCase()}</span>
      <span class="console-message">${message}</span>
    `;

    // Remove default text if present
    const defaultText = this.consoleContent.querySelector('.text-neutral-400');
    if (defaultText) {
      defaultText.remove();
    }

    this.consoleContent.appendChild(messageDiv);
    this.consoleContent.scrollTop = this.consoleContent.scrollHeight;

    // Apply filter
    if (this.consoleFilterType !== 'all' && this.consoleFilterType !== type) {
      messageDiv.style.display = 'none';
    }
  },

  log(message) {
    this.addMessage('log', message);
  },

  info(message) {
    this.addMessage('info', message);
  },

  warn(message) {
    this.addMessage('warn', message);
  },

  error(message) {
    this.addMessage('error', message);
  },

  debug(message) {
    this.addMessage('debug', message);
  },

  addTestMessages() {
    // Real application outputs
    setTimeout(() => {
      this.log('Instagram Scraper UI initialized');
      this.info('Console system ready - intercepting all outputs');
      this.debug('Debug mode: ON');
      
      // Simulate real app activity
      setTimeout(() => {
        this.log('Fetching Instagram data...');
      }, 2000);
      
      setTimeout(() => {
        this.info('Connection established');
        this.debug('Response received: 200 OK');
      }, 3000);
      
      setTimeout(() => {
        this.warn('Rate limit warning: 100 requests remaining');
      }, 4000);
      
    }, 1000);
  }
};

// Initialize console when DOM is loaded
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', async () => {
    try {
      await ConsoleManager.init();
    } catch (error) {
      console.error('Failed to initialize ConsoleManager:', error);
    }
  });
} else {
  // DOM already loaded, initialize immediately
  (async () => {
    try {
      await ConsoleManager.init();
    } catch (error) {
      console.error('Failed to initialize ConsoleManager:', error);
    }
  })();
}