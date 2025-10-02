// UI Toast Manager
// ============================================
// Handles glassmorphism message bubbles

class UIToastManager {
  constructor(elementsManager) {
    this.elementsManager = elementsManager;
    this.activeMessage = null;
  }

  /**
   * Show glassmorphism message bubble
   * @param {string} message - Message to display
   * @param {string} type - Type of message: 'info', 'success', 'error'
   */
  showToast(message, type = 'info') {
    // Remove existing message if any
    this.clearAllToasts();

    // Create glassmorphism bubble
    const bubble = document.createElement('div');
    bubble.className = 'glass-message-bubble fixed top-[140px] inset-x-0 mx-auto z-[9999] px-6 py-2.5 rounded-2xl bg-black border border-white shadow-xl opacity-0 transform -translate-y-4 max-w-[calc(100vw-2rem)] w-fit';

    // Get appropriate styling and icon based on type
    const { bgColor, textColor, iconName, glowColor } = this.getTypeConfig(type);

    bubble.innerHTML = `
      <div class="flex items-center gap-3 ${textColor} relative">
        <div class="relative">
          <i data-lucide="${iconName}" class="w-5 h-5"></i>
          <div class="absolute inset-0 ${glowColor} rounded-full blur-sm opacity-50"></div>
        </div>
        <span class="font-normal text-xs max-w-[280px] sm:max-w-xs md:max-w-sm opacity-90 break-words">${message}</span>
      </div>
    `;

    // Add to body (fixed positioning) - initially hidden
    document.body.appendChild(bubble);

    // Initialize Lucide icons
    if (window.lucide) {
      lucide.createIcons();
    }

    // Store reference
    this.activeMessage = bubble;

    // Animate in with proper centering
    if (window.Motion) {
      Motion.animate(bubble, { opacity: 1, y: 0 }, { duration: 0.5, ease: "easeOut" });
    } else {
      // Fallback animation
      bubble.style.transition = 'all 0.5s ease-out';
      setTimeout(() => {
        bubble.style.opacity = '1';
        bubble.style.transform = 'translateY(0)';
      }, 10);
    }

    // Auto-remove after 4 seconds with fade out
    setTimeout(() => {
      if (bubble && bubble.parentNode) {
        if (window.Motion) {
          Motion.animate(bubble, { opacity: 0, y: -20 }, { duration: 0.4 })
            .then(() => {
              if (bubble.parentNode) {
                bubble.remove();
              }
            });
        } else {
          bubble.style.transition = 'all 0.4s ease-out';
          bubble.style.opacity = '0';
          bubble.style.transform = 'translateY(-20px)';
          setTimeout(() => {
            if (bubble.parentNode) {
              bubble.remove();
            }
          }, 400);
        }
        this.activeMessage = null;
      }
    }, 4000);

    console.log(`Glass message shown: ${type} - ${message}`);
  }

  /**
   * Get configuration for message type
   */
  getTypeConfig(type) {
    switch (type) {
      case 'success':
        return {
          bgColor: 'bg-green-500/20',
          textColor: 'text-green-100',
          iconName: 'check-circle',
          glowColor: 'bg-green-400'
        };
      case 'error':
        return {
          bgColor: 'bg-red-500/20',
          textColor: 'text-red-100',
          iconName: 'alert-circle',
          glowColor: 'bg-red-400'
        };
      case 'info':
      default:
        return {
          bgColor: 'bg-blue-500/20',
          textColor: 'text-blue-100',
          iconName: 'info',
          glowColor: 'bg-blue-400'
        };
    }
  }

  /**
   * Show success toast
   */
  showSuccess(message) {
    this.showToast(message, 'success');
  }

  /**
   * Show error toast
   */
  showError(message) {
    this.showToast(message, 'error');
  }

  /**
   * Show info toast
   */
  showInfo(message) {
    this.showToast(message, 'info');
  }

  /**
   * Clear current message bubble
   */
  clearAllToasts() {
    if (this.activeMessage && this.activeMessage.parentNode) {
      if (window.Motion) {
        Motion.animate(this.activeMessage, { opacity: 0, y: -20 }, { duration: 0.3 })
          .then(() => {
            if (this.activeMessage && this.activeMessage.parentNode) {
              this.activeMessage.remove();
              this.activeMessage = null;
            }
          });
      } else {
        this.activeMessage.style.transition = 'all 0.3s ease-out';
        this.activeMessage.style.opacity = '0';
        this.activeMessage.style.transform = 'translateY(-20px)';
        setTimeout(() => {
          if (this.activeMessage && this.activeMessage.parentNode) {
            this.activeMessage.remove();
            this.activeMessage = null;
          }
        }, 300);
      }
    }

    // Also remove any remaining glass bubbles from body
    const bubbles = document.querySelectorAll('.glass-message-bubble');
    bubbles.forEach(bubble => {
      if (bubble !== this.activeMessage) {
        bubble.remove();
      }
    });
  }
}

// Export for global access
window.UIToastManager = UIToastManager;