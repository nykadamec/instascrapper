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
    // Používej pouze šablonu; fallback creator jen pokud by šablona chyběla
    if (!document.getElementById('userSettingsModal') && !document.getElementById('settingsModal')) {
      this.createSettingsModal();
    }
    this.settingsModal = document.getElementById('userSettingsModal') || document.getElementById('settingsModal');
    this.settingsForm = document.getElementById('userSettingsForm') || document.getElementById('settingsForm');
    
    if (this.settingsForm) {
      this.setupFormEventListeners();
    }
  }

  /**
   * Create settings modal HTML
   */
  createSettingsModal() {
    if (document.getElementById('settingsModal')) return;

    const modalHTML = `
      <div id="settingsModal" class="fixed inset-0 bg-black/60 backdrop-blur-md hidden z-50 flex items-center justify-center p-4">
        <div class="bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl max-w-md w-full max-h-[85vh] overflow-hidden border border-neutral-200 dark:border-neutral-700">
          <div class="px-4 sm:px-6 py-4 sm:py-5 border-b border-neutral-200 dark:border-neutral-700 flex items-center justify-between">
            <div class="flex items-center gap-3">
              <div class="w-8 h-8 bg-blue-500 rounded-xl flex items-center justify-center">
                <i data-lucide="settings" class="w-4 h-4 text-white"></i>
              </div>
              <h2 class="text-base sm:text-lg font-semibold text-neutral-900 dark:text-white">Nastavení</h2>
            </div>
            <button id="closeSettingsModal" class="text-neutral-400 hover:text-neutral-200 p-1 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all">
              <i data-lucide="x" class="w-5 h-5"></i>
            </button>
          </div>

          <div class="px-4 sm:px-6 pt-3">
            <div class="grid grid-cols-3 gap-1 rounded-2xl bg-neutral-100 dark:bg-neutral-800 p-1">
              <button id="settingsTabGeneral" class="rounded-xl py-2 text-sm bg-white dark:bg-neutral-900 shadow text-neutral-900 dark:text-white">General</button>
              <button id="settingsTabAccount" class="rounded-xl py-2 text-sm text-neutral-500 dark:text-neutral-300">Account</button>
              <button id="settingsTabApi" class="rounded-xl py-2 text-sm text-neutral-500 dark:text-neutral-300">API</button>
            </div>
          </div>

          <div class="px-4 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-6 overflow-y-auto" style="max-height: calc(85vh - 160px)">
            <form id="settingsForm" class="space-y-4 sm:space-y-6" data-settings-section="general">
              <!-- Theme Setting -->
              <div class="space-y-2">
                <label class="text-xs font-medium text-neutral-700 dark:text-neutral-300">Téma aplikace</label>
                <div class="grid grid-cols-2 gap-2">
                  <select id="themeSetting" class="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl px-3 py-2 text-neutral-900 dark:text-white">
                    <option value="dark">Tmavé</option>
                    <option value="light">Světlé</option>
                    <option value="auto">Auto</option>
                  </select>
                </div>
              </div>
              
              <!-- Auto Download Setting -->
              <div class="flex items-center justify-between p-3 bg-neutral-50 dark:bg-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-700">
                <div>
                  <div class="text-xs font-medium text-neutral-700 dark:text-neutral-300">Automatické stahování</div>
                  <div class="text-xs text-neutral-500 dark:text-neutral-400">Stahovat obrázky po scrapingu</div>
                </div>
                <label class="relative inline-flex cursor-pointer">
                  <input type="checkbox" id="autoDownloadSetting" class="sr-only peer">
                  <div class="w-10 h-5 bg-neutral-300 dark:bg-neutral-600 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-500"></div>
                </label>
              </div>
              
              <!-- Image Quality Setting -->
              <div class="space-y-2">
                <label class="text-xs font-medium text-neutral-700 dark:text-neutral-300">Kvalita obrázků</label>
                <select id="imageQualitySetting" class="w-full bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl px-3 py-2 text-neutral-900 dark:text-white">
                  <option value="high">Vysoká</option>
                  <option value="medium">Střední</option>
                  <option value="low">Nízká</option>
                </select>
              </div>
              
              <!-- Show Notifications Setting -->
              <div class="flex items-center justify-between p-3 bg-neutral-50 dark:bg-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-700">
                <div>
                  <div class="text-xs font-medium text-neutral-700 dark:text-neutral-300">Notifikace</div>
                  <div class="text-xs text-neutral-500 dark:text-neutral-400">Zobrazovat toast notifikace</div>
                </div>
                <label class="relative inline-flex cursor-pointer">
                  <input type="checkbox" id="showNotificationsSetting" class="sr-only peer">
                  <div class="w-10 h-5 bg-neutral-300 dark:bg-neutral-600 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-500"></div>
                </label>
              </div>
              
              <!-- Save History Setting -->
              <div class="flex items-center justify-between p-3 bg-neutral-50 dark:bg-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-700">
                <div>
                  <div class="text-xs font-medium text-neutral-700 dark:text-neutral-300">Ukládat historii</div>
                  <div class="text-xs text-neutral-500 dark:text-neutral-400">Uchovávat historii stažených příspěvků</div>
                </div>
                <label class="relative inline-flex cursor-pointer">
                  <input type="checkbox" id="saveHistorySetting" class="sr-only peer">
                  <div class="w-10 h-5 bg-neutral-300 dark:bg-neutral-600 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-500"></div>
                </label>
              </div>
              
              <!-- Action Buttons -->
              <div class="px-0 sm:px-0">
                <div class="flex flex-col sm:flex-row gap-2">
                  <button type="button" id="resetSettingsBtn" class="flex-1 flex items-center justify-center gap-2 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 font-medium py-2 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 transition-all text-xs">
                    <i data-lucide="refresh-ccw" class="w-4 h-4"></i>
                    Resetovat
                  </button>
                  <button type="submit" class="flex-1 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-3 rounded-xl transition-all shadow-lg shadow-blue-500/25 text-xs">
                    <i data-lucide="check" class="w-4 h-4"></i>
                    Uložit změny
                  </button>
                </div>
              </div>
            </form>

            <div id="settingsAccountSection" class="hidden space-y-4 sm:space-y-6" data-settings-section="account">
              <!-- Change Email -->
              <div class="bg-neutral-50 dark:bg-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-700 p-3 space-y-2">
                <div class="flex items-center gap-2 text-neutral-900 dark:text-white text-sm font-medium">
                  <i data-lucide="mail" class="w-4 h-4"></i>
                  Změnit email
                </div>
                <div class="grid grid-cols-1 gap-2">
                  <input id="settingsEmail" type="email" placeholder="novy@email.com" class="w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl px-3 py-2 text-neutral-900 dark:text-white" />
                  <button id="settingsEmailSave" class="bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium py-2 px-3 rounded-xl transition-all w-full">Uložit email</button>
                </div>
              </div>

              <!-- Change Password -->
              <div class="bg-neutral-50 dark:bg-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-700 p-3 space-y-2">
                <div class="flex items-center gap-2 text-neutral-900 dark:text-white text-sm font-medium">
                  <i data-lucide="key" class="w-4 h-4"></i>
                  Změnit heslo
                </div>
                <div class="grid grid-cols-1 gap-2">
                  <input id="settingsCurrentPassword" type="password" placeholder="Současné heslo" class="w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl px-3 py-2 text-neutral-900 dark:text-white" />
                  <input id="settingsNewPassword" type="password" placeholder="Nové heslo" class="w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl px-3 py-2 text-neutral-900 dark:text-white" />
                  <input id="settingsConfirmPassword" type="password" placeholder="Potvrdit nové heslo" class="w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl px-3 py-2 text-neutral-900 dark:text-white" />
                  <button id="settingsPasswordSave" class="bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium py-2 px-3 rounded-xl transition-all w-full">Uložit heslo</button>
                </div>
              </div>

              <!-- Delete Account -->
              <div class="bg-red-50 dark:bg-red-900/20 rounded-xl border border-red-200 dark:border-red-700 p-3 space-y-2">
                <div class="flex items-center gap-2 text-red-700 dark:text-red-300 text-sm font-medium">
                  <i data-lucide="trash-2" class="w-4 h-4"></i>
                  Zrušit účet
                </div>
                <div class="grid grid-cols-1 gap-2">
                  <input id="settingsDeletePassword" type="password" placeholder="Potvrďte heslo" class="w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl px-3 py-2 text-neutral-900 dark:text-white" />
                  <button id="settingsDeleteAccount" class="bg-red-600 hover:bg-red-700 text-white text-xs font-medium py-2 px-3 rounded-xl transition-all w-full">Smazat účet</button>
                </div>
              </div>
            </div>
            <div id="settingsApiSection" class="hidden space-y-4 sm:space-y-6" data-settings-section="api">
              <div class="bg-neutral-50 dark:bg-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-700 p-3 space-y-2">
                <div class="flex items-center justify-between">
                  <div>
                    <div class="text-xs font-medium text-neutral-700 dark:text-neutral-300">Použít vlastní Apify API token</div>
                    <div class="text-xs text-neutral-500 dark:text-neutral-400">Pokročilé: přepište výchozí serverový token</div>
                  </div>
                  <label class="relative inline-flex cursor-pointer">
                    <input type="checkbox" id="useCustomApifyToken" class="sr-only peer">
                    <div class="w-10 h-5 bg-neutral-300 dark:bg-neutral-600 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-500"></div>
                  </label>
                </div>
                <div class="grid grid-cols-1 gap-2">
                  <input id="apifyTokenInput" type="password" placeholder="Apify API token" class="w-full bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl px-3 py-2 text-neutral-900 dark:text-white" />
                  <button id="settingsApiSave" class="bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium py-2 px-3 rounded-xl transition-all w-full">Uložit API nastavení</button>
                </div>
                <div class="text-[11px] text-neutral-500 dark:text-neutral-400">Token se uloží mezi uživatelská nastavení. Pro plnou funkčnost je potřeba, aby backend podporoval override tokenu per request.</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHTML);
    if (window.lucide && window.lucide.createIcons) {
      window.lucide.createIcons();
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
    tabGeneral?.addEventListener('click', (e) => { e.preventDefault(); this.switchTab('general'); });
    tabAccount?.addEventListener('click', (e) => { e.preventDefault(); this.switchTab('account'); });
    tabApi?.addEventListener('click', (e) => { e.preventDefault(); this.switchTab('api'); });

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
    emailSave?.addEventListener('click', (e) => { e.preventDefault(); this.handleEmailSave(); });
    passwordSave?.addEventListener('click', (e) => { e.preventDefault(); this.handlePasswordSave(); });
    deleteBtn?.addEventListener('click', (e) => { e.preventDefault(); this.handleAccountDelete(); });
    apiSave?.addEventListener('click', (e) => { e.preventDefault(); this.handleApiSave(); });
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
    if (!generalForm || !tabGeneral || !tabAccount) return;
    if (tab === 'general') {
      generalForm.classList.remove('hidden');
      accountSection.classList.add('hidden');
      apiSection?.classList.add('hidden');
      tabGeneral.classList.add('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
      tabAccount.classList.remove('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
      tabApi?.classList.remove('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
      tabAccount.classList.add('text-neutral-500', 'dark:text-neutral-300');
      tabApi?.classList.add('text-neutral-500', 'dark:text-neutral-300');
    } else {
      generalForm.classList.add('hidden');
      if (tab === 'account') {
        accountSection.classList.remove('hidden');
        apiSection?.classList.add('hidden');
        tabAccount.classList.add('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
        tabApi?.classList.remove('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
      } else {
        accountSection.classList.add('hidden');
        apiSection?.classList.remove('hidden');
        tabApi?.classList.add('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
        tabAccount.classList.remove('bg-white', 'dark:bg-neutral-900', 'text-neutral-900', 'dark:text-white', 'shadow');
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
   * Load settings from server
   */
  async loadSettings() {
    console.log('Loading user settings from file system...');
    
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
          
          console.log('User preferences loaded from file system:', this.settings);
          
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
        this.settings = { ...this.settings, ...parsedSettings };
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
          this.settings = { ...this.settings, ...data.settings };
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
}

// Export to global scope
window.UserSettingsManager = UserSettingsManager;