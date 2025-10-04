/**
 * TabManager - Manages tab navigation and content switching
 * Handles tab switching between Posts, History, Saved, Profiles, and Export
 */
class TabManager {
    static get LAST_ACTIVE_TAB_KEY() { return 'igapp:lastActiveTab'; }
    constructor() {
        console.log('TabManager constructor called');

        // Tab configuration
        this.tabs = [
            { id: 'posts', label: 'Posts', icon: 'image', content: 'postsContent' },
            { id: 'history', label: 'History', icon: 'clock', content: 'historyContent' },
            { id: 'profiles', label: 'Profiles', icon: 'user', content: 'profilesContent' },
            { id: 'export', label: 'Export', icon: 'download', content: 'exportContent' }
        ];

        this.activeTab = 'posts';

        // DOM elements
        this.tabsContainer = null;
        this.tabButtons = new Map();
        this.tabContents = new Map();

        this.initializeElements();
        this.setupEventListeners();
        console.log('TabManager initialized successfully');
    }

    /**
     * Initialize DOM elements
     */
    initializeElements() {
        this.tabsContainer = document.querySelector('[data-component-name="TabsContainer"]');

        if (!this.tabsContainer) {
            console.warn('TabManager: Tabs container not found');
            return;
        }

        // Find tab buttons and content areas
        this.tabs.forEach(tab => {
            const button = document.getElementById(`${tab.id}Tab`);
            const content = document.getElementById(tab.content);

            if (button) {
                this.tabButtons.set(tab.id, button);
            }

            if (content) {
                this.tabContents.set(tab.id, content);
            }
        });

        // Active pill for visual indicator
        this.activePill = document.getElementById('tabsActivePill');

        // Determine initial active tab: URL/hash > saved > default
        try {
            let initialTabId = null;
            const hash = (window.location && typeof window.location.hash === 'string') ? window.location.hash : '';
            if (hash) {
                if (hash.startsWith('#tab=')) {
                    initialTabId = hash.slice(5);
                } else if (hash.startsWith('#')) {
                    initialTabId = hash.slice(1);
                }
            }

            if (!initialTabId) {
                const saved = localStorage.getItem(TabManager.LAST_ACTIVE_TAB_KEY);
                if (saved) initialTabId = saved;
            }

            if (initialTabId && this.tabs.some(t => t.id === initialTabId)) {
                this.activeTab = initialTabId;
            }
        } catch (_) {}

        // Set initial active tab and position pill
        this.setActiveTab(this.activeTab);
        this.updateActivePill();
    }

    /**
     * Setup event listeners for tab buttons
     */
    setupEventListeners() {
        this.tabButtons.forEach((button, tabId) => {
            button.addEventListener('click', () => {
                this.setActiveTab(tabId);
            });
        });
    }

    /**
     * Set active tab and update UI
     */
    setActiveTab(tabId) {
        if (!this.tabs.find(tab => tab.id === tabId)) {
            console.warn(`TabManager: Invalid tab ID: ${tabId}`);
            return;
        }

        const previousTab = this.activeTab;
        this.activeTab = tabId;

        // Update tab buttons
        this.tabButtons.forEach((button, id) => {
            if (id === tabId) {
                button.classList.add('bg-neutral-800', 'text-white');
                button.classList.remove('text-neutral-400', 'hover:text-neutral-300');
            } else {
                button.classList.remove('bg-neutral-800', 'text-white');
                button.classList.add('text-neutral-400', 'hover:text-neutral-300');
            }
        });

        // Update tab content visibility
        this.tabContents.forEach((content, id) => {
            if (id === tabId) {
                content.classList.remove('hidden');
                content.classList.add('tab-content');
            } else {
                content.classList.add('hidden');
                content.classList.remove('tab-content');
            }
        });

        // Trigger tab change events
        this.onTabChange(tabId, previousTab);

        console.log(`TabManager: Switched to ${tabId} tab`);

        // Update active pill position
        this.updateActivePill();

        // Persist last active tab (best effort)
        try {
            localStorage.setItem(TabManager.LAST_ACTIVE_TAB_KEY, tabId);
        } catch (_) {}
    }

