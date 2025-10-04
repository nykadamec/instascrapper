/**
 * UserSettingsManager - Manages user settings and preferences
 * Handles settings modal, user preferences, and configuration
 */
class UserSettingsManager {
    constructor() {
        console.log('UserSettingsManager constructor called');

        // State management
        this.settings = {
            theme: 'dark',
            autoDownload: false,
            imageQuality: 'high',
            showNotifications: true,
            saveHistory: true,
            fastMode: false,
            useCustomApifyToken: false,
            apifyToken: ''
        };

        this.apiEndpoint = '/api/user';
        this.cacheTimestamp = null;
        this.cacheExpiry = 10 * 60 * 1000; // 10 minutes

        // DOM elements
        this.settingsModal = null;
        this.settingsForm = null;

        const waitForTemplates = () => {
            this.initializeElements();
            this.loadSettings();
            console.log('UserSettingsManager initialized successfully');
        };

        if (window.templatesReady) {
            waitForTemplates();
        } else if (window.templatesReadyPromise instanceof Promise) {
            window.templatesReadyPromise.then(() => waitForTemplates());
        } else if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => waitForTemplates());
        } else {
            waitForTemplates();
        }
    }

    /**
     * Initialize DOM elements
     */
    initializeElements() {
        // Používá se šablona user-settings-modal.html načtená v app.js
        this.settingsModal = document.getElementById('userSettingsModal') || document.getElementById('settingsModal');
        this.settingsForm = document.getElementById('userSettingsForm') || document.getElementById('settingsForm');

        if (this.settingsForm) {
            this.setupFormEventListeners();
        }
    }


    /**
     * Setup form event listeners
     */
    setupFormEventListeners() {
        const closeBtn = document.getElementById('closeUserSettingsModal') || document.getElementById('closeSettingsModal');
        const resetBtn = document.getElementById('resetUserSettings') || document.getElementById('resetSettingsBtn');
        const form = this.settingsForm;

        if (closeBtn) {
            closeBtn.addEventListener('click', () => this.closeModal());
        }

        if (resetBtn) {
            resetBtn.addEventListener('click', () => this.resetToDefaults());
        }

        if (form) {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                this.saveSettings();
            });
        }

        // Close modal when clicking outside
        if (this.settingsModal) {
            this.settingsModal.addEventListener('click', (e) => {
                if (e.target === this.settingsModal) {
                    this.closeModal();
                }
            });
        }

        // Optional starší tab logika (bezpečně ignorovat pokud v šabloně není)
        const tabGeneral = document.getElementById('settingsTabGeneral');
        const tabAccount = document.getElementById('settingsTabAccount');
        const tabApi = document.getElementById('settingsTabApi');
        const tabDev = document.getElementById('settingsTabDev');
        if (tabGeneral) tabGeneral.addEventListener('click', (e) => {
            e.preventDefault();
            this.switchTab('general');
        });
        if (tabAccount) tabAccount.addEventListener('click', (e) => {
            e.preventDefault();
            this.switchTab('account');
        });
        if (tabApi) tabApi.addEventListener('click', (e) => {
            e.preventDefault();
            this.switchTab('api');
        });
        if (tabDev) tabDev.addEventListener('click', (e) => {
            e.preventDefault();
            this.switchTab('dev');
        });

        // Live update value štítků u sliderů (pokud existují v šabloně)
        const maxHistory = document.getElementById('maxHistoryItems');
        const maxHistoryVal = document.getElementById('maxHistoryItemsValue');
        if (maxHistory && maxHistoryVal) {
            const update = () => { maxHistoryVal.textContent = String(maxHistory.value); };
            maxHistory.addEventListener('input', update);
            update();
        }
        const maxSaved = document.getElementById('maxSavedItems');
        const maxSavedVal = document.getElementById('maxSavedItemsValue');
        if (maxSaved && maxSavedVal) {
            const update = () => { maxSavedVal.textContent = String(maxSaved.value); };
            maxSaved.addEventListener('input', update);
            update();
        }

        // Account actions
        const emailSave = document.getElementById('settingsEmailSave');
        const passwordSave = document.getElementById('settingsPasswordSave');
        const deleteBtn = document.getElementById('settingsDeleteAccount');
        const apiSave = document.getElementById('settingsApiSave');
        const resetCacheBtn = document.getElementById('resetCacheBtn');
        const refreshCacheStatusBtn = document.getElementById('refreshCacheStatusBtn');

        emailSave?.addEventListener('click', (e) => {
            e.preventDefault();
            this.handleEmailSave();
        });
        passwordSave?.addEventListener('click', (e) => {
            e.preventDefault();
            this.handlePasswordSave();
        });
        deleteBtn?.addEventListener('click', (e) => {
            e.preventDefault();
            this.handleAccountDelete();
        });
        apiSave?.addEventListener('click', (e) => {
            e.preventDefault();
            this.handleApiSave();
        });
        resetCacheBtn?.addEventListener('click', (e) => {
            e.preventDefault();
            this.handleCacheReset();
        });
        refreshCacheStatusBtn?.addEventListener('click', (e) => {
            e.preventDefault();
            this.refreshCacheStatus();
        });
    }

    /**
     * Open settings modal
     */
    openModal() {
        const performOpen = () => {
            this.settingsModal = document.getElementById('userSettingsModal') || document.getElementById('settingsModal');
            if (!this.settingsForm) {
                this.settingsForm = document.getElementById('userSettingsForm') || document.getElementById('settingsForm');
                if (this.settingsForm) this.setupFormEventListeners();
            }
            if (this.settingsModal) {
                this.populateForm();
                // Apply i18n translations to the modal
                if (window.i18n && window.i18n.applyTranslations) {
                    window.i18n.applyTranslations(this.settingsModal);
                }
                this.settingsModal.classList.remove('hidden');
                document.body.style.overflow = 'hidden';
                document.body.style.position = 'fixed';
                document.body.style.width = '100%';
                document.documentElement.style.overflow = 'hidden'; // Také zakázat scrolling na html elementu
                this.switchTab('general');
                if (window.lucide) { try { lucide.createIcons(); } catch (_) {} }
            }
        };

        if (window.templatesReady) {
            performOpen();
        } else if (window.templatesReadyPromise instanceof Promise) {
            window.templatesReadyPromise.then(() => performOpen());
        } else {
            performOpen();
        }
    }

    switchTab(tab) {
        // Bezpečné přepínání pro starší layout s taby; pro novou šablonu bez tabs se pouze tiše ukončí
        const generalForm = document.querySelector('[data-settings-section="general"]');
        const accountSection = document.getElementById('settingsAccountSection');
        const apiSection = document.getElementById('settingsApiSection');
        const tabGeneral = document.getElementById('settingsTabGeneral');
        const tabAccount = document.getElementById('settingsTabAccount');
        const tabApi = document.getElementById('settingsTabApi');
        const tabDev = document.getElementById('settingsTabDev');
        const devSection = document.getElementById('settingsDevSection');

        if (!generalForm || !tabGeneral || !tabAccount) return;
        if (tab === 'general') {
            generalForm.classList.remove('hidden');
            accountSection.classList.add('hidden');
            apiSection?.classList.add('hidden');
            devSection?.classList.add('hidden');
            tabGeneral.classList.add('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
            tabAccount.classList.remove('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
            tabApi?.classList.remove('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
            tabDev?.classList.remove('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
            tabAccount.classList.add('text-neutral-500', 'dark:text-neutral-300');
            tabApi?.classList.add('text-neutral-500', 'dark:text-neutral-300');
            tabDev?.classList.add('text-neutral-500', 'dark:text-neutral-300');
        } else {
            generalForm.classList.add('hidden');
            if (tab === 'account') {
                accountSection.classList.remove('hidden');
                apiSection?.classList.add('hidden');
                devSection?.classList.add('hidden');
                tabAccount.classList.add('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
                tabApi?.classList.remove('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
                tabDev?.classList.remove('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
            } else if (tab === 'api') {
                accountSection.classList.add('hidden');
                apiSection?.classList.remove('hidden');
                devSection?.classList.add('hidden');
                tabApi?.classList.add('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
                tabAccount.classList.remove('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
                tabDev?.classList.remove('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
            } else if (tab === 'dev') {
                accountSection.classList.add('hidden');
                apiSection?.classList.add('hidden');
                devSection?.classList.remove('hidden');
                tabDev?.classList.add('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
                tabAccount.classList.remove('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
                tabApi?.classList.remove('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
                // Refresh cache status when opening dev tab
                setTimeout(() => this.refreshCacheStatus(), 100);
            }
            tabGeneral.classList.remove('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
            tabGeneral.classList.add('text-neutral-500', 'dark:text-neutral-300');
        }
    }

    async handleApiSave() {
        try {
            const toggle = document.getElementById('useCustomApifyToken');
            const input = document.getElementById('apifyTokenInput');
            const useCustom = !!(toggle?.checked);
            const token = (input?.value || '').trim();
            if (useCustom && token.length < 10) {
                this.showToast(window.t ? t('settingsMessages.enterApifyToken') : 'Enter a valid Apify token', 'error');
                return;
            }
            this.settings.useCustomApifyToken = useCustom;
            this.settings.apifyToken = useCustom ? token : '';
            await this.saveSettings();
        } catch (e) {
            this.showToast(window.t ? t('settingsMessages.apiSaveFailed') : 'Saving API settings failed', 'error');
        }
    }

    async handleEmailSave() {
        try {
            const emailInput = document.getElementById('settingsEmail');
            const email = emailInput?.value?.trim();
            if (!email) {
                this.showToast(window.t ? t('settingsMessages.enterEmail') : 'Enter email', 'error');
                return;
            }
            await this.updateProfile({ email });
            this.showToast(window.t ? t('settingsMessages.emailUpdated') : 'Email has been updated', 'success');
        } catch (error) {
            this.showToast(window.t ? t('settingsMessages.emailUpdateFailed') : 'Email update failed', 'error');
        }
    }

    async handlePasswordSave() {
        try {
            const currentPassword = document.getElementById('settingsCurrentPassword')?.value || '';
            const newPassword = document.getElementById('settingsNewPassword')?.value || '';
            const confirmPassword = document.getElementById('settingsConfirmPassword')?.value || '';
            if (!currentPassword || !newPassword) {
                this.showToast(window.t ? t('settingsMessages.passwordFieldsRequired') : 'Fill all fields to change password', 'error');
                return;
            }
            if (newPassword !== confirmPassword) {
                this.showToast(window.t ? t('settingsMessages.passwordMismatch') : 'New password and confirmation do not match', 'error');
                return;
            }
            await this.updateProfile({ currentPassword, newPassword });
            this.showToast(window.t ? t('settingsMessages.passwordChanged') : 'Password changed', 'success');
            document.getElementById('settingsCurrentPassword').value = '';
            document.getElementById('settingsNewPassword').value = '';
            document.getElementById('settingsConfirmPassword').value = '';
        } catch (error) {
            this.showToast(window.t ? t('settingsMessages.passwordChangeFailed') : 'Password change failed', 'error');
        }
    }

    async handleAccountDelete() {
        try {
            const password = document.getElementById('settingsDeletePassword')?.value || '';
            if (!password) {
                this.showToast(window.t ? t('settingsMessages.enterPasswordToDelete') : 'Enter password to delete account', 'error');
                return;
            }
            if (!confirm(window.t ? t('settingsMessages.confirmDelete') : 'Are you sure you want to delete your account? This action cannot be undone.')) return;

            const authHeaders = window.authManager?.getAuthHeaders() || {};
            const resp = await fetch('/api/auth/profile', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json', ...authHeaders },
                body: JSON.stringify({ password })
            });
            if (!resp.ok) throw new Error('Delete failed');
            this.showToast(window.t ? t('settingsMessages.accountDeleted') : 'Account was deleted', 'success');
            this.closeModal();
            if (window.authManager && typeof window.authManager.logout === 'function') {
                window.authManager.logout();
            }
        } catch (error) {
            this.showToast(window.t ? t('settingsMessages.accountDeleteFailed') : 'Account deletion failed', 'error');
        }
    }

    async updateProfile(payload) {
        const authHeaders = window.authManager?.getAuthHeaders() || {};
        const resp = await fetch('/api/auth/profile', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', ...authHeaders },
            body: JSON.stringify(payload)
        });
        if (!resp.ok) {
            const txt = await resp.text().catch(() => '');
            throw new Error(`HTTP ${resp.status} ${txt}`);
        }
        return resp.json();
    }

    /**
     * Close settings modal
     */
    closeModal() {
        if (this.settingsModal) {
            this.settingsModal.classList.add('hidden');
            document.body.style.overflow = '';
            document.body.style.position = '';
            document.body.style.width = '';
            document.documentElement.style.overflow = ''; // Také povolit scrolling na html elementu
        }
    }

    /**
     * Populate form with current settings
     */
    populateForm() {
        // Nová šablona
        const themeRadios = document.querySelectorAll('input[name="theme"]');
        themeRadios.forEach(r => { if (r.value === (this.settings.theme || 'dark')) r.checked = true; });
        const languageSelect = document.getElementById('language');
        const notificationsCheck = document.getElementById('notifications') || document.getElementById('showNotificationsSetting');
        const autoSaveCheck = document.getElementById('autoSave') || document.getElementById('autoDownloadSetting');
        const fastModeCheck = document.getElementById('fastModeSetting');
        const maxHistory = document.getElementById('maxHistoryItems');
        const maxSaved = document.getElementById('maxSavedItems');

        if (languageSelect && this.settings.language) languageSelect.value = this.settings.language;
        if (notificationsCheck) notificationsCheck.checked = this.settings.showNotifications !== false;
        if (autoSaveCheck) autoSaveCheck.checked = this.settings.autoDownload || this.settings.autoSave || false;
        if (fastModeCheck) fastModeCheck.checked = !!this.settings.fastMode;
        if (maxHistory && typeof this.settings.maxHistoryItems === 'number') maxHistory.value = this.settings.maxHistoryItems;
        if (maxSaved && typeof this.settings.maxSavedItems === 'number') maxSaved.value = this.settings.maxSavedItems;

        // Starší pole (ponecháno pro kompatibilitu, pokud by byla jiná šablona)
        const imageQualitySelect = document.getElementById('imageQualitySetting');
        if (imageQualitySelect && this.settings.imageQuality) imageQualitySelect.value = this.settings.imageQuality;
        const useCustomApify = document.getElementById('useCustomApifyToken');
        const apifyTokenInput = document.getElementById('apifyTokenInput');
        if (useCustomApify) useCustomApify.checked = !!this.settings.useCustomApifyToken;
        if (apifyTokenInput) apifyTokenInput.value = this.settings.apifyToken || '';
    }

    /**
     * Save settings from form
     */
    async saveSettings() {
        // Nová šablona
        const themeSelected = (document.querySelector('input[name="theme"]:checked')?.value) || this.settings.theme || 'dark';
        const language = document.getElementById('language')?.value || this.settings.language || 'cs';
        const notifications = !!(document.getElementById('notifications')?.checked ?? this.settings.showNotifications ?? true);
        const autoSave = !!(document.getElementById('autoSave')?.checked ?? this.settings.autoDownload ?? false);
        const fastMode = !!(document.getElementById('fastModeSetting')?.checked ?? this.settings.fastMode ?? false);
        const maxHistory = parseInt(document.getElementById('maxHistoryItems')?.value || this.settings.maxHistoryItems || 50, 10);
        const maxSaved = parseInt(document.getElementById('maxSavedItems')?.value || this.settings.maxSavedItems || 100, 10);

        // Starší pole (fallback)
        const imageQuality = document.getElementById('imageQualitySetting')?.value || this.settings.imageQuality || 'high';
        const useCustomApifyToken = !!(document.getElementById('useCustomApifyToken')?.checked);
        const apifyToken = document.getElementById('apifyTokenInput')?.value || this.settings.apifyToken || '';

        // Update local settings (zachováme existující klíče kvůli kompatibilitě)
        this.settings = {
            ...this.settings,
            theme: themeSelected,
            language,
            showNotifications: notifications,
            autoDownload: autoSave,
            fastMode,
            imageQuality,
            maxHistoryItems: maxHistory,
            maxSavedItems: maxSaved,
            useCustomApifyToken,
            apifyToken
        };

        try {
            // Save to server
            await this.saveSettingsToServer();

            // Apply settings immediately
            this.applySettings();

            // Update cache
            this.updateCache();

            // Show success message
            this.showToast(window.t ? t('settingsMessages.saveSuccess') : 'Settings saved successfully!', 'success');

            // Close modal
            this.closeModal();

        } catch (error) {
            console.error('Error saving settings:', error);
            this.showToast(window.t ? t('settingsMessages.saveFailed') : 'Failed to save settings', 'error');
        }
    }

    /**
     * Save settings to server
     */
    async saveSettingsToServer() {
        // Get auth headers from AuthManager
        const authHeaders = window.authManager?.getAuthHeaders() || {};
        const userId = this.getUserId();

        // Prefer user-scoped endpoint with PUT
        let response = await fetch(`/api/user/${userId}/preferences`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                ...authHeaders
            },
            body: JSON.stringify(this.settings)
        }).catch(() => null);

        // Fallback to global preferences (no-auth temp) with PUT
        if (!response || !response.ok) {
            response = await fetch(`${this.apiEndpoint}/preferences`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    ...authHeaders
                },
                body: JSON.stringify(this.settings)
            });
        }

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const data = await response.json();
        if (data && data.success === false) {
            throw new Error(data.error || 'Failed to save settings');
        }
    }

    /**
     * Load settings from server (D1 database)
     */
    async loadSettings() {
        console.log('Loading user settings from D1 database...');

        try {
            // Get userId from session or use default
            const userId = this.getUserId();

            // Load from file system via API
            const response = await fetch(`/api/user/${userId}/preferences`);

            if (response.ok) {
                const data = await response.json();
                const prefs = (data && typeof data === 'object' && 'preferences' in data) ? data.preferences : data;

                if (prefs && typeof prefs === 'object') {
                    // Merge with default settings, preserve falsey values with nullish coalescing
                    this.settings = {
                        ...this.settings,
                        theme: prefs.theme ?? this.settings.theme,
                        autoDownload: prefs.autoSave ?? this.settings.autoDownload,
                        imageQuality: prefs.imageQuality ?? this.settings.imageQuality,
                        showNotifications: prefs.notifications ?? this.settings.showNotifications,
                        saveHistory: prefs.saveHistory ?? this.settings.saveHistory,
                        fastMode: prefs.fastMode ?? this.settings.fastMode,
                        maxHistoryItems: prefs.maxHistoryItems ?? this.settings.maxHistoryItems,
                        maxSavedItems: prefs.maxSavedItems ?? this.settings.maxSavedItems,
                        language: prefs.language ?? this.settings.language
                    };

                    console.log('User preferences loaded from D1 database:', this.settings);

                    // Apply theme immediately
                    this.applyTheme(this.settings.theme);

                    // Update localStorage cache
                    this.saveSettingsToLocalStorage();

                    return this.settings;
                } else {
                    console.warn('Invalid user preferences format from server');
                    // Fallback to localStorage
                    return this.loadSettingsFromLocalStorage();
                }
            } else {
                console.warn('Failed to load user preferences from server, using localStorage fallback');
                // Fallback to localStorage
                return this.loadSettingsFromLocalStorage();
            }
        } catch (error) {
            console.error('Error loading user preferences from server:', error);
            // Fallback to localStorage
            return this.loadSettingsFromLocalStorage();
        }
    }

    /**
     * Load settings from localStorage as fallback
     */
    loadSettingsFromLocalStorage() {
        try {
            const stored = localStorage.getItem('userSettings');
            if (stored) {
                const parsedSettings = JSON.parse(stored);
                this.settings = {...this.settings, ...parsedSettings };
                console.log('Settings loaded from localStorage:', this.settings);
                this.applyTheme(this.settings.theme);
            }
            return this.settings;
        } catch (error) {
            console.error('Error loading settings from localStorage:', error);
            return this.settings;
        }
    }

    /**
     * Save settings to localStorage cache
     */
    saveSettingsToLocalStorage() {
        try {
            localStorage.setItem('userSettings', JSON.stringify(this.settings));
        } catch (error) {
            console.error('Error saving settings to localStorage:', error);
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
            userId = '36fd8f15-a230-4a2f-a680-60fdb3e7d3b8'; // Use existing folder for now
            localStorage.setItem('userId', userId);
        }

        return userId;
    }

    /**
     * Apply theme to the document
     */
    applyTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        console.log(`Theme applied: ${theme}`);
    }

    /**
     * Apply settings to the application
     */
    applySettings() {
        // Apply theme
        const html = document.documentElement;
        if (this.settings.theme === 'light') {
            html.classList.remove('dark');
        } else if (this.settings.theme === 'dark') {
            html.classList.add('dark');
        }
        // Auto theme would require system preference detection

        // Store theme in localStorage for persistence
        localStorage.setItem('theme', this.settings.theme);

        console.log('Settings applied:', this.settings);
    }

    /**
     * Reset settings to defaults
     */
    resetToDefaults() {
        this.settings = {
            theme: 'dark',
            autoDownload: false,
            imageQuality: 'high',
            showNotifications: true,
            saveHistory: true,
            fastMode: false
        };

        this.populateForm();
        this.applySettings();
    }

    /**
     * Update cache timestamp
     */
    updateCache() {
        this.cacheTimestamp = Date.now();
        try {
            localStorage.setItem('userSettingsCache', JSON.stringify({
                settings: this.settings,
                timestamp: this.cacheTimestamp
            }));
        } catch (error) {
            console.warn('Failed to cache user settings:', error);
        }
    }

    /**
     * Load settings from cache
     */
    loadFromCache() {
        try {
            const cached = localStorage.getItem('userSettingsCache');
            if (cached) {
                const data = JSON.parse(cached);
                const now = Date.now();

                if (data.timestamp && (now - data.timestamp) < this.cacheExpiry) {
                    this.settings = {...this.settings, ...data.settings };
                    this.cacheTimestamp = data.timestamp;
                    return true;
                }
            }
        } catch (error) {
            console.warn('Failed to load settings from cache:', error);
        }
        return false;
    }

    /**
     * Show toast notification
     */
    showToast(message, type = 'info') {
        if (!this.settings.showNotifications) return;

        // Use existing toast system if available
        if (window.frontendScraper && typeof window.frontendScraper.showToast === 'function') {
            window.frontendScraper.showToast(message, type);
        } else {
            console.log(`Toast: ${message} (${type})`);
        }
    }

    /**
     * Get setting value
     */
    getSetting(key) {
        return this.settings[key];
    }

    /**
     * Set setting value
     */
    setSetting(key, value) {
        this.settings[key] = value;
        this.updateCache();
    }

    /**
     * Handle cache reset
     */
    async handleCacheReset() {
        if (!confirm('Opravdu chcete resetovat veškerou cache? Tato akce je nevratná.')) {
            return;
        }

        try {
            // Clear localStorage
            const keysToKeep = ['userSettings', 'theme', 'userId']; // Keep essential settings
            const allKeys = Object.keys(localStorage);

            for (const key of allKeys) {
                if (!keysToKeep.includes(key)) {
                    localStorage.removeItem(key);
                }
            }

            // Clear sessionStorage
            sessionStorage.clear();

            // Reset history manager cache if available
            if (window.historyManager && typeof window.historyManager.clearCache === 'function') {
                window.historyManager.clearCache();
            }

            // Clear any caches from frontend scraper
            if (window.frontendScraper && typeof window.frontendScraper.clearCache === 'function') {
                window.frontendScraper.clearCache();
            }

            // Clear image caches
            if (window.caches) {
                const cacheNames = await caches.keys();
                await Promise.all(cacheNames.map(cacheName => caches.delete(cacheName)));
            }

            this.showToast('Cache byla úspěšně resetována', 'success');

            // Refresh cache status
            this.refreshCacheStatus();

            // Optionally reload the page to ensure clean state
            setTimeout(() => {
                if (confirm('Chcete znovu načíst stránku pro zajištění čistého stavu?')) {
                    window.location.reload();
                }
            }, 1000);

        } catch (error) {
            console.error('Error resetting cache:', error);
            this.showToast('Chyba při resetování cache', 'error');
        }
    }

    /**
     * Refresh cache status display
     */
    refreshCacheStatus() {
        try {
            // Count localStorage items
            const localStorageItems = Object.keys(localStorage).length;
            const localStorageSize = this.getLocalStorageSize();

            // Count history items if history manager is available
            let historyCount = 0;
            if (window.historyManager && window.historyManager.historyCache && window.historyManager.historyCache.cache) {
                historyCount = window.historyManager.historyCache.cache.size;
            } else {
                // Try to get from localStorage directly
                const historyCache = localStorage.getItem('igdown_history');
                if (historyCache) {
                    historyCount = JSON.parse(historyCache).length;
                }
            }

            // Get last cache update time
            let lastUpdate = '-';
            const cacheTimestamp = localStorage.getItem('igdown_history_timestamp');
            if (cacheTimestamp) {
                lastUpdate = new Date(parseInt(cacheTimestamp)).toLocaleString('cs-CZ');
            }

            // Update DOM elements
            const historyCountEl = document.getElementById('historyCacheCount');
            const localStorageSizeEl = document.getElementById('localStorageSize');
            const lastUpdateEl = document.getElementById('lastCacheUpdate');

            if (historyCountEl) historyCountEl.textContent = historyCount.toString();
            if (localStorageSizeEl) localStorageSizeEl.textContent = localStorageSize;
            if (lastUpdateEl) lastUpdateEl.textContent = lastUpdate;

        } catch (error) {
            console.error('Error refreshing cache status:', error);
        }
    }

    /**
     * Get localStorage size in human readable format
     */
    getLocalStorageSize() {
        try {
            let total = 0;
            for (let key in localStorage) {
                if (localStorage.hasOwnProperty(key)) {
                    total += localStorage[key].length + key.length;
                }
            }

            if (total < 1024) return total + ' B';
            if (total < 1024 * 1024) return (total / 1024).toFixed(2) + ' KB';
            return (total / (1024 * 1024)).toFixed(2) + ' MB';
        } catch (error) {
            return 'Error';
        }
    }
}

// Export to global scope
window.UserSettingsManager = UserSettingsManager;
