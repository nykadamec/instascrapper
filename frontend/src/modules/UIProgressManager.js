// UI Progress Manager
// ============================================
// Handles progress bars and loading indicators

class UIProgressManager {
  constructor(elementsManager) {
    this.elementsManager = elementsManager;
  }

  /**
   * Update progress indicator
   * @param {number} percentage - Progress percentage (0-100)
   * @param {string} message - Progress message
   * @param {string} processDescription - Description of current process
   */
  updateProgress(percentage, message = '', processDescription = '') {
    const loadingMessage = this.elementsManager.getElement('loadingMessage');

    if (loadingMessage && message) {
      // NOTE: Progress messages can be localized via caller-provided strings
      loadingMessage.textContent = message;
    }

    // Update progress bar if available
    const progressBar = this.elementsManager.getElement('progressBar');
    if (progressBar && typeof percentage === 'number') {
      progressBar.style.width = `${Math.min(100, Math.max(0, percentage))}%`;
    }
  }

  /**
   * Reset progress indicator
   */
  resetProgress() {
    const loadingMessage = this.elementsManager.getElement('loadingMessage');

    if (loadingMessage) {
      loadingMessage.textContent = '';
    }

    // Reset progress bar
    const progressBar = this.elementsManager.getElement('progressBar');
    if (progressBar) {
      progressBar.style.width = '0%';
    }

    console.log('Progress reset');
  }

  /**
   * Show progress container
   */
  showProgress() {
    const progressContainer = this.elementsManager.getElement('progressContainer');
    if (progressContainer) {
      progressContainer.style.display = 'block';
    }
  }

  /**
   * Hide progress container
   */
  hideProgress() {
    const progressContainer = this.elementsManager.getElement('progressContainer');
    if (progressContainer) {
      progressContainer.style.display = 'none';
    }
  }

  /**
   * Set progress bar color
   */
  setProgressColor(color) {
    const progressBar = this.elementsManager.getElement('progressBar');
    if (progressBar) {
      progressBar.style.backgroundColor = color;
    }
  }
}

// Export for global access
window.UIProgressManager = UIProgressManager;