    updateActivePill() {
        if (!this.activePill) return;
        const order = ['posts', 'history'];
        const idx = Math.max(0, order.indexOf(this.activeTab));
        const container = document.getElementById('tabsBar');
        if (!container) return;
        const buttons = order.map(id => this.tabButtons.get(id)).filter(Boolean);
        if (buttons.length === 0) return;
        const refBtn = buttons[idx] || buttons[0];
        const rect = refBtn.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const left = rect.left - containerRect.left + 4; // padding compensation
        const width = rect.width - 8;
        this.activePill.style.transform = `translateX(${left}px)`;
        this.activePill.style.width = `${width}px`;
    }

    /**
     * Handle tab change events
     */
    onTabChange(newTab, previousTab) {
        // Emit custom event
        const event = new CustomEvent('tabChanged', {
            detail: { newTab, previousTab }
        });
        document.dispatchEvent(event);

        // Handle specific tab logic
        switch (newTab) {
            case 'history':
                this.loadHistoryTab();
                break;
            case 'profiles':
                this.loadProfilesTab();
                break;
            case 'export':
                this.loadExportTab();
                break;
            case 'posts':
                this.loadPostsTab();
                break;
        }
    }

    /**
     * Load history tab content
     */
    loadHistoryTab() {
        // Block history for unauthenticated users
        if (!(window.authManager && window.authManager.isAuthenticated && window.authManager.isAuthenticated())) {
            console.log('History tab is disabled for unauthenticated users');
            this.setActiveTab('posts');
            return;
        }

        // Lazy init HistoryManager if not present
        if (!window.historyManager) {
            try {
                // Use existing singleton instance if available
                if (window.HistoryManager && window.HistoryManager.instance) {
                    window.historyManager = window.HistoryManager.instance;
                    console.log('TabManager: Using existing HistoryManager singleton instance');
                } else {
                    window.historyManager = new HistoryManager();
                    console.log('TabManager: Created new HistoryManager instance');
                }
            } catch (e) {
                console.warn('Failed to initialize HistoryManager lazily:', e);
            }
        }

      }


    /**
     * Load profiles tab content
     */
    loadProfilesTab() {
        // Placeholder for profile functionality
        console.log('Loading profiles tab...');
    }

    /**
     * Load export tab content
     */
    loadExportTab() {
        // Placeholder for export functionality
        console.log('Loading export tab...');
    }

    /**
     * Load posts tab content
     */
    loadPostsTab() {
        // Posts tab is the default, no special loading needed
        console.log('Loading posts tab...');
    }

    /**
     * Get current active tab
     */
    getActiveTab() {
        return this.activeTab;
    }

    /**
     * Check if a tab is active
     */
    isTabActive(tabId) {
        return this.activeTab === tabId;
    }

    /**
     * Get tab configuration
     */
    getTabConfig(tabId) {
        return this.tabs.find(tab => tab.id === tabId);
    }

    /**
     * Get all available tabs
     */
    getAllTabs() {
        return [...this.tabs];
    }

    /**
     * Update tab badge/counter (for notifications, counts, etc.)
     */
    updateTabBadge(tabId, count) {
        const button = this.tabButtons.get(tabId);
        if (!button) return;

        // Remove existing badge
        const existingBadge = button.querySelector('.tab-badge');
        if (existingBadge) {
            existingBadge.remove();
        }

        // Add new badge if count > 0
        if (count > 0) {
            const badge = document.createElement('span');
            badge.className = 'tab-badge absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center';
            badge.textContent = count > 99 ? '99+' : count.toString();

            // Make button relative positioned for badge
            button.style.position = 'relative';
            button.appendChild(badge);
        }
    }

    /**
     * Enable/disable a tab
     */
    setTabEnabled(tabId, enabled) {
        const button = this.tabButtons.get(tabId);
        if (!button) return;

        if (enabled) {
            button.disabled = false;
            button.classList.remove('opacity-50', 'cursor-not-allowed');
            button.classList.add('cursor-pointer');
        } else {
            button.disabled = true;
            button.classList.add('opacity-50', 'cursor-not-allowed');
            button.classList.remove('cursor-pointer');

            // Switch to posts tab if disabled tab is currently active
            if (this.activeTab === tabId) {
                this.setActiveTab('posts');
            }
        }
    }

    /**
     * Show/hide a tab completely
     */
    setTabVisible(tabId, visible) {
        const button = this.tabButtons.get(tabId);
        if (!button) return;

        if (visible) {
            button.style.display = '';
        } else {
            button.style.display = 'none';

            // Switch to posts tab if hidden tab is currently active
            if (this.activeTab === tabId) {
                this.setActiveTab('posts');
            }
        }
    }
}

// Export to global scope
window.TabManager = TabManager;