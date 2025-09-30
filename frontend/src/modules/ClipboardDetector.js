/**
 * ClipboardDetector - Detekuje Instagram URL v clipboardu a nabízí automatické spuštění
 * Monitors clipboard for Instagram URLs and offers automatic scraping
 */
class ClipboardDetector {
  constructor() {
    console.log('ClipboardDetector constructor called');

    // Konfigurace
    this.enabled = true;
    this.checkInterval = 2000; // ms - interval kontroly clipboardu (delší pro lepší výkon)
    this.lastClipboardContent = '';
    this.isChecking = false;

    // Mobilní detekce
    this.isMobile = false;
    this.isIOS = false;
    this.lastUserGesture = 0;
    this.pendingCheck = false;

    // Instagram URL pattern - stejný jako v ScrapingManager
    this.instagramRegex = /^https?:\/\/(www\.)?instagram\.com\/(p|reel|tv)\/([a-zA-Z0-9_-]+)\/?(?:\?.*)?$/;

    // Callback funkce
    this.onInstagramUrlDetected = null;

    // Permission stav
    this.clipboardPermission = null;

    console.log('ClipboardDetector initialized successfully');
  }

  /**
   * Inicializace clipboard detektoru
   */
  async init() {
    console.log('ClipboardDetector init called');

    // Kontrola podpory clipboard API
    if (!navigator.clipboard) {
      console.warn('Clipboard API not supported in this browser - using fallback mode');
      this.enabled = false;
      this.setupFallbackMode();
      return false;
    }

    // Detekce mobilních zařízení (iOS Safari má přísnější omezení)
    this.isMobile = /iPad|iPhone|iPod|Android/.test(navigator.userAgent);
    this.isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);

    console.log('Device detection:', { isMobile: this.isMobile, isIOS: this.isIOS });

    // Na mobilních zařízeních použijeme user gesture based přístup
    if (this.isMobile) {
      console.log('📱 Mobile device detected - using user gesture based clipboard detection');
      this.setupMobileMode();
      return true;
    }

