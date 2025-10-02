// UI Theme Manager
// ============================================
// Handles theme switching and persistence

class UIThemeManager {
  constructor(elementsManager) {
    this.elementsManager = elementsManager;
    this.currentTheme = 'dark';
  }

  /**
   * Initialize theme management
   */
  initializeTheme() {
    const html = document.documentElement;

    // Setup theme toggle button
    const themeToggle = this.elementsManager.getElement('themeToggle');
    if (themeToggle) {
      themeToggle.addEventListener('click', () => {
        this.toggleTheme();
      });
    }

    // Load saved theme
    this.loadSavedTheme();
  }

  /**
   * Toggle between light and dark theme
   */
  toggleTheme() {
    const html = document.documentElement;
    const isDark = html.classList.contains('dark');

    if (isDark) {
      html.classList.remove('dark');
      this.currentTheme = 'light';
    } else {
      html.classList.add('dark');
      this.currentTheme = 'dark';
    }

    // Save to localStorage
    localStorage.setItem('theme', this.currentTheme);

    console.log(`Theme switched to: ${this.currentTheme}`);
  }

  /**
   * Load saved theme from localStorage
   */
  loadSavedTheme() {
    const html = document.documentElement;
    const savedTheme = localStorage.getItem('theme') || 'dark';

    this.currentTheme = savedTheme;

    if (savedTheme === 'light') {
      html.classList.remove('dark');
    } else {
      html.classList.add('dark');
    }

    console.log(`Loaded theme: ${this.currentTheme}`);
  }

  /**
   * Get current theme
   */
  getCurrentTheme() {
    return this.currentTheme;
  }

  /**
   * Set theme programmatically
   */
  setTheme(theme) {
    const html = document.documentElement;

    if (theme === 'light') {
      html.classList.remove('dark');
      this.currentTheme = 'light';
    } else {
      html.classList.add('dark');
      this.currentTheme = 'dark';
    }

    localStorage.setItem('theme', this.currentTheme);
  }
}

// Export for global access
window.UIThemeManager = UIThemeManager;