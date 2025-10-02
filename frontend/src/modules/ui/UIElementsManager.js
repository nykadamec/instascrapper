// UI Elements Manager
// ============================================
// Handles DOM element initialization and management

class UIElementsManager {
  constructor() {
    this.elements = {};
  }

  /**
   * Initialize all DOM elements
   */
  initializeElements() {
    // Main UI elements
    this.elements = {
      // Main container
      app: document.getElementById('app'),

      // Input elements
      searchInput: document.getElementById('searchInput'),
      urlInput: document.getElementById('urlInput'),

      // Buttons
      startBtn: document.getElementById('startBtn'),
      pasteBtn: document.getElementById('pasteBtn'),
      clearBtn: document.getElementById('clearBtn'),
      resetBtn: document.getElementById('resetBtn'),

      // Content areas
      contentArea: document.getElementById('contentArea'),
      resultsArea: document.getElementById('resultsArea'),
      postsGrid: document.getElementById('postsGrid'),

      // Status and feedback
      statusText: document.getElementById('statusText'),
      progressBar: document.getElementById('progressBar'),
      progressContainer: document.getElementById('progressContainer'),
      loadingMessage: document.getElementById('loadingMessage'),

      // UI States
      loadingState: document.getElementById('loadingState'),
      errorState: document.getElementById('errorState'),
      emptyState: document.getElementById('emptyState'),
      errorMessage: document.getElementById('errorMessage'),

      // Modals and overlays
      modalOverlay: document.getElementById('modalOverlay'),

      // Navigation
      navTabs: document.querySelectorAll('.nav-tab'),
      tabContents: document.querySelectorAll('.tab-content'),

      // Theme toggle
      themeToggle: document.getElementById('themeToggle'),

      // Clear button elements
      clearSeparator: document.getElementById('clearSeparator'),
      pasteSeparator: document.getElementById('pasteSeparator'),

      // Console elements
      consoleContainer: document.getElementById('consoleContainer'),
      consoleOutput: document.getElementById('consoleOutput'),
      consoleToggle: document.getElementById('consoleToggle')
    };

    // Validate critical elements
    this.validateElements();

    return this.elements;
  }

  /**
   * Validate that critical elements exist
   */
  validateElements() {
    const criticalElements = ['app', 'searchInput', 'startBtn', 'contentArea'];

    criticalElements.forEach(elementName => {
      if (!this.elements[elementName]) {
        console.warn(`Critical element '${elementName}' not found in DOM`);
      }
    });

    // Log optional elements
    if (!this.elements['postsGrid']) {
      console.warn('Posts grid element not found - some features may not work');
    }
  }

  /**
   * Get element by name
   */
  getElement(name) {
    return this.elements[name];
  }

  /**
   * Get all elements
   */
  getAllElements() {
    return this.elements;
  }

  /**
   * Add new element to the collection
   */
  addElement(name, element) {
    this.elements[name] = element;
  }

  /**
   * Remove element from collection
   */
  removeElement(name) {
    delete this.elements[name];
  }

  /**
   * Check if element exists
   */
  hasElement(name) {
    return !!this.elements[name];
  }
}

// Export for global access
window.UIElementsManager = UIElementsManager;