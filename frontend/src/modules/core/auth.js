class AuthManager {
    constructor() {
        console.log('AuthManager constructor called');
        this.apiEndpoint = '/api/auth';
        this.currentUser = null;
        this.token = null;
        this.isAuthModalOpen = false;
        this.isLoginMode = true;
        this.authInitialized = false;

        console.log('Initializing elements...');
        if (!this.initializeElements()) {
            console.error('AuthManager: Failed to initialize elements');
            return;
        }

        console.log('Attaching event listeners...');
        this.attachEventListeners();
    }

    // Initialize authentication (load stored auth and verify token)
    async initializeAuth() {
        if (this.authInitialized) {
            console.log('Auth already initialized');
            return;
        }

        console.log('Loading stored auth...');
        await this.loadStoredAuthAsync();
        this.authInitialized = true;
        console.log('AuthManager fully initialized, current user:', this.currentUser?.username || 'none');
    }

    initializeElements() {
        console.log('Looking for DOM elements...');
        // Auth button and modal elements
        this.authBtn = document.getElementById('authBtn');
        this.authBtnText = document.getElementById('authBtnText');
        this.authModal = document.getElementById('authModal');
        this.authModalTitle = document.getElementById('authModalTitle');
        this.closeAuthModalBtn = document.getElementById('closeAuthModal');

        console.log('Found elements:', {
            authBtn: !!this.authBtn,
            authModal: !!this.authModal,
            closeAuthModalBtn: !!this.closeAuthModalBtn
        });

        // Forms
        this.loginForm = document.getElementById('loginForm');
        this.registerForm = document.getElementById('registerForm');

        // Form switch buttons
        this.switchToRegister = document.getElementById('switchToRegister');
        this.switchToLogin = document.getElementById('switchToLogin');

        // User menu
        this.userMenu = document.getElementById('userMenu');
        this.userMenuName = document.getElementById('userMenuName');
        this.userMenuEmail = document.getElementById('userMenuEmail');
        this.userMenuSessions = document.getElementById('userMenuSessions');
        this.userMenuConsole = document.getElementById('userMenuConsole');
        this.userMenuProfile = document.getElementById('userMenuProfile');
        this.userMenuLogout = document.getElementById('userMenuLogout');
        this.userMenuSessions = document.getElementById('userMenuSessions');

        // Messages
        this.authMessage = document.getElementById('authMessage');
        this.authMessageText = document.getElementById('authMessageText');

        // Check if required elements exist - if not found, retry with delay
        if (!this.authBtn || !this.authModal) {
            console.warn('AuthManager: Required auth elements not found, retrying in 500ms...');
            setTimeout(() => {
                this.initializeElements();
            }, 500);
            return false;
        }
        if (!this.userMenu) {
            console.error('AuthManager: userMenu element not found');
            return false;
        }

        console.log('All required elements found successfully', {
            userMenu: !!this.userMenu,
            userMenuName: !!this.userMenuName,
            userMenuEmail: !!this.userMenuEmail
        });
        return true;
    }

    attachEventListeners() {
        console.log('Attaching event listeners...');
        // Auth button click
        if (this.authBtn) {
            console.log('Adding click listener to auth button');
            this.authBtn.addEventListener('click', (e) => {
                console.log('Auth button clicked!');
                e.stopPropagation();
                if (this.currentUser) {
                    console.log('User is logged in, showing user menu');
                    this.toggleUserMenu();
                } else {
                    console.log('User not logged in, opening auth modal');
                    this.openAuthModal();
                }
            });
        } else {
            console.error('authBtn not found, cannot attach click listener');
        }

        // Modal close
        if (this.closeAuthModalBtn) {
            console.log('Adding click listener to close modal button');
            this.closeAuthModalBtn.addEventListener('click', () => {
                console.log('Close modal button clicked!');
                this.closeAuthModal();
            });
        } else {
            console.error('closeAuthModalBtn not found, cannot attach click listener');
        }
        if (this.authModal) {
            this.authModal.addEventListener('click', (e) => {
                if (e.target === this.authModal) {
                    console.log('Clicked outside modal content, closing modal');
                    this.closeAuthModal();
                }
            });
        }

        // Form submissions
        if (this.loginForm) {
            this.loginForm.addEventListener('submit', (e) => this.handleLogin(e));
        }
        if (this.registerForm) {
            this.registerForm.addEventListener('submit', (e) => this.handleRegister(e));
        }

        // Form switches
        if (this.switchToRegister) {
            this.switchToRegister.addEventListener('click', () => this.switchToRegisterForm());
        }
        if (this.switchToLogin) {
            this.switchToLogin.addEventListener('click', () => this.switchToLoginForm());
        }

        // User menu actions with mobile touch support
        if (this.userMenuLogout) {
            this.addMobileTouchHandler(this.userMenuLogout, () => this.logout());
        }

        if (this.userMenuConsole) {
            this.addMobileTouchHandler(this.userMenuConsole, () => {
                console.log('Console toggle clicked from user menu');
                this.hideUserMenu();
                this.toggleConsole();
            });
        }

        if (this.userMenuProfile) {
            this.addMobileTouchHandler(this.userMenuProfile, () => {
                console.log('Profile settings clicked');
                this.hideUserMenu();
                if (window.userSettingsManager) {
                    window.userSettingsManager.openModal();
                }
            });
        }

        if (this.userMenuSessions) {
            this.addMobileTouchHandler(this.userMenuSessions, () => {
                console.log('Sessions clicked');
                this.hideUserMenu();
                // Add sessions functionality here
            });
        }

        // Close user menu when clicking outside
        document.addEventListener('click', (e) => {
            if (!this.userMenu.contains(e.target) && !this.authBtn.contains(e.target)) {
                this.hideUserMenu();
            }
        });

        // ESC key to close modals
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (this.isAuthModalOpen) {
                    console.log('ESC key pressed, closing auth modal');
                    this.closeAuthModal();
                } else {
                    console.log('ESC key pressed, hiding user menu');
                    this.hideUserMenu();
                }
            }
        });
    }

    // ============================================
    // UI Management
    // ============================================

    openAuthModal() {
        console.log('Opening auth modal...');
        this.isAuthModalOpen = true;
        if (this.authModal) {
            this.authModal.classList.remove('hidden');
            document.body.style.overflow = 'hidden'; // Zakázat scrolling těla dokumentu
            document.body.style.position = 'fixed';
            document.body.style.width = '100%';
            document.documentElement.style.overflow = 'hidden'; // Také zakázat scrolling na html elementu
            console.log('Auth modal opened successfully');
        } else {
            console.error('authModal element not found when trying to open');
        }
        this.clearAuthMessage();

        // Focus on first input
        setTimeout(() => {
            const firstInput = this.isLoginMode ?
                document.getElementById('loginUsername') :
                document.getElementById('registerUsername');
            firstInput?.focus();
        }, 100);
    }

    closeAuthModal() {
        console.log('Closing auth modal...');
        this.isAuthModalOpen = false;
        if (this.authModal) {
            this.authModal.classList.add('hidden');
            document.body.style.overflow = ''; // Povolit scrolling těla dokumentu
            document.body.style.position = '';
            document.body.style.width = '';
            document.documentElement.style.overflow = ''; // Také povolit scrolling na html elementu
            console.log('Auth modal closed successfully');
        } else {
            console.error('authModal element not found when trying to close');
        }
        this.clearAuthMessage();
        this.resetForms();
    }

    switchToRegisterForm() {
        this.isLoginMode = false;
        // NOTE: Localize title
        this.authModalTitle.textContent = (window.t ? t('auth.registerTitle') : 'Register');
        this.loginForm.classList.add('hidden');
        this.registerForm.classList.remove('hidden');
        this.switchToRegister.classList.add('hidden');
        this.switchToLogin.classList.remove('hidden');
        this.clearAuthMessage();
    }

    switchToLoginForm() {
        this.isLoginMode = true;
        // NOTE: Localize title
        this.authModalTitle.textContent = (window.t ? t('auth.loginTitle') : 'Login');
        this.registerForm.classList.add('hidden');
        this.loginForm.classList.remove('hidden');
        this.switchToLogin.classList.add('hidden');
        this.switchToRegister.classList.remove('hidden');
        this.clearAuthMessage();
    }

    toggleUserMenu() {
        if (!this.userMenu) {
            console.error('Cannot toggle user menu: userMenu element not found');
            return;
        }

        if (this.userMenu.classList.contains('hidden')) {
            this.showUserMenu();
        } else {
            this.hideUserMenu();
        }
    }

    showUserMenu() {
        if (!this.userMenu) {
            console.error('Cannot show user menu: userMenu element not found');
            return;
        }
        if (!this.authBtn) {
            console.error('Cannot show user menu: authBtn element not found');
            return;
        }

        if (this.userMenu && this.authBtn) {
            // Force highest z-index to ensure it's on top
            this.userMenu.style.zIndex = '99999';

            // Dynamically position the menu based on button position
            const buttonRect = this.authBtn.getBoundingClientRect();
            const menuHeight = 200; // Approximate menu height
            const viewportHeight = window.innerHeight;
            const viewportWidth = window.innerWidth;

            console.log('Button position:', buttonRect);
            console.log('Viewport height:', viewportHeight);

            // Mobile-specific positioning
            const isMobile = viewportWidth <= 768;

            if (isMobile) {
                // On mobile, position with more margin and ensure it's visible
                const menuWidth = 192; // min-w-48 = 192px

                // Check if menu would go off bottom of screen
                if (buttonRect.bottom + menuHeight > viewportHeight - 20) {
                    // Position above the button with margin
                    this.userMenu.style.top = `${Math.max(20, buttonRect.top - menuHeight - 8)}px`;
                    console.log('Mobile: Positioning menu above button');
                } else {
                    // Position below the button with margin
                    this.userMenu.style.top = `${buttonRect.bottom + 8}px`;
                    console.log('Mobile: Positioning menu below button');
                }

                // Position horizontally with margin from edge
                const rightPosition = Math.min(viewportWidth - buttonRect.right, viewportWidth - menuWidth - 16);
                this.userMenu.style.right = `${Math.max(16, rightPosition)}px`;

            } else {
                // Desktop positioning (existing logic)
                if (buttonRect.bottom + menuHeight > viewportHeight) {
                    this.userMenu.style.top = `${buttonRect.top - menuHeight - 8}px`;
                    console.log('Desktop: Positioning menu above button');
                } else {
                    this.userMenu.style.top = `${buttonRect.bottom + 8}px`;
                    console.log('Desktop: Positioning menu below button');
                }

                this.userMenu.style.right = `${viewportWidth - buttonRect.right}px`;
            }

            // Add mobile-specific class for better touch handling
            if (isMobile) {
                this.userMenu.classList.add('mobile-menu');
            } else {
                this.userMenu.classList.remove('mobile-menu');
            }

            this.userMenu.classList.remove('hidden');
            console.log('User menu positioned and shown with z-index:', this.userMenu.style.zIndex);
        }
    }

    hideUserMenu() {
        if (!this.userMenu) {
            console.error('Cannot hide user menu: userMenu element not found');
            return;
        }

        this.userMenu.classList.add('hidden');
        console.log('User menu hidden');
    }

    // Mobile-friendly touch handler
    addMobileTouchHandler(element, callback) {
        if (!element) return;

        let touchHandled = false;

        // Handle touch events for mobile
        element.addEventListener('touchstart', (e) => {
            touchHandled = true;
            e.preventDefault();
            e.stopPropagation();
        }, { passive: false });

        element.addEventListener('touchend', (e) => {
            if (touchHandled) {
                e.preventDefault();
                e.stopPropagation();
                callback();
                // Reset flag after a short delay to allow for click events on desktop
                setTimeout(() => { touchHandled = false; }, 100);
            }
        }, { passive: false });

        // Handle click events for desktop (only if touch wasn't handled)
        element.addEventListener('click', (e) => {
            if (!touchHandled) {
                e.preventDefault();
                e.stopPropagation();
                callback();
            }
        });
    }

    toggleConsole() {
        const console = document.getElementById('consoleSection');
        if (console) {
            console.classList.toggle('hidden');

            // Scroll to bottom when showing console
            if (!console.classList.contains('hidden')) {
                const consoleContent = document.getElementById('consoleContent');
                if (consoleContent) {
                    setTimeout(() => {
                        consoleContent.scrollTop = consoleContent.scrollHeight;
                    }, 100);
                }
            }
        }
    }

    updateAuthButton() {
        console.log('Updating auth button, currentUser:', this.currentUser);

        // Re-initialize elements if needed (in case templates were loaded after auth init)
        if (!this.authBtn) {
            console.log('Re-initializing elements for auth button update...');
            this.initializeElements();
        }

        if (this.currentUser) {
            console.log('User is logged in, updating button to show username');
            if (this.authBtnText) {
                // NOTE: Prevent i18n from overwriting username by removing data-i18n while logged in
                try { this.authBtnText.removeAttribute('data-i18n'); } catch (_) {}
                this.authBtnText.textContent = this.currentUser.username;
            }
            if (this.authBtn) {
                const icon = this.authBtn.querySelector('i');
                if (icon) {
                    icon.setAttribute('data-lucide', 'user-check');
                }
            }
            if (this.userMenuName) {
                this.userMenuName.textContent = this.currentUser.username;
            }
            if (this.userMenuEmail) {
                this.userMenuEmail.textContent = this.currentUser.email;
            }
        } else {
            console.log('User not logged in, showing default button');
            if (this.authBtnText) {
                // NOTE: Restore i18n for default login label when logged out
                try { this.authBtnText.setAttribute('data-i18n', 'auth.login'); } catch (_) {}
                this.authBtnText.textContent = (window.t ? t('auth.login') : 'Sign in');
            }
            if (this.authBtn) {
                const icon = this.authBtn.querySelector('i');
                if (icon) {
                    icon.setAttribute('data-lucide', 'user');
                }
            }
        }

        // Re-initialize Lucide icons
        console.log('Re-initializing Lucide icons...');
        if (typeof lucide !== 'undefined' && lucide.createIcons) {
            lucide.createIcons();
        }
    }

    showAuthMessage(message, type = 'error') {
        this.authMessage.classList.remove('hidden', 'bg-red-800', 'bg-green-800', 'text-red-200', 'text-green-200');

        if (type === 'success') {
            this.authMessage.classList.add('bg-green-800', 'text-green-200');
        } else {
            this.authMessage.classList.add('bg-red-800', 'text-red-200');
        }

        this.authMessageText.textContent = message;
    }

    clearAuthMessage() {
        this.authMessage.classList.add('hidden');
    }

    resetForms() {
        this.loginForm.reset();
        this.registerForm.reset();
    }

    // ============================================
    // Authentication API
    // ============================================

    async handleLogin(e) {
        e.preventDefault();

        const usernameOrEmail = document.getElementById('loginUsername').value.trim();
        const password = document.getElementById('loginPassword').value;

        if (!usernameOrEmail || !password) {
            this.showAuthMessage(window.t ? t('auth.errors.allFieldsRequired') : 'All fields are required');
            return;
        }

        // Network request and JSON parse errors should show a generic login error.
        let result;
        try {
            const response = await fetch(`${this.apiEndpoint}/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    usernameOrEmail,
                    password
                })
            });
            result = await response.json();
        } catch (error) {
            console.error('Login request failed:', error);
            this.showAuthMessage(window.t ? t('auth.errors.loginError') : 'Login error');
            return;
        }

        console.log('Login response:', result);

        if (result && result.success) {
            console.log('Login successful, setting user...');
            try {
                this.setUser(result.user, result.token);
            } catch (setupError) {
                console.warn('Post-login setup failed:', setupError);
            }
            this.showAuthMessage(window.t ? t('auth.loginSuccess') : 'Login successful!', 'success');

            setTimeout(() => {
                console.log('Closing modal after successful login...');
                this.closeAuthModal();
            }, 1000);
        } else {
            console.log('Login failed:', result?.message);
            this.showAuthMessage(result?.message || (window.t ? t('auth.errors.loginError') : 'Login error'));
        }
    }

    async handleRegister(e) {
        e.preventDefault();

        const username = document.getElementById('registerUsername').value.trim();
        const email = document.getElementById('registerEmail').value.trim();
        const password = document.getElementById('registerPassword').value;
        const confirmPassword = document.getElementById('registerConfirmPassword').value;

        if (!username || !email || !password || !confirmPassword) {
            this.showAuthMessage(window.t ? t('auth.errors.allFieldsRequired') : 'All fields are required');
            return;
        }

        if (password !== confirmPassword) {
            this.showAuthMessage(window.t ? t('auth.errors.passwordsMismatch') : 'Passwords do not match');
            return;
        }

        if (password.length < 6) {
            this.showAuthMessage(window.t ? t('auth.errors.passwordTooShort') : 'Password must be at least 6 characters');
            return;
        }

        try {
            const response = await fetch(`${this.apiEndpoint}/register`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    username,
                    email,
                    password,
                    confirmPassword
                })
            });

            const result = await response.json();

            if (result.success) {
                this.setUser(result.user, result.token);
                this.showAuthMessage(window.t ? t('auth.registerSuccess') : 'Registration successful!', 'success');

                setTimeout(() => {
                    this.closeAuthModal();
                }, 1000);
            } else {
                this.showAuthMessage(result.message);
            }

        } catch (error) {
            console.error('Register error:', error);
            this.showAuthMessage(window.t ? t('auth.errors.registerError') : 'Registration error');
        }
    }

    async logout() {
        try {
            await fetch(`${this.apiEndpoint}/logout`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.token}`,
                    'Content-Type': 'application/json'
                }
            });
        } catch (error) {
            console.error('Logout error:', error);
        }

        this.clearUser();
        this.hideUserMenu();

        // Show toast
        if (window.frontendScraper) {
            window.frontendScraper.showToast(window.t ? t('auth.logoutSuccess') : 'Signed out successfully', 'success');
        }
    }

    async verifyToken() {
        if (!this.token) return false;

        try {
            const response = await fetch(`${this.apiEndpoint}/verify`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            const result = await response.json();

            if (result.success) {
                this.currentUser = result.user;
                this.updateAuthButton();
                return true;
            } else {
                this.clearUser();
                return false;
            }

        } catch (error) {
            console.error('Token verification error:', error);
            this.clearUser();
            return false;
        }
    }

    async verifyTokenInBackground() {
        console.log('Verifying token in background...');
        if (!this.token) {
            console.log('No token to verify');
            return false;
        }

        try {
            const response = await fetch(`${this.apiEndpoint}/verify`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${this.token}`
                }
            });

            const result = await response.json();

            if (result.success) {
                console.log('Token is valid, user verified');
                this.currentUser = result.user;
                this.updateAuthButton();
                return true;
            } else {
                console.warn('Token is invalid, but keeping user logged in for offline use');
                // Neodhlašujeme uživatele - možná je server nedostupný
                return false;
            }

        } catch (error) {
            console.warn('Token verification failed (server may be offline), keeping user logged in:', error.message);
            // Neodhlašujeme uživatele - server může být nedostupný
            return false;
        }
    }

    // ============================================
    // Storage Management
    // ============================================

    setUser(user, token) {
        console.log('Setting user:', user);
        this.currentUser = user;
        this.token = token;

        // Store in localStorage with timestamp
        localStorage.setItem('authToken', token);
        localStorage.setItem('currentUser', JSON.stringify(user));
        localStorage.setItem('authTimestamp', Date.now().toString());

        console.log('Updating auth button...');
        this.updateAuthButton();

        console.log('User authenticated:', user.username);

        // Enable History tab for authenticated users
        if (window.tabManager && typeof window.tabManager.setTabEnabled === 'function') {
            window.tabManager.setTabEnabled('history', true);
        }

        // Initialize and load history after authentication (guarded)
        try {
            if (window.HistoryManager && !window.historyManager) {
                console.log('Initializing history manager after authentication...');
                // Use existing singleton instance if available
                if (window.HistoryManager.instance) {
                    window.historyManager = window.HistoryManager.instance;
                    console.log('Auth: Using existing HistoryManager singleton instance');
                } else {
                    window.historyManager = new HistoryManager();
                    console.log('Auth: Created new HistoryManager instance');
                }
            }
          } catch (err) {
            console.warn('History initialization failed:', err);
        }

        // Initialize and load saved posts after authentication (guarded)
        try {
            if (window.SavedPostsManager && !window.savedPostsManager) {
                console.log('Initializing saved posts manager after authentication...');
                window.savedPostsManager = new SavedPostsManager();
            }
            if (window.savedPostsManager && typeof window.savedPostsManager.loadSavedFromServer === 'function') {
                console.log('Loading user saved posts after authentication...');
                window.savedPostsManager.loadSavedFromServer();
            }
        } catch (err) {
            console.warn('Saved posts initialization failed:', err);
        }
    }

    clearUser() {
        this.currentUser = null;
        this.token = null;

        // Clear localStorage
        localStorage.removeItem('authToken');
        localStorage.removeItem('currentUser');
        localStorage.removeItem('authTimestamp');

        // Clear all cached data
        this.clearAllCaches();

        this.updateAuthButton();

        console.log('User cleared');

        // Disable History tab for unauthenticated users
        if (window.tabManager && typeof window.tabManager.setTabEnabled === 'function') {
            window.tabManager.setTabEnabled('history', false);
        }

        // Remove history and saved posts managers when user logs out
        if (window.historyManager) {
            console.log('Removing history manager after logout...');
            window.historyManager.historyItems = [];
            window.historyManager.renderHistory();
            window.historyManager = null;
        }

        if (window.savedPostsManager) {
            console.log('Removing saved posts manager after logout...');
            window.savedPostsManager.savedPosts = [];
            window.savedPostsManager.renderSavedPosts();
            window.savedPostsManager = null;
        }
    }

    loadStoredAuth() {
        console.log('Loading stored auth...');
        const storedToken = localStorage.getItem('authToken');
        const storedUser = localStorage.getItem('currentUser');
        const authTimestamp = localStorage.getItem('authTimestamp');

        console.log('Stored token exists:', !!storedToken);
        console.log('Stored user exists:', !!storedUser);

        if (storedToken && storedUser) {
            // Check if auth is not too old (7 days)
            const sevenDaysInMs = 7 * 24 * 60 * 60 * 1000;
            const isAuthExpired = authTimestamp && (Date.now() - parseInt(authTimestamp)) > sevenDaysInMs;

            if (isAuthExpired) {
                console.log('Stored auth is expired (older than 7 days), clearing...');
                this.clearUser();
                return;
            }

            try {
                this.token = storedToken;
                this.currentUser = JSON.parse(storedUser);
                console.log('Loaded user from storage:', this.currentUser.username);
                this.updateAuthButton();

                // Load saved posts for authenticated user
                if (window.savedPostsManager) {
                    console.log('Loading user saved posts from storage...');
                    window.savedPostsManager.loadSavedFromServer();
                }

                // Verify token in background (don't clear user if it fails)
                this.verifyTokenInBackground();
            } catch (error) {
                console.error('Error loading stored auth:', error);
                this.clearUser();
            }
        } else {
            console.log('No stored auth found');
        }
    }

    // Async version that waits for token verification
    async loadStoredAuthAsync() {
        console.log('Loading stored auth (async)...');
        const storedToken = localStorage.getItem('authToken');
        const storedUser = localStorage.getItem('currentUser');
        const authTimestamp = localStorage.getItem('authTimestamp');

        console.log('Stored token exists:', !!storedToken);
        console.log('Stored user exists:', !!storedUser);

        if (storedToken && storedUser) {
            // Check if auth is not too old (7 days)
            const sevenDaysInMs = 7 * 24 * 60 * 60 * 1000;
            const isAuthExpired = authTimestamp && (Date.now() - parseInt(authTimestamp)) > sevenDaysInMs;

            if (isAuthExpired) {
                console.log('Stored auth is expired (older than 7 days), clearing...');
                this.clearUser();
                return;
            }

            try {
                this.token = storedToken;
                this.currentUser = JSON.parse(storedUser);
                console.log('Loaded user from storage:', this.currentUser.username);
                this.updateAuthButton();

                // Verify token and wait for result
                const isValidToken = await this.verifyToken();
                if (!isValidToken) {
                    console.log('Token verification failed, clearing user');
                    this.clearUser();
                    return;
                }

                console.log('Token verified successfully');

                // Load saved posts for authenticated user
                if (window.savedPostsManager) {
                    console.log('Loading user saved posts from storage...');
                    window.savedPostsManager.loadSavedFromServer();
                }

            } catch (error) {
                console.error('Error loading stored auth:', error);
                this.clearUser();
            }
        } else {
            console.log('No stored auth found');
        }
    }

    // ============================================
    // API Helpers
    // ============================================

    getAuthHeaders() {
        if (!this.token) return {};

        return {
            'Authorization': `Bearer ${this.token}`
        };
    }

    isAuthenticated() {
        return !!this.currentUser && !!this.token;
    }

    getCurrentUser() {
        return this.currentUser;
    }

    getToken() {
        return this.token;
    }

    // ============================================
    // Integration with existing app
    // ============================================

    // Method for other parts of the app to check auth status
    onAuthStatusChange(callback) {
        // Simple way to notify other parts when auth changes
        if (typeof callback === 'function') {
            this.authStatusCallback = callback;
        }
    }

    notifyAuthChange() {
        if (this.authStatusCallback) {
            this.authStatusCallback(this.isAuthenticated(), this.currentUser);
        }
    }

    // Clear all cached data when user logs out
    clearAllCaches() {
        console.log('Clearing all cached data...');

        // Clear cache keys used by different managers
        const cacheKeys = [
            'historyCache', 'historyCacheTimestamp',
            'savedPostsCache', 'savedPostsCacheTimestamp',
            'userSettingsCache', 'userSettingsCacheTimestamp'
        ];

        cacheKeys.forEach(key => {
            localStorage.removeItem(key);
        });

        // Clear manager caches if available
        if (window.historyManager && window.historyManager.clearCache) {
            window.historyManager.clearCache();
        }

        if (window.savedPostsManager && window.savedPostsManager.updateCache) {
            window.savedPostsManager.cacheTimestamp = null;
        }

        if (window.userSettingsManager && window.userSettingsManager.updateCache) {
            window.userSettingsManager.cacheTimestamp = null;
        }

        console.log('All caches cleared');
    }
}

// Global instance - bude inicializován až po načtení DOM
window.authManager = null;

// Initialize when DOM is loaded
async function initAuthManager() {
    console.log('Initializing AuthManager...');
    window.authManager = new AuthManager();
    console.log('AuthManager created, initializing auth...');
    await window.authManager.initializeAuth();
    console.log('AuthManager fully initialized');
}

if (document.readyState === 'loading') {
    console.log('DOM is still loading, waiting for DOMContentLoaded...');
    document.addEventListener('DOMContentLoaded', () => {
        const waitForTemplates = window.templatesReadyPromise instanceof Promise ? window.templatesReadyPromise : Promise.resolve();
        waitForTemplates.then(() => {
            requestAnimationFrame(() => initAuthManager());
        }).catch((error) => {
            console.error('Error waiting for templates to load:', error);
            initAuthManager();
        });
    });
} else {
    console.log('DOM already loaded, waiting for templates before initializing AuthManager...');
    const waitForTemplates = window.templatesReadyPromise instanceof Promise ? window.templatesReadyPromise : Promise.resolve();
    waitForTemplates.then(() => {
        requestAnimationFrame(() => initAuthManager());
    }).catch((error) => {
        console.error('Error waiting for templates to load:', error);
        initAuthManager();
    });
}