    // Na desktopu zkusíme klasický přístup
    try {
      // Kontrola permissions API (pokud je podporováno)
      if (navigator.permissions) {
        this.clipboardPermission = await navigator.permissions.query({ name: 'clipboard-read' });
        console.log('🛡️ Clipboard permission:', this.clipboardPermission.state);

        if (this.clipboardPermission.state === 'granted') {
          console.log('✅ Permission granted - starting continuous monitoring');
          this.startMonitoring();
          return true;
        } else if (this.clipboardPermission.state === 'prompt') {
          // Permission bude požadována při prvním použití
          console.log('❓ Permission prompt - using user gesture mode');
          this.setupUserGestureMode();
          return true;
        } else {
          console.log('❌ Permission denied - using user gesture mode');
          this.setupUserGestureMode();
          return true;
        }
      }

      // Fallback - začneme sledovat, ale s opatrností
      console.log('🔄 No permissions API - starting continuous monitoring');
      this.startMonitoring();
      return true;

    } catch (error) {
      console.warn('⚠️ Error checking clipboard permission:', error);
      // Některé browsery nepodporují permissions API pro clipboard
      console.log('🔄 Using user gesture mode due to permission error');
      this.setupUserGestureMode();
      return true;
    }
  }

  /**
   * Spustí sledování clipboardu (pro desktop)
   */
  startMonitoring() {
    if (!this.enabled) {
      console.log('Clipboard monitoring disabled');
      return;
    }

    console.log('Starting clipboard monitoring...');

    // První kontrola po inicializaci (s user gesture check)
    setTimeout(() => this.checkClipboardSafe(), 500);

    // Pravidelná kontrola clipboardu (méně častá pro lepší výkon)
    setInterval(() => this.checkClipboardSafe(), this.checkInterval);

    // Event listener pro focus - kontrola při návratu do aplikace
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        setTimeout(() => this.checkClipboardSafe(), 100);
      }
    });

    // Event listener pro window focus
    window.addEventListener('focus', () => {
      setTimeout(() => this.checkClipboardSafe(), 100);
    });
  }

  /**
   * Nastaví mobilní režim s user gesture detekcí
   */
  setupMobileMode() {
    console.log('Setting up mobile clipboard detection mode');

    // Přidáme tlačítko pro manuální kontrolu clipboardu
    this.addClipboardButton();

    // Event listenery pro user gestures
    this.setupUserGestureListeners();

    // Jednorázová kontrola při inicializaci (pokud máme permission)
    setTimeout(() => this.checkClipboardSafe(), 1000);
  }

  /**
   * Nastaví user gesture based režim
   */
  setupUserGestureMode() {
    console.log('Setting up user gesture based clipboard detection');

    // Event listenery pro user gestures
    this.setupUserGestureListeners();

    // Kontrola při prvním user gesture
    this.pendingCheck = true;
  }

  /**
   * Nastaví fallback režim pro prohlížeče bez clipboard podpory
   */
  setupFallbackMode() {
    console.log('Setting up fallback mode - clipboard not supported');

    // Přidáme tlačítko pro manuální vkládání
    this.addClipboardButton();

    // Zobrazíme upozornění uživateli
    if (this.onInstagramUrlDetected) {
      setTimeout(() => {
        console.log('Clipboard not supported - fallback mode active');
      }, 1000);
    }
  }

  /**
   * Přidá tlačítko pro manuální kontrolu clipboardu
   */
  addClipboardButton() {
    // Najdeme existující paste tlačítko a upravíme ho
    const pasteBtn = document.getElementById('pasteBtn');
    if (pasteBtn) {
      pasteBtn.setAttribute('data-mobile-clipboard', 'true');
      console.log('Enhanced paste button for mobile clipboard support');
    }
  }

  /**
   * Nastaví event listenery pro user gestures
   */
  setupUserGestureListeners() {
    // Kliknutí na input pole
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
      searchInput.addEventListener('focus', () => {
        this.updateUserGesture();
        setTimeout(() => this.checkClipboardSafe(), 100);
      });

      searchInput.addEventListener('click', () => {
        this.updateUserGesture();
        setTimeout(() => this.checkClipboardSafe(), 100);
      });
    }

    // Kliknutí na paste tlačítko
    const pasteBtn = document.getElementById('pasteBtn');
    if (pasteBtn) {
      pasteBtn.addEventListener('click', () => {
        this.updateUserGesture();
        setTimeout(() => this.checkClipboardSafe(), 100);
      });
    }

    // Focus na window
    window.addEventListener('focus', () => {
      this.updateUserGesture();
      setTimeout(() => this.checkClipboardSafe(), 200);
    });

    // Visibility change
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        this.updateUserGesture();
        setTimeout(() => this.checkClipboardSafe(), 200);
      }
    });

    // Obecné user interaction events
    document.addEventListener('touchstart', () => this.updateUserGesture(), { passive: true });
    document.addEventListener('mousedown', () => this.updateUserGesture());
    document.addEventListener('keydown', () => this.updateUserGesture());
  }

  /**
   * Bezpečná kontrola clipboardu s error handling
   */
  async checkClipboardSafe() {
    if (!this.enabled || this.isChecking) {
      return;
    }

    console.log('🔍 ClipboardDetector: Attempting clipboard check', {
      isMobile: this.isMobile,
      hasRecentGesture: this.hasRecentUserGesture(),
      lastGesture: new Date(this.lastUserGesture).toLocaleTimeString(),
      timeSinceGesture: Date.now() - this.lastUserGesture
    });

    // Na mobilních zařízeních kontrolujeme, jestli máme user gesture context
    if (this.isMobile && !this.hasRecentUserGesture()) {
      console.log('⏭️ Skipping clipboard check - no recent user gesture on mobile');
      return;
    }

    this.isChecking = true;

    try {
      console.log('📋 Reading clipboard...');
      await this.checkClipboard();
      console.log('✅ Clipboard read successfully');
    } catch (error) {
      console.warn('❌ Clipboard check failed:', error.message, error.name);
      // Na mobilech můžeme zkusit fallback
      if (this.isMobile && error.name === 'NotAllowedError') {
        console.log('🚫 Clipboard access denied - will retry on next user gesture');
      }
    } finally {
      this.isChecking = false;
    }
  }

  /**
   * Kontroluje, jestli byl nedávný user gesture (posledních 5 sekund)
   */
  hasRecentUserGesture() {
    const now = Date.now();
    const lastGesture = this.lastUserGesture || 0;
    return (now - lastGesture) < 5000; // 5 sekund
  }

  /**
   * Aktualizuje timestamp posledního user gesture
   */
  updateUserGesture() {
    this.lastUserGesture = Date.now();
  }

  /**
   * Zastaví sledování clipboardu
   */
  stopMonitoring() {
    console.log('Stopping clipboard monitoring');
    this.enabled = false;
  }

  /**
   * Kontroluje obsah clipboardu
   */
  async checkClipboard() {
    if (!this.enabled || this.isChecking) {
      return;
    }

    this.isChecking = true;
    this.updateUserGesture(); // Úspěšné čtení znamená user gesture

    try {
      console.log('📋 Calling navigator.clipboard.readText()...');
      // Získání textu z clipboardu
      const clipboardText = await navigator.clipboard.readText();
      console.log('📄 Clipboard text received, length:', clipboardText?.length || 0);

      // Kontrola, jestli se obsah změnil
      if (clipboardText && clipboardText !== this.lastClipboardContent) {
        console.log('🔄 Clipboard content changed');
        this.lastClipboardContent = clipboardText;

        // Kontrola, jestli je to Instagram URL
        const urlValidation = this.validateInstagramUrl(clipboardText.trim());
        console.log('🔍 URL validation result:', urlValidation);

        if (urlValidation.isValid && urlValidation.isComplete) {
          console.log('🎯 Instagram URL detected in clipboard:', clipboardText);

          // Volání callback funkce
          if (this.onInstagramUrlDetected) {
            console.log('📞 Calling onInstagramUrlDetected callback');
            this.onInstagramUrlDetected({
              url: clipboardText.trim(),
              cleanUrl: urlValidation.cleanUrl,
              postId: urlValidation.postId,
              type: urlValidation.type
            });
          } else {
            console.warn('⚠️ No onInstagramUrlDetected callback set');
          }
        } else {
          console.log('❌ Not a valid/complete Instagram URL');
          console.log('📄 Clipboard contains:', clipboardText);

          // Detailní diagnostika
          if (!clipboardText.includes('instagram.com')) {
            console.log('🔍 Reason: Does not contain "instagram.com"');
          } else if (!clipboardText.match(/\/(p|reel|tv)\//)) {
            console.log('🔍 Reason: Does not contain valid post type (/p/, /reel/, or /tv/)');
          } else {
            console.log('🔍 Reason: Post ID might be too short or format issue');
            const match = clipboardText.match(/\/(p|reel|tv)\/([a-zA-Z0-9_-]*)/);
            if (match) {
              console.log('🔍 Detected post ID:', match[2], 'length:', match[2].length);
            }
          }
        }
      } else {
        console.log('📋 Clipboard content unchanged or empty');
      }
    } catch (error) {
      console.error(`❌ Clipboard read error: ${error.message}`, error);
      // Ignorujeme chyby clipboardu (např. permission denied)
      // console.debug('Clipboard check error:', error);
    } finally {
      this.isChecking = false;
    }
  }

  /**
   * Validuje Instagram URL a kontroluje úplnost
   */
  validateInstagramUrl(url) {
    if (!url || typeof url !== 'string') {
      return { isValid: false, isComplete: false };
    }

    const trimmedUrl = url.trim();

    // Kontrola základní struktury
    if (!this.instagramRegex.test(trimmedUrl)) {
      return { isValid: false, isComplete: false };
    }

    // Extrakce informací z URL
    const match = trimmedUrl.match(/\/(p|reel|tv)\/([a-zA-Z0-9_-]+)/);
    if (!match) {
      return { isValid: false, isComplete: false };
    }

    const type = match[1];
    const postId = match[2];

    // Kontrola úplnosti URL - musí mít správnou strukturu bez neúplných částí
    const cleanUrl = `https://www.instagram.com/${type}/${postId}/`;

    // URL je považována za kompletní, pokud:
    // 1. Má správnou strukturu
    // 2. Neobsahuje neúplné parametry
    // 3. Post ID má rozumnou délku (alespoň 10 znaků pro base64-like ID)
    const isComplete = postId.length >= 10 && !trimmedUrl.includes('...') && !trimmedUrl.includes('…');

    return {
      isValid: true,
      isComplete: isComplete,
      cleanUrl: cleanUrl,
      postId: postId,
      type: type,
      originalUrl: trimmedUrl
    };
  }

  /**
   * Nastaví callback pro detekci Instagram URL
   */
  setOnInstagramUrlDetected(callback) {
    this.onInstagramUrlDetected = callback;
  }

  /**
   * Vypne/zapne clipboard monitoring
   */
  setEnabled(enabled) {
    this.enabled = enabled;
    if (enabled) {
      this.startMonitoring();
    } else {
      this.stopMonitoring();
    }
  }

  /**
   * Vrátí aktuální stav
   */
  getStatus() {
    return {
      enabled: this.enabled,
      isChecking: this.isChecking,
      clipboardPermission: this.clipboardPermission?.state || 'unknown',
      lastContent: this.lastClipboardContent ? '[content detected]' : 'none'
    };
  }
}

// Export pro použití v jiných modulech
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ClipboardDetector;
}
