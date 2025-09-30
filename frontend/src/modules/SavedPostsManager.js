/**
 * SavedPostsManager - Manages saved Instagram posts
 * Handles saving, loading, and displaying saved posts
 */
class SavedPostsManager {
  constructor() {
    console.log('SavedPostsManager constructor called');
    
    // State management
    this.savedPosts = [];
    this.apiEndpoint = '/api/saved';
    this.cacheTimestamp = null;
    this.cacheExpiry = 5 * 60 * 1000; // 5 minutes
    
    // DOM elements
    this.savedPostsGrid = null;
    this.emptySavedState = null;
    
    this.initializeElements();
    console.log('SavedPostsManager initialized successfully');
  }

  /**
   * Initialize DOM elements
   */
  initializeElements() {
    this.savedPostsGrid = document.getElementById('savedPostsGrid');
    this.emptySavedState = document.getElementById('emptySavedState');
  }

  /**
   * Load saved posts from server
   */
  async loadSavedFromServer() {
    console.log('Loading saved posts from file system...');
    
    try {
      // Load from API with auth
      const authHeaders = window.authManager?.getAuthHeaders() || {};
      const response = await fetch(`${this.apiEndpoint}`, {
        headers: authHeaders
      });
      
      if (response.ok) {
        const responseData = await response.json();

        if (responseData.success && Array.isArray(responseData.savedPosts)) {
          this.savedPosts = responseData.savedPosts;
          console.log(`Loaded ${this.savedPosts.length} saved posts from file system`);
          
          // Update localStorage cache
          this.saveSavedToLocalStorage();
          
          return this.savedPosts;
        } else {
          console.warn('Invalid saved posts data format from server');
          // Fallback to localStorage
          return this.loadSavedFromLocalStorage();
        }
      } else {
        console.warn('Failed to load saved posts from server, using localStorage fallback');
        // Fallback to localStorage
        return this.loadSavedFromLocalStorage();
      }
    } catch (error) {
      console.error('Error loading saved posts from server:', error);
      // Fallback to localStorage
      return this.loadSavedFromLocalStorage();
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
   * Add post to server and update local state
   */
  async addPostToServer(postData) {
    console.log('Adding post to saved posts via file system...');
    
    if (!postData || !postData.url) {
      console.warn('Invalid post data provided');
      return false;
    }

    // Check if post already exists
    const existingPost = this.savedPosts.find(post => post.url === postData.url);
    if (existingPost) {
      console.log('Post already exists in saved posts');
      return false;
    }

    // Create saved post item
    const savedPost = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      url: postData.url,
      username: postData.username || 'Unknown',
      caption: postData.caption || '',
      images: postData.images || [],
      savedAt: new Date().toISOString(),
      timestamp: Date.now()
    };

    // Add to local array
    this.savedPosts.unshift(savedPost);

    // Save to API with auth
    try {
      const authHeaders = window.authManager?.getAuthHeaders() || {};
      const response = await fetch(`${this.apiEndpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify(savedPost)
      });

      if (response.ok) {
        console.log('Saved post added to file system');
      } else {
        console.warn('Failed to save post to server');
      }
    } catch (error) {
      console.error('Error saving post to server:', error);
    }

    // Update localStorage cache
    this.saveSavedToLocalStorage();

    // Re-render saved posts
    this.renderSavedPosts();

    console.log(`Post added to saved posts. Total: ${this.savedPosts.length}`);
    return true;
  }

  /**
   * Remove post from server and update local state
   */
  async removePostFromServer(postId) {
    console.log('Removing post from saved posts via file system...');
    
    if (!postId) {
      console.warn('No post ID provided for removal');
      return false;
    }

    // Find and remove from local array
    const initialLength = this.savedPosts.length;
    this.savedPosts = this.savedPosts.filter(post => post.id !== postId);
    const finalLength = this.savedPosts.length;

    if (initialLength === finalLength) {
      console.warn('Post not found in saved posts');
      return false;
    }

    // Remove from API with auth
    try {
      const authHeaders = window.authManager?.getAuthHeaders() || {};
      const response = await fetch(`${this.apiEndpoint}/${postId}`, {
        method: 'DELETE',
        headers: authHeaders
      });

      if (response.ok) {
        console.log('Saved post removed from file system');
      } else {
        console.warn('Failed to remove post from server');
      }
    } catch (error) {
      console.error('Error removing post from server:', error);
    }

    // Update localStorage cache
    this.saveSavedToLocalStorage();

    // Re-render saved posts
    this.renderSavedPosts();

    console.log(`Post removed from saved posts. Total: ${this.savedPosts.length}`);
    return true;
  }

  /**
   * Render saved posts in the UI
   */
  renderSavedPosts() {
    if (!this.savedPostsGrid || !this.emptySavedState) {
      console.warn('SavedPostsManager: Required DOM elements not found');
      return;
    }

    // Clear existing content
    this.savedPostsGrid.innerHTML = '';

    if (this.savedPosts.length === 0) {
      // Show empty state
      this.emptySavedState.classList.remove('hidden');
      this.savedPostsGrid.classList.add('hidden');
    } else {
      // Hide empty state and show grid
      this.emptySavedState.classList.add('hidden');
      this.savedPostsGrid.classList.remove('hidden');

      // Render each saved post
      this.savedPosts.forEach((post, index) => {
        const postElement = this.createSavedPostElement(post, index);
        this.savedPostsGrid.appendChild(postElement);
      });
    }

    console.log(`Rendered ${this.savedPosts.length} saved posts`);
  }

  /**
   * Create a saved post element
   */
  createSavedPostElement(post, index) {
    const postDiv = document.createElement('div');
    postDiv.className = 'relative aspect-square bg-neutral-800 rounded-lg overflow-hidden cursor-pointer hover:opacity-80 transition-opacity';
    postDiv.setAttribute('data-post-index', index);

    postDiv.innerHTML = `
      <img 
        src="${post.imageUrl}" 
        alt="${post.caption || (window.t ? t('saved.alt') : 'Saved Instagram post')}"
        class="w-full h-full object-cover"
        loading="lazy"
      />
      <div class="absolute inset-0 bg-black bg-opacity-0 hover:bg-opacity-20 transition-all duration-200 flex items-center justify-center">
        <div class="opacity-0 hover:opacity-100 transition-opacity duration-200">
          <i data-lucide="heart" class="w-6 h-6 text-white"></i>
        </div>
      </div>
      <div class="absolute bottom-2 right-2">
        <button class="remove-saved-btn bg-red-500 hover:bg-red-600 text-white rounded-full p-1 opacity-0 hover:opacity-100 transition-opacity" title="${window.t ? t('saved.remove') : 'Remove from saved'}">
          <i data-lucide="x" class="w-3 h-3"></i>
        </button>
      </div>
    `;

    // Add click event to open in fullscreen
    postDiv.addEventListener('click', (e) => {
      if (!e.target.closest('.remove-saved-btn')) {
        this.openSavedPostInFullscreen(post, index);
      }
    });

    // Add remove button event
    const removeBtn = postDiv.querySelector('.remove-saved-btn');
    if (removeBtn) {
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.removePostFromServer(post.id);
      });
    }

    return postDiv;
  }

  /**
   * Open saved post in fullscreen modal
   */
  openSavedPostInFullscreen(post, index) {
    // Convert saved posts to the format expected by fullscreen modal
    const convertedImages = this.savedPosts.map(savedPost => ({
      src: savedPost.imageUrl,
      caption: savedPost.caption || 'Saved Instagram post',
      isBase64: false
    }));

    // Wait for frontendScraper to be available
    const waitForScraper = (attempts = 0) => {
      if (window.frontendScraper && typeof window.frontendScraper.showFullscreenModal === 'function') {
        // Use the same fullscreen logic as other posts
        const originalImages = window.frontendScraper.allImages || [];
        const originalIndex = window.frontendScraper.currentImageIndex || 0;

        window.frontendScraper.allImages = convertedImages;
        window.frontendScraper.currentImageIndex = index;
        window.frontendScraper.showFullscreenModal(index);

        // Restore original images when modal closes
        const modal = document.getElementById('fullscreenModal');
        const closeHandler = () => {
          window.frontendScraper.allImages = originalImages;
          window.frontendScraper.currentImageIndex = originalIndex;
          modal.removeEventListener('click', closeHandler);
          document.removeEventListener('keydown', keyHandler);
        };

        const keyHandler = (e) => {
          if (e.key === 'Escape') {
            closeHandler();
          }
        };

        setTimeout(() => {
          const closeBtn = document.getElementById('closeModal');
          if (closeBtn) {
            closeBtn.addEventListener('click', closeHandler, { once: true });
          }
          document.addEventListener('keydown', keyHandler);
        }, 100);
      } else if (attempts < 10) {
        // Retry with exponential backoff (200ms, 400ms, 800ms, etc. up to 5000ms)
        const delay = Math.min(200 * Math.pow(2, attempts), 5000);
        setTimeout(() => waitForScraper(attempts + 1), delay);
      } else {
        console.error('FrontendScraper not available or showFullscreenModal method missing after 10 attempts');
        // Fallback: open image in new tab
        window.open(post.imageUrl, '_blank');
      }
    };

    waitForScraper();
  }

  /**
   * Update cache timestamp
   */
  updateCache() {
    this.cacheTimestamp = Date.now();
    // Also cache to localStorage for faster subsequent loads
    try {
      localStorage.setItem('savedPostsCache', JSON.stringify({
        posts: this.savedPosts,
        timestamp: this.cacheTimestamp
      }));
    } catch (error) {
      console.warn('Failed to cache saved posts to localStorage:', error);
    }
  }

  /**
   * Check if cache is valid
   */
  isCacheValid() {
    if (!this.cacheTimestamp || !this.savedPosts.length) {
      return false;
    }
    
    const now = Date.now();
    return (now - this.cacheTimestamp) < this.cacheExpiry;
  }

  /**
   * Load cached data from localStorage
   */
  loadFromCache() {
    try {
      const cached = localStorage.getItem('savedPostsCache');
      if (cached) {
        const data = JSON.parse(cached);
        const now = Date.now();
        
        if (data.timestamp && (now - data.timestamp) < this.cacheExpiry) {
          this.savedPosts = data.posts || [];
          this.cacheTimestamp = data.timestamp;
          this.renderSavedPosts();
          return true;
        }
      }
    } catch (error) {
      console.warn('Failed to load saved posts from cache:', error);
    }
    return false;
  }

  /**
   * Clear all saved posts
   */
  clearAllSaved() {
    this.savedPosts = [];
    this.cacheTimestamp = null;
    localStorage.removeItem('savedPostsCache');
    this.renderSavedPosts();
  }
}

// Export to global scope
window.SavedPostsManager = SavedPostsManager;