// Instagram Scraper - Main Application Logic
// ============================================

// Configuration storage
let appConfig = null;

// Load configuration from backend
async function loadConfig() {
    try {
        const response = await fetch('/config');
        if (response.ok) {
            appConfig = await response.json();
            console.log('Configuration loaded:', appConfig);
        } else {
            console.warn('Failed to load configuration, using defaults');
            appConfig = { NEED_MOBILE: true }; // Default to requiring mobile
        }
    } catch (error) {
        console.error('Error loading configuration:', error);
        appConfig = { NEED_MOBILE: true }; // Default to requiring mobile
    }
}

// Mobile device detection
function isMobileDevice() {
    // Check user agent for mobile devices
    const userAgent = navigator.userAgent || navigator.vendor || window.opera;
    const mobileRegex = /android|avantgo|blackberry|blazer|compal|elaine|fennec|hiptop|iemobile|ip(hone|od)|iris|kindle|lge |maemo|midp|mmp|netfront|opera m(ob|in)i|palm( os)?|phone|p(ixi|re)\/|plucker|pocket|psp|series(4|6)0|symbian|treo|up\.(browser|link)|vodafone|wap|windows (ce|phone)|xda|xiino/i;

    // Check screen width (mobile-first approach)
    const isSmallScreen = window.innerWidth <= 768;

    // Check for touch capability
    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || navigator.msMaxTouchPoints > 0;

    return mobileRegex.test(userAgent) || (isSmallScreen && hasTouch);
}

// Show mobile-only message
function showMobileOnlyMessage() {
    document.body.innerHTML = `
    <div style="
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 2rem;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #0a0a0a;
      color: #ffffff;
      text-align: center;
    ">
      <div style="
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 1rem;
        padding: 2rem;
        max-width: 400px;
        backdrop-filter: blur(10px);
      ">
        <h1 style="
          font-size: 1.5rem;
          font-weight: 600;
          margin-bottom: 1rem;
          color: #ffffff;
        ">
          📱 Mobilní aplikace
        </h1>
        <p style="
          font-size: 1rem;
          line-height: 1.5;
          margin-bottom: 1.5rem;
          color: #a1a1aa;
        ">
          Tato aplikace je navržena pouze pro mobilní zařízení. Otevřete prosím tuto stránku na vašem smartphonu nebo tabletu.
        </p>
        <div style="
          font-size: 0.875rem;
          color: #71717a;
        ">
          Podporované: iOS, Android, mobilní prohlížeče
        </div>
      </div>
    </div>
  `;
}

// Check if mobile is required and device is mobile
async function checkMobileRequirement() {
    // Load configuration first
    await loadConfig();

    // Check if mobile is required
    const needMobile = appConfig && appConfig.NEED_MOBILE === true;

    if (needMobile && !isMobileDevice()) {
        // Wait for DOM to be ready before showing message
        if (document.body) {
            showMobileOnlyMessage();
        } else {
            document.addEventListener('DOMContentLoaded', showMobileOnlyMessage);
        }
        // Stop execution completely - prevent any further initialization
        return false;
    }
    return true;
}

// Initialize mobile check
checkMobileRequirement().then((canProceed) => {
    if (canProceed) {
        console.log('Mobile requirement check passed');
    } else {
        console.log('Mobile requirement check failed - stopping application initialization');
    }
}).catch(error => {
    console.error('Mobile requirement check failed:', error);
});

// Initialize Lucide icons
lucide.createIcons();

// Safe Motion alias: use global Motion or motion from the CDN, or provide a no-op fallback
const Motion = window.Motion || window.motion || {
    animate: (element, props, opts) => {
        const p = Promise.resolve();
        return {
            finished: p,
            then: (cb) => p.then(cb)
        };
    }
};


// ============================================
// Application Initialization
// ============================================

if (!window.templatesReadyPromise) {
    const deferred = {};
    window.templatesReadyPromise = new Promise((resolve, reject) => {
        deferred.resolve = resolve;
        deferred.reject = reject;
    });
    window.__resolveTemplatesReady = deferred.resolve;
    window.__rejectTemplatesReady = deferred.reject;
}

