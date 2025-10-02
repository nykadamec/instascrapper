// UI Drag & Drop Manager
// ============================================
// Handles drag and drop functionality for input elements

class UIDragDropManager {
  constructor(elementsManager) {
    this.elementsManager = elementsManager;
    this.onDropCallback = null;
  }

  /**
   * Initialize drag and drop support
   * @param {Function} onDropCallback - Callback function when item is dropped
   */
  initializeDragAndDrop(onDropCallback) {
    this.onDropCallback = onDropCallback;

    const searchInput = this.elementsManager.getElement('searchInput');
    if (!searchInput) {
      console.warn('Search input not found for drag & drop initialization');
      return;
    }

    // Prevent default drag behaviors
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
      searchInput.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
    });

    // Highlight drop zone when dragging over
    searchInput.addEventListener('dragenter', (e) => {
      searchInput.classList.add('border-blue-500', 'bg-blue-500/10');
    });

    searchInput.addEventListener('dragover', (e) => {
      searchInput.classList.add('border-blue-500', 'bg-blue-500/10');
    });

    // Remove highlight when leaving
    searchInput.addEventListener('dragleave', (e) => {
      // Only remove if actually leaving the element (not entering a child)
      if (!searchInput.contains(e.relatedTarget)) {
        searchInput.classList.remove('border-blue-500', 'bg-blue-500/10');
      }
    });

    // Handle drop
    searchInput.addEventListener('drop', (e) => {
      searchInput.classList.remove('border-blue-500', 'bg-blue-500/10');

      const text = e.dataTransfer.getData('text/plain');
      if (text) {
        searchInput.value = text;
        console.log('Text dropped into input:', text);

        if (this.onDropCallback) {
          this.onDropCallback(text);
        }
      }
    });

    console.log('Drag & drop initialized for search input');
  }

  /**
   * Set drop callback
   */
  setOnDropCallback(callback) {
    this.onDropCallback = callback;
  }

  /**
   * Enable drag & drop for specific element
   */
  enableForElement(element, onDropCallback) {
    if (!element) return;

    // Prevent default behaviors
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
      element.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
    });

    // Visual feedback
    element.addEventListener('dragenter', () => {
      element.classList.add('border-blue-500', 'bg-blue-500/10');
    });

    element.addEventListener('dragover', () => {
      element.classList.add('border-blue-500', 'bg-blue-500/10');
    });

    element.addEventListener('dragleave', () => {
      if (!element.contains(e.relatedTarget)) {
        element.classList.remove('border-blue-500', 'bg-blue-500/10');
      }
    });

    // Handle drop
    element.addEventListener('drop', (e) => {
      element.classList.remove('border-blue-500', 'bg-blue-500/10');

      const text = e.dataTransfer.getData('text/plain');
      if (text && onDropCallback) {
        onDropCallback(text);
      }
    });
  }
}

// Export for global access
window.UIDragDropManager = UIDragDropManager;