async function loadTemplates() {
    const mount = document.getElementById('appRoot') || document.querySelector('.mx-auto.max-w-md.px-3');
    if (!mount) throw new Error('Error: appRoot container not found');

    // Clear existing inline content to avoid duplicate IDs
    try { mount.innerHTML = ''; } catch (_) {}

    const templateEvents = window.__templateEvents || new Set();
    window.__templateEvents = templateEvents;

    const parts = [
        { path: '/src/templates/top-app-bar.html', targetSelector: '#appRoot' },
        {
            path: '/src/templates/tabs.html',
            targetSelector: '#appRoot',
            callback: () => {
                templateEvents.add('templates:tabsReady');
                document.dispatchEvent(new Event('templates:tabsReady'));
            }
        },
        { path: '/src/templates/posts-content.html', targetSelector: '#postsContent', deps: ['templates:tabsReady'] },
        {
            path: '/src/templates/history-content.html',
            targetSelector: '#historyContent',
            deps: ['templates:tabsReady'],
            callback: () => {
                templateEvents.add('templates:historyReady');
                document.dispatchEvent(new Event('templates:historyReady'));
            }
        },
        { path: '/src/templates/profiles-content.html', targetSelector: '#profilesContent', deps: ['templates:tabsReady'] },
        { path: '/src/templates/export-content.html', targetSelector: '#exportContent', deps: ['templates:tabsReady'] },
        { path: '/src/templates/console-section.html', targetSelector: '#appRoot' },
        { path: '/src/templates/footer.html', targetSelector: 'body' },
        { path: '/src/templates/fullscreen-modal.html', targetSelector: 'body' },
        { path: '/src/templates/toast-container.html', targetSelector: 'body' },
        { path: '/src/templates/confirm-modal.html', targetSelector: 'body' },
        { path: '/src/templates/action-sheet.html', targetSelector: 'body' },
        { path: '/src/templates/auth-modal.html', targetSelector: 'body' },
        { path: '/src/templates/user-menu.html', targetSelector: 'body' },
        { path: '/src/templates/user-settings-modal.html', targetSelector: 'body' },
    ];

    for (const item of parts) {
        if (Array.isArray(item.deps) && item.deps.length > 0) {
            await Promise.all(item.deps.map((eventName) => {
                if (templateEvents.has(eventName)) {
                    return Promise.resolve();
                }
                return new Promise((resolve) => {
                    const handler = () => {
                        document.removeEventListener(eventName, handler);
                        templateEvents.add(eventName);
                        resolve();
                    };
                    document.addEventListener(eventName, handler, { once: true });
                });
            }));
        }
        const res = await fetch(item.path, { cache: 'no-store' });
        if (!res.ok) throw new Error(`Error: Failed to load template ${item.path}`);
        const html = await res.text();
        const target = item.targetSelector === 'body' ? document.body : document.querySelector(item.targetSelector) || mount;
        target.insertAdjacentHTML('beforeend', html);
        if (item.callback && typeof item.callback === 'function') {
            try { item.callback(); } catch (err) { console.error('Error running template callback for', item.path, err); }
        }
    }

    if (window.lucide) try { lucide.createIcons(); } catch (_) {}
    if (window.i18n && typeof i18n.applyTranslations === 'function') {
        try { i18n.applyTranslations(document); } catch (_) {}
    }
}

document.addEventListener('DOMContentLoaded', async() => {
    // Check mobile requirement before initializing anything
    const canProceed = await checkMobileRequirement();
    if (!canProceed) {
        console.log('Application initialization stopped due to mobile requirement');
        return; // Stop all further initialization
    }

    async function ensureLoaderInjected() {
        if (document.getElementById('appLoader')) return;
        try {
            const res = await fetch('/src/templates/app-loader.html', { cache: 'no-store' });
            if (res.ok) {
                const html = await res.text();
                document.body.insertAdjacentHTML('beforeend', html);
            }
        } catch (_) {}
    }

    const getLoaderElements = () => {
        const loader = document.getElementById('appLoader');
        return {
            loader,
            spinner: loader?.querySelector('.loader-spinner') || null,
            text: loader?.querySelector('.loader-text') || null,
            error: loader?.querySelector('.loader-error') || null,
        };
    };

    const showLoaderMessage = (message) => {
        const { loader, spinner, text, error } = getLoaderElements();
        if (!loader) return;
        if (spinner) spinner.style.removeProperty('display');
        if (text && message) text.textContent = message;
        if (error) {
            error.textContent = '';
            error.style.display = 'none';
        }
    };

    const showLoaderError = (message) => {
        const { loader, spinner, text, error } = getLoaderElements();
        if (!loader) return;
        if (spinner) spinner.style.setProperty('display', 'none');
        if (text) text.textContent = '';
        if (error) {
            error.textContent = message;
            error.style.display = 'block';
        }
    };

    const hideLoader = () => {
        const { loader } = getLoaderElements();
        if (!loader) return;
        try { loader.remove(); } catch (_) {}
    };

    try {
        await ensureLoaderInjected();
        showLoaderMessage('Preparing interface…');
        await loadTemplates();
        showLoaderMessage('Initializing modules…');
        window.templatesReady = true;
        if (typeof window.__resolveTemplatesReady === 'function') {
            try { window.__resolveTemplatesReady(); } catch (_) {}
        }
        document.dispatchEvent(new Event('templates:loaded'));
        showLoaderMessage('Starting services…');
        // Initialize Lucide icons
        lucide.createIcons();

        // Wait for AuthManager to be initialized and auth to be ready
        showLoaderMessage('Waiting for authentication…');
        await new Promise(resolve => {
            const checkAuth = () => {
                if (window.authManager && window.authManager.authInitialized) {
                    resolve();
                } else {
                    setTimeout(checkAuth, 50);
                }
            };
            checkAuth();
        });

        // Initialize basic managers
        showLoaderMessage('Configuring workspace…');
        const tabManager = new TabManager();
        // Expose TabManager instance globally for cross-module navigation
        try { window.tabManager = tabManager; } catch (_) {}
        const userSettingsManager = new UserSettingsManager();

        // Initialize main scraper instance
        showLoaderMessage('Bootstrapping modules…');
        const scraper = FrontendScraper.getInstance();
        // Expose key managers globally for modules expecting globals (e.g., HistoryManager)
        try {
            if (scraper && scraper.modalManager) {
                window.modalManager = scraper.modalManager;
            }
            if (scraper && scraper.uiManager) {
                window.uiManager = scraper.uiManager;
            }
        } catch (_) {}

        // Initialize session manager
        const sessionManager = new SessionManager();

        // Initialize UI handlers
        scraper.init();

        // Restore from session if available
        await scraper.restoreFromSession();

        // Update copyright text
        scraper.updateCopyrightText();

        // Initialize history and saved posts managers only if user is authenticated
        let historyManager = null;

        console.log('Checking authentication status...');
        console.log('authManager exists:', !!window.authManager);
        console.log('isAuthenticated:', window.authManager ? window.authManager.isAuthenticated() : 'N/A');

        if (window.authManager && window.authManager.isAuthenticated()) {
            console.log('User is authenticated, initializing history manager');

            // Check if HistoryManager instance already exists (from HTML script tag)
            if (window.HistoryManager && window.HistoryManager.instance) {
                console.log('Using existing HistoryManager instance');
                historyManager = window.HistoryManager.instance;
            } else {
                console.log('Creating new HistoryManager instance');
                historyManager = new HistoryManager();
                // Store reference for future use
                if (window.HistoryManager) {
                    window.HistoryManager.instance = historyManager;
                }
            }

            // Render history (only if not already loading)
            if (historyManager && !historyManager.isLoading) {
                historyManager.renderHistory();
            }
            // Enable History tab for authenticated users
            if (tabManager && typeof tabManager.setTabEnabled === 'function') {
                tabManager.setTabEnabled('history', true);
            }
        } else {
            console.log('User not authenticated, skipping history and saved posts initialization');
            // Disable History tab for unauthenticated users
            if (tabManager && typeof tabManager.setTabEnabled === 'function') {
                tabManager.setTabEnabled('history', false);
            }
        }

        // Add global debugging functions
        window.debugScraper = () => scraper;
        window.debugHistory = () => historyManager ? historyManager.debugHistory() : 'History manager not initialized (user not authenticated)';
        window.debugSession = () => sessionManager;
        window.debugSettings = () => userSettingsManager;

        // Store manager references globally for potential later use
        window.historyManager = historyManager;
        window.userSettingsManager = userSettingsManager;

        console.log('🚀 Instagram Scraper initialized successfully');
        hideLoader();

    } catch (error) {
        showLoaderError('Error: Failed to initialize application. Please reload the page.');
        console.error('❌ Failed to initialize Instagram Scraper:', error);
    }
});