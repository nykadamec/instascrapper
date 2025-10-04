/**
 * ModalManager - Manages fullscreen modal and gallery functionality
 * Handles image display, navigation, sharing, downloading, and saving
 */
class ModalManager {
    constructor() {
        const bind = () => {
            // Modal elements
            this.fullscreenModal = document.getElementById('fullscreenModal');
            this.closeModal = document.getElementById('closeModal');
            this.modalImage = document.getElementById('modalImage');
            this.modalCaption = document.getElementById('modalCaption');
            this.modalCounter = document.getElementById('modalCounter');
            this.imageContainer = document.getElementById('imageContainer');

            if (this.imageContainer) {
                try { this.imageContainer.classList.add('image-container-animated'); } catch (_) {}
            }

            // Navigation elements
            this.prevImage = document.getElementById('prevImage');
            this.nextImage = document.getElementById('nextImage');

            // Action buttons
            this.shareImage = document.getElementById('shareImage');
            this.saveImageModal = document.getElementById('saveImageModal');
            this.downloadImage = document.getElementById('downloadImage');

            // State management
            this.allImages = [];
            this.currentImageIndex = 0;

            // Touch/swipe handling
            this.touchStartX = 0;
            this.touchStartY = 0;
            this.touchEndX = 0;
            this.touchEndY = 0;
            this.minSwipeDistance = 20;
            this.transitionDuration = 0.15; // seconds
            this.isTransitioning = false;
            this.lastWheelTs = 0;
            this.gestureStartTime = 0; // timestamp (ms)
            this.velocityThreshold = 0.4; // px/ms (~400 px/s)

            // Focus trap state
            this.previouslyFocusedElement = null;
            this.focusTrapHandler = null;

            // Event handler callbacks - will be set by parent class
            this.onImageSave = null;
            this.onImageShare = null;
            this.onImageDownload = null;
        };

        if (window.templatesReady) {
            bind();
        } else if (window.templatesReadyPromise instanceof Promise) {
            window.templatesReadyPromise.then(() => bind());
        } else {
            bind();
        }
    }

    /**
     * Initialize the modal manager
     */
    init() {
        const run = () => this.initializeEventListeners();
        if (window.templatesReady) { run(); } else if (window.templatesReadyPromise instanceof Promise) { window.templatesReadyPromise.then(() => run()); } else { run(); }
    }

    /**
     * Initialize all event listeners for modal functionality
     */
    initializeEventListeners() {
        if (!this.fullscreenModal) {
            console.warn('Fullscreen modal not found in DOM');
            return;
        }

        // Close modal on button click
        this.closeModal?.addEventListener('click', () => this.hideModal());

        // Navigation buttons
        this.prevImage?.addEventListener('click', () => this.showPreviousImage());
        this.nextImage?.addEventListener('click', () => this.showNextImage());

        // Action buttons - use callbacks if available
        this.shareImage?.addEventListener('click', () => {
            if (this.onImageShare) {
                this.onImageShare(this.getCurrentImageData());
            } else {
                this.shareCurrentImage();
            }
        });

        this.saveImageModal?.addEventListener('click', () => {
            if (this.onImageSave) {
                this.onImageSave(this.getCurrentImageData());
            } else {
                this.saveCurrentImage();
            }
        });

        this.downloadImage?.addEventListener('click', () => {
            if (this.onImageDownload) {
                this.onImageDownload(this.getCurrentImageData());
            } else {
                this.downloadCurrentImage();
            }
        });

        // Close modal on background click
        this.fullscreenModal.addEventListener('click', (e) => {
            if (e.target === this.fullscreenModal) {
                this.hideModal();
            }
        });

        // Keyboard navigation
        document.addEventListener('keydown', (e) => {
            if (!this.fullscreenModal.classList.contains('hidden')) {
                this.handleKeyboardNavigation(e);
            }
        });

        // Touch events for swipe gestures
        if (this.imageContainer) {
            // Use passive: false to allow preventDefault for iOS Safari compatibility
            this.imageContainer.addEventListener('touchstart', (e) => this.handleTouchStart(e), { passive: false });
            this.imageContainer.addEventListener('touchend', (e) => this.handleTouchEnd(e), { passive: false });

            // Mouse events for desktop swipe simulation
            this.imageContainer.addEventListener('mousedown', (e) => this.handleMouseDown(e));
            this.imageContainer.addEventListener('mouseup', (e) => this.handleMouseUp(e));

            // Pointer events (unify touch/mouse on modern browsers)
            this.imageContainer.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
            this.imageContainer.addEventListener('pointerup', (e) => this.handlePointerUp(e));

            // Trackpad / wheel horizontal navigation (debounced)
            this.imageContainer.addEventListener('wheel', (e) => this.handleWheel(e), { passive: true });
        }
    }

    /**
     * Handle keyboard navigation in modal
     */
    handleKeyboardNavigation(e) {
        switch (e.key) {
            case 'Escape':
                this.hideModal();
                break;
            case 'ArrowLeft':
                this.showPreviousImage();
                break;
            case 'ArrowRight':
                this.showNextImage();
                break;
            case 'KeyS':
            case 's':
                this.shareCurrentImage();
                break;
            case 'KeyD':
            case 'd':
                this.downloadCurrentImage();
                break;
        }
    }

    /**
     * Show fullscreen modal with specific image index
     */
    showModal(index, images = null) {
        console.log(`ModalManager.showModal called with index: ${index}`);

        // Update images array if provided
        if (images) {
            this.allImages = images;
            console.log(`ModalManager: Updated images array with ${images.length} images`);
        }

        if (!this.allImages || this.allImages.length === 0) {
            console.error('ModalManager: No images available for modal');
            return;
        }

        if (index < 0 || index >= this.allImages.length) {
            console.error(`ModalManager: Invalid image index: ${index}. Available images: ${this.allImages.length}`);
            return;
        }

        console.log(`ModalManager: Opening modal for image ${index + 1}/${this.allImages.length}`);
        console.log(`ModalManager: First image src: ${this.allImages[0]?.src}`);
        console.log(`ModalManager: First image caption: ${this.allImages[0]?.caption}`);

        // Set current image index
        this.currentImageIndex = index;

        // Show modal
        this.fullscreenModal.classList.remove('hidden');

        // Update modal content
        this.updateModalContent();

        // Add modal animation
        if (window.Motion) {
            Motion.animate(this.fullscreenModal, { opacity: [0, 1] }, { duration: this.transitionDuration });
        }

        // Initialize Lucide icons for modal buttons
        if (window.lucide && window.lucide.createIcons) {
            window.lucide.createIcons();
        }

        // Prevent body scroll
        document.body.style.overflow = 'hidden';
        document.body.style.position = 'fixed';
        document.body.style.width = '100%';
        document.documentElement.style.overflow = 'hidden';
        this.enableFocusTrap();

        console.log(`ModalManager: Modal opened successfully for image ${index + 1}/${this.allImages.length}`);

        // Gestures onboarding bubbles removed; inline tips handle guidance
    }

    /**
     * Hide fullscreen modal
     */
    hideModal() {
        console.log('hideModal called');

        // Animate modal out
        if (window.Motion) {
            Motion.animate(this.fullscreenModal, { opacity: 0 }, { duration: this.transitionDuration })
                .then(() => {
                    this.fullscreenModal.classList.add('hidden');
                    this.resetModalState();
                });
        } else {
            this.fullscreenModal.classList.add('hidden');
            this.resetModalState();
        }
    }

    /**
     * Reset modal state after closing
     */
    resetModalState() {
        // Reset modal image state
        if (this.modalImage) {
            this.modalImage.classList.remove('image-loading', 'image-loaded');
        }

        // Restore body scroll
        document.body.style.overflow = '';
        document.body.style.position = '';
        document.body.style.width = '';
        document.documentElement.style.overflow = '';
        this.disableFocusTrap();

        console.log('Modal closed and state reset');
    }

    /**
     * Update modal content with current image
     */
    updateModalContent() {
        if (this.allImages.length === 0 || this.currentImageIndex < 0 || this.currentImageIndex >= this.allImages.length) {
            return;
        }

        const currentImage = this.allImages[this.currentImageIndex];

        // Add loading state and animation classes to image
        this.modalImage.classList.add('image-loading', 'fullscreen-modal-image');

        // Initialize basic CSS properties for proper display with WebKit optimization
        const isWebKit = /WebKit/.test(navigator.userAgent) && !/Edge/.test(navigator.userAgent) &&
            (/iPhone|iPad|iPod/.test(navigator.userAgent) || /Safari/.test(navigator.userAgent));

        this.modalImage.style.zIndex = '1';
        if (isWebKit) {
            this.modalImage.style.transform = 'translate3d(0, 0, 0)';
            this.modalImage.style.webkitTransform = 'translate3d(0, 0, 0)';
        } else {
            this.modalImage.style.transform = 'translateX(0px)';
        }

        // Check image source type - base64 or URL
        if (currentImage.src.startsWith('data:')) {
            this.handleBase64Image(currentImage);
        } else {
            this.handleUrlImage(currentImage);
        }

        // Update counter
        if (this.modalCounter) {
            this.modalCounter.textContent = `${this.currentImageIndex + 1} / ${this.allImages.length}`;
        }

        // Update navigation button visibility
        this.updateNavigationButtons();

        // Update save button state
        this.updateSaveButtonState();

        console.log(`Modal content updated: Image ${this.currentImageIndex + 1}/${this.allImages.length}`);
    }

    /**
     * Handle base64 image display
     */
    handleBase64Image(currentImage) {
        // For base64 images, display immediately without preloading
        // Set image source - prioritize publicPath, then base64, then URL
        if (currentImage.publicPath) {
            this.modalImage.src = currentImage.publicPath;
        } else if (currentImage.src && currentImage.src.startsWith('data:')) {
            this.modalImage.src = currentImage.src;
        } else {
            this.modalImage.src = currentImage.src;
        }
        this.modalImage.alt = currentImage.caption || (window.t ? t('modal.instagramImage') : 'Instagram Image');

        // Remove loading state immediately
        requestAnimationFrame(() => {
            this.modalImage.classList.remove('image-loading');
            this.modalImage.classList.add('image-loaded');
        });

        // Calculate image info for base64 immediately
        const tempImage = new Image();
        tempImage.onload = () => {
            const width = tempImage.naturalWidth;
            const height = tempImage.naturalHeight;
            const aspectRatio = (width / height).toFixed(2);

            // Calculate file size for base64 images
            const base64Length = currentImage.src.split(',')[1]?.length || 0;
            const sizeBytes = Math.round((base64Length * 3) / 4);
            const sizeMB = (sizeBytes / (1024 * 1024)).toFixed(1);
            const sizeInfo = ` • ${sizeMB} MB`;

            if (this.modalCaption) {
                this.modalCaption.textContent = `${width} × ${height}px • ${aspectRatio}:1${sizeInfo}`;
            }
        };
        tempImage.src = currentImage.src;

        // Set temporary caption for base64
        if (this.modalCaption) {
            this.modalCaption.textContent = (window.t ? t('modal.base64') : 'Base64 Image');
        }
    }

    /**
     * Handle URL image display with preloading
     */
    handleUrlImage(currentImage) {
        // For URL images, use preloading for smoother transitions
        const newImage = new Image();
        newImage.onload = () => {
            // Update main image src when new image is fully loaded
            // Set image source - prioritize publicPath, then base64, then URL
            if (currentImage.publicPath) {
                this.modalImage.src = currentImage.publicPath;
            } else if (currentImage.src && currentImage.src.startsWith('data:')) {
                this.modalImage.src = currentImage.src;
            } else {
                this.modalImage.src = currentImage.src;
            }
            this.modalImage.alt = currentImage.caption || (window.t ? t('modal.instagramImage') : 'Instagram Image');

            // Remove loading state and add loaded state with delay for smooth transition
            requestAnimationFrame(() => {
                this.modalImage.classList.remove('image-loading');
                this.modalImage.classList.add('image-loaded');

                // Preload adjacent images for better performance
                this.preloadAdjacentImages();
            });

            // Update image info with resolution
            const width = newImage.naturalWidth;
            const height = newImage.naturalHeight;
            const aspectRatio = (width / height).toFixed(2);

            if (this.modalCaption) {
                this.modalCaption.textContent = `${width} × ${height}px • ${aspectRatio}:1`;
            }
        };

        // Start preloading the image - prioritize publicPath, then base64, then URL
        if (currentImage.publicPath) {
            newImage.src = currentImage.publicPath;
        } else if (currentImage.src && currentImage.src.startsWith('data:')) {
            newImage.src = currentImage.src;
        } else {
            newImage.src = currentImage.src;
        }

        // Fallback caption while image loads
        if (this.modalCaption) {
            this.modalCaption.textContent = (window.t ? t('modal.loadingInfo') : 'Loading image info...');
        }
    }

    /**
     * Update navigation button visibility
     */
    updateNavigationButtons() {
        if (this.prevImage) {
            this.prevImage.style.display = this.currentImageIndex > 0 ? 'flex' : 'none';
        }
        if (this.nextImage) {
            this.nextImage.style.display = this.currentImageIndex < this.allImages.length - 1 ? 'flex' : 'none';
        }
    }

    /**
     * Preload adjacent images for better performance
     */
    preloadAdjacentImages() {
        // Preload next 2 images
        if (this.currentImageIndex < this.allImages.length - 1) {
            const n1 = new Image();
            n1.src = this.allImages[this.currentImageIndex + 1].src;
        }
        if (this.currentImageIndex < this.allImages.length - 2) {
            const n2 = new Image();
            n2.src = this.allImages[this.currentImageIndex + 2].src;
        }

        // Preload previous 2 images
        if (this.currentImageIndex > 0) {
            const p1 = new Image();
            p1.src = this.allImages[this.currentImageIndex - 1].src;
        }
        if (this.currentImageIndex > 1) {
            const p2 = new Image();
            p2.src = this.allImages[this.currentImageIndex - 2].src;
        }
    }

    /**
     * Show previous image with animation
     */
    showPreviousImage() {
        if (this.currentImageIndex > 0) {
            const newIndex = this.currentImageIndex - 1;
            this.animateImageTransition('left', newIndex, () => {
                // Animation complete callback
            });
        }
    }

    /**
     * Show next image with animation
     */
    showNextImage() {
        if (this.currentImageIndex < this.allImages.length - 1) {
            const newIndex = this.currentImageIndex + 1;
            this.animateImageTransition('right', newIndex, () => {
                // Animation complete callback
            });
        }
    }

    /**
     * Animate image transition using imageContainer
     */
    animateImageTransition(direction, newIndex, callback) {
        if (!this.modalImage || !this.imageContainer) return;

        if (this.isTransitioning) return; // prevent overlap; duration is short
        this.isTransitioning = true;

        // WebKit detection for better compatibility
        const isWebKit = /WebKit/.test(navigator.userAgent);
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
        const isSafari = /Safari/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent);
        const isIOSSafari = isIOS && isSafari;

        if (window.Motion) {
            // Get new image data using the new index
            const currentImage = this.allImages[newIndex];

            if (currentImage) {
                // Prepare new image source
                let newImageSrc;
                if (currentImage.publicPath) {
                    newImageSrc = currentImage.publicPath;
                } else if (currentImage.src && currentImage.src.startsWith('data:')) {
                    newImageSrc = currentImage.src;
                } else {
                    newImageSrc = currentImage.src;
                }

                // Apply WebKit optimizations to imageContainer
                if (isWebKit) {
                    this.imageContainer.style.webkitTransform = 'translate3d(0, 0, 0)';
                    this.imageContainer.style.webkitBackfaceVisibility = 'hidden';
                    this.imageContainer.style.transform = 'translate3d(0, 0, 0)';
                    this.imageContainer.style.backfaceVisibility = 'hidden';
                    this.imageContainer.style.willChange = 'transform';
                }

                // Create a temporary image to preload
                const tempImg = document.createElement('img');

                // Wait for image to load, then animate
                tempImg.onload = () => {
                    requestAnimationFrame(() => {
                        requestAnimationFrame(() => {
                            // Animate imageContainer out based on direction
                            // For 'right' (next image): slide current image to left (-100%)
                            // For 'left' (previous image): slide current image to right (100%)
                            const currentTransform = direction === 'right' ? '-100%' : '100%';

                            // Use consistent transforms based on WebKit optimization
                            const currentAnimTransform = isWebKit ? `translate3d(${currentTransform}, 0, 0)` : `translateX(${currentTransform})`;

                            // Animate imageContainer using Motion.js
                            Motion.animate(this.imageContainer, { transform: currentAnimTransform }, { duration: this.transitionDuration, easing: 'ease-out' })
                                .then(() => {
                                    // Update the current index after animation completes
                                    this.currentImageIndex = newIndex;

                                    // Replace the current image with the new one
                                    this.modalImage.src = newImageSrc;
                                    this.modalImage.alt = currentImage.caption || 'Instagram Image';

                                    // Reset imageContainer transform from opposite side
                                    // For 'right' (next image): new image comes from right (100%)
                                    // For 'left' (previous image): new image comes from left (-100%)
                                    const resetTransform = direction === 'right' ? '100%' : '-100%';
                                    const resetAnimTransform = isWebKit ? `translate3d(${resetTransform}, 0, 0)` : `translateX(${resetTransform})`;

                                    if (isWebKit) {
                                        this.imageContainer.style.transform = resetAnimTransform;
                                        this.imageContainer.style.webkitTransform = resetAnimTransform;
                                    } else {
                                        this.imageContainer.style.transform = resetAnimTransform;
                                    }

                                    // Animate back to center
                                    const centerTransform = isWebKit ? 'translate3d(0, 0, 0)' : 'translateX(0)';

                                    Motion.animate(this.imageContainer, { transform: centerTransform }, { duration: this.transitionDuration, easing: 'ease-out' })
                                        .then(() => {
                                            // Update counter and navigation
                                            if (this.modalCounter) {
                                                this.modalCounter.textContent = `${this.currentImageIndex + 1} / ${this.allImages.length}`;
                                            }
                                            this.updateNavigationButtons();
                                            this.isTransitioning = false;
                                        });
                                });
                        });
                    });
                };

                // Handle error case
                tempImg.onerror = () => {
                    // Update the current index
                    this.currentImageIndex = newIndex;

                    // Update the image source directly without animation
                    this.modalImage.src = newImageSrc;
                    this.modalImage.alt = currentImage.caption || 'Instagram Image';

                    // Update counter and navigation
                    if (this.modalCounter) {
                        this.modalCounter.textContent = `${this.currentImageIndex + 1} / ${this.allImages.length}`;
                    }
                    this.updateNavigationButtons();
                    this.isTransitioning = false;
                };

                // Start loading the image
                tempImg.src = newImageSrc;
            }
        } else {
            this.isTransitioning = false;
            callback();
        }
    }



    /**
     * Handle touch start for swipe gestures
     */
    handleTouchStart(e) {
        // Prevent default to avoid iOS Safari issues
        e.preventDefault();
        // Use clientX for better iOS Safari compatibility
        this.touchStartX = e.changedTouches[0].clientX;
        this.touchStartY = e.changedTouches[0].clientY;
        this.gestureStartTime = Date.now();
    }

    /**
     * Handle touch end for swipe gestures
     */
    handleTouchEnd(e) {
        // Prevent default to avoid iOS Safari issues
        e.preventDefault();
        // Use clientX for better iOS Safari compatibility
        this.touchEndX = e.changedTouches[0].clientX;
        this.touchEndY = e.changedTouches[0].clientY;
        this.handleSwipeGesture();
    }

    /**
     * Handle mouse down for desktop swipe simulation
     */
    handleMouseDown(e) {
        this.touchStartX = e.screenX;
        this.touchStartY = e.screenY;
        this.gestureStartTime = Date.now();
    }

    /**
     * Handle mouse up for desktop swipe simulation
     */
    handleMouseUp(e) {
        this.touchEndX = e.screenX;
        this.touchEndY = e.screenY;
        this.handleSwipeGesture();
    }

    // Pointer handlers
    handlePointerDown(e) {
        this.touchStartX = e.clientX;
        this.touchStartY = e.clientY;
        this.gestureStartTime = Date.now();
    }

    handlePointerUp(e) {
        this.touchEndX = e.clientX;
        this.touchEndY = e.clientY;
        this.handleSwipeGesture();
    }

    handleWheel(e) {
        const now = Date.now();
        if (now - this.lastWheelTs < 120) return; // debounce
        const dx = e.deltaX;
        const dy = e.deltaY;
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) {
            this.lastWheelTs = now;
            if (dx > 0) {
                this.showNextImage();
            } else {
                this.showPreviousImage();
            }
        }
    }

    /**
     * Process swipe gesture
     */
    handleSwipeGesture() {
        const deltaX = this.touchEndX - this.touchStartX;
        const deltaY = this.touchEndY - this.touchStartY;
        const dt = Math.max(1, Date.now() - (this.gestureStartTime || Date.now())); // ms
        const vX = Math.abs(deltaX) / dt; // px/ms
        const vY = Math.abs(deltaY) / dt; // px/ms

        // Horizontal swipe (prev/next)
        if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > this.minSwipeDistance && vX >= this.velocityThreshold) {
            // Unified swipe behavior for all browsers
            if (deltaX > 0) {
                // Swipe right - show previous image
                this.showPreviousImage();
            } else {
                // Swipe left - show next image
                this.showNextImage();
            }
            return;
        }

        // Vertical swipe up to close
        if (Math.abs(deltaY) > Math.abs(deltaX) && Math.abs(deltaY) > this.minSwipeDistance && vY >= this.velocityThreshold) {
            if (deltaY < 0) {
                // Swipe up - close modal
                this.hideModal();
            }
        }
    }

    // ============================================
    // Focus Trap
    // ============================================
    enableFocusTrap() {
        if (!this.fullscreenModal) return;
        this.previouslyFocusedElement = document.activeElement;

        // ARIA attributes
        this.fullscreenModal.setAttribute('role', 'dialog');
        this.fullscreenModal.setAttribute('aria-modal', 'true');
        this.fullscreenModal.setAttribute('tabindex', '-1');

        // Focus first focusable element
        const focusables = this.getFocusableElements();
        if (focusables.length > 0) {
            focusables[0].focus();
        } else {
            this.fullscreenModal.focus();
        }

        // Keydown handler for Tab navigation
        this.focusTrapHandler = (e) => {
            if (e.key !== 'Tab') return;
            const items = this.getFocusableElements();
            if (items.length === 0) return;
            const first = items[0];
            const last = items[items.length - 1];
            const active = document.activeElement;
            if (e.shiftKey) {
                // Shift+Tab on first -> wrap to last
                if (active === first || !this.fullscreenModal.contains(active)) {
                    e.preventDefault();
                    last.focus();
                }
            } else {
                // Tab on last -> wrap to first
                if (active === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        };
        this.fullscreenModal.addEventListener('keydown', this.focusTrapHandler);
    }

    disableFocusTrap() {
        if (!this.fullscreenModal) return;
        if (this.focusTrapHandler) {
            this.fullscreenModal.removeEventListener('keydown', this.focusTrapHandler);
            this.focusTrapHandler = null;
        }
        // Restore focus
        if (this.previouslyFocusedElement && typeof this.previouslyFocusedElement.focus === 'function') {
            try { this.previouslyFocusedElement.focus(); } catch (_) {}
        }
        this.previouslyFocusedElement = null;
    }

    getFocusableElements() {
        if (!this.fullscreenModal) return [];
        const selectors = [
            'a[href]',
            'area[href]',
            'input:not([disabled])',
            'select:not([disabled])',
            'textarea:not([disabled])',
            'button:not([disabled])',
            'iframe',
            '[tabindex]:not([tabindex="-1"])',
            '[contenteditable="true"]'
        ];
        const nodes = Array.from(this.fullscreenModal.querySelectorAll(selectors.join(',')));
        return nodes.filter(el => el.offsetParent !== null || el === this.fullscreenModal);
    }

    /**
     * Share current image
     */
    async shareCurrentImage() {
        const currentImage = this.allImages[this.currentImageIndex];
        if (!currentImage) return;

        try {
            // Improved iOS Safari detection
            const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
            const isSafari = /Safari/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent);
            const isIOSSafari = isIOS && isSafari;
            const isAndroid = /Android/.test(navigator.userAgent);

            // Check for Web Share API support
            const hasWebShare = 'share' in navigator;

            if (hasWebShare) {
                const shareDataBase = {
                    title: (window.t ? t('modal.share.title') : 'Save Photo to Gallery'),
                    text: (window.t ? t('modal.share.text') : 'Instagram image - save to your photo gallery')
                };

                // Try to prepare a File for sharing; if not possible, fall back to URL.
                let preparedFile = null;
                try {
                    let blob;
                    let filename;

                    if (currentImage.src.startsWith('data:')) {
                        blob = await this.dataURLToBlob(currentImage.src);
                        const format = currentImage.src.match(/data:image\/([^;]+)/);
                        filename = `instagram-image-${this.currentImageIndex + 1}.${format ? format[1] : 'jpg'}`;
                    } else {
                        const resp = await fetch(currentImage.src, { mode: 'cors' });
                        blob = await resp.blob();
                        const extMatch = blob.type && blob.type.startsWith('image/') ? blob.type.split('/')[1] : 'jpg';
                        filename = `instagram-image-${this.currentImageIndex + 1}.${extMatch}`;
                    }

                    preparedFile = new File([blob], filename, { type: blob.type || 'image/jpeg' });
                } catch (_) {
                    preparedFile = null;
                }

                try {
                    if (preparedFile && navigator.canShare && navigator.canShare({ files: [preparedFile] })) {
                        await navigator.share({...shareDataBase, files: [preparedFile] });
                        this.showToast(window.t ? t('modal.share.done') : 'Share completed - save to photo gallery!', 'success');
                    } else {
                        await navigator.share({...shareDataBase, url: currentImage.src });
                        this.showToast(window.t ? t('modal.share.doneFallback') : 'Share completed.', 'success');
                    }
                } catch (shareError) {
                    if (shareError && shareError.name === 'AbortError') {
                        console.log('Share cancelled by user');
                        return;
                    }
                    console.error(`Share failed: ${shareError.message}`);
                    this.showTemporaryMessage(window.t ? t('modal.share.manual') : 'Sharing is not supported in this browser');
                }

            } else {
                // Fallback for devices without Web Share API
                this.showToast(window.t ? t('modal.share.manual') : 'Sharing is not supported in this browser', 'info');
                console.log('Web Share API not available - showing manual instruction');
            }

        } catch (error) {
            if (error.name === 'AbortError') {
                // User cancelled the share - this is normal
                console.log('Share cancelled by user');
                return;
            }

            console.error(`Share failed: ${error.message}`);
            this.showTemporaryMessage(window.t ? t('modal.share.manual') : 'Sharing is not supported in this browser');
        }
    }

    /**
     * Download current image
     */
    async downloadCurrentImage() {
        const currentImage = this.allImages[this.currentImageIndex];
        if (!currentImage) return;

        try {
            let blob;
            let filename = `instagram-image-${this.currentImageIndex + 1}.jpg`;

            if (currentImage.src.startsWith('data:')) {
                // Convert base64 to blob
                blob = await this.dataURLToBlob(currentImage.src);
                const format = currentImage.src.match(/data:image\/([^;]+)/);
                filename = `instagram-image-${this.currentImageIndex + 1}.${format ? format[1] : 'jpg'}`;
            } else {
                // Fetch the image from URL
                const response = await fetch(currentImage.src);
                blob = await response.blob();
            }

            // Create download link
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            this.showToast(window.t ? t('modal.download.success') : 'Image downloaded successfully!', 'success');
            console.log(`Image downloaded: ${filename}`);
        } catch (error) {
            console.error(`Download failed: ${error.message}`);
            this.showToast(window.t ? t('modal.download.fail') : 'Download failed. Please try again.', 'error');
        }
    }

    /**
     * Save current image to saved posts
     */
    saveCurrentImage() {
        const currentImage = this.allImages[this.currentImageIndex];
        if (!currentImage || !window.savedPostsManager) return;

        // Add saving animation to save button
        const saveButton = this.saveImageModal;
        if (saveButton) {
            saveButton.classList.add('save-button-saving');
        }

        try {
            // Create post data for the current image
            const postId = `modal_post_${this.currentImageIndex}_${Date.now()}`;
            const likes = Math.floor(Math.random() * 10000); // Random likes for demo
            const likesFormatted = likes >= 1000 ? `${(likes / 1000).toFixed(1)}k` : likes.toString();

            const postData = {
                id: postId,
                imageUrl: currentImage.src,
                caption: currentImage.caption || 'Instagram Image',
                likes: likesFormatted
            };

            // Check if already saved
            const existingSaved = window.savedPostsManager.savedPosts.find(p =>
                p.imageUrl === currentImage.src && p.caption === currentImage.caption
            );

            if (existingSaved) {
                this.showToast(window.t ? t('modal.save.already') : 'Post is already saved!', 'info');
                // Remove animation class after delay
                setTimeout(() => {
                    if (saveButton) saveButton.classList.remove('save-button-saving');
                }, 600);
                return;
            }

            // Add to saved posts
            window.savedPostsManager.addPostToServer(postData).then((success) => {
                if (success) {
                    this.showToast(window.t ? t('modal.save.success') : 'Post saved successfully!', 'success');
                    this.updateSaveButtonState();
                } else {
                    this.showToast(window.t ? t('modal.save.already') : 'Post is already saved!', 'info');
                }

                // Remove animation class after delay
                setTimeout(() => {
                    if (saveButton) saveButton.classList.remove('save-button-saving');
                }, 600);
            });

        } catch (error) {
            console.error('Error saving post:', error);
            this.showToast(window.t ? t('modal.save.fail') : 'Failed to save post', 'error');

            // Remove animation class after delay
            setTimeout(() => {
                if (saveButton) saveButton.classList.remove('save-button-saving');
            }, 600);
        }
    }

    /**
     * Update save button state based on whether image is already saved
     */
    updateSaveButtonState() {
        const currentImage = this.allImages[this.currentImageIndex];
        if (!currentImage || !window.savedPostsManager || !this.saveImageModal) return;

        // Check if current image is already saved
        const isSaved = window.savedPostsManager.savedPosts.some(p =>
            p.imageUrl === currentImage.src && p.caption === currentImage.caption
        );

        const saveBtn = this.saveImageModal;
        if (saveBtn) {
            if (isSaved) {
                saveBtn.classList.add('fill-current');
                saveBtn.classList.remove('bg-black', 'bg-opacity-50');
                saveBtn.classList.add('bg-yellow-500', 'hover:bg-yellow-600');
                saveBtn.title = (window.t ? t('modal.save.tooltip.saved') : 'Post already saved');
            } else {
                saveBtn.classList.remove('fill-current');
                saveBtn.classList.remove('bg-yellow-500', 'hover:bg-yellow-600');
                saveBtn.classList.add('bg-black', 'bg-opacity-50');
                saveBtn.title = (window.t ? t('modal.save.tooltip.save') : 'Save post');
            }
        }
    }

    /**
     * Convert data URL to blob
     */
    async dataURLToBlob(dataURL) {
        const response = await fetch(dataURL);
        return response.blob();
    }

    /**
     * Show toast message (delegates to UIManager if available)
     */
    showToast(message, type = 'info') {
        if (window.uiManager && typeof window.uiManager.showToast === 'function') {
            window.uiManager.showToast(message, type);
        } else if (window.frontendScraper && typeof window.frontendScraper.showToast === 'function') {
            window.frontendScraper.showToast(message, type);
        } else {
            console.log(`Toast: ${message} (${type})`);
        }
    }

    /**
     * Show temporary message (delegates to UIManager if available)
     */
    showTemporaryMessage(message) {
        if (window.uiManager && typeof window.uiManager.showTemporaryMessage === 'function') {
            window.uiManager.showTemporaryMessage(message);
        } else {
            this.showToast(message, 'info');
        }
    }

    /**
     * Set images array for modal
     */
    setImages(images) {
        this.allImages = images || [];
        console.log(`ModalManager: Set ${this.allImages.length} images`);
    }

    /**
     * Get current image index
     */
    getCurrentIndex() {
        return this.currentImageIndex;
    }

    /**
     * Get total number of images
     */
    getTotalImages() {
        return this.allImages.length;
    }

    /**
     * Check if modal is currently open
     */
    isOpen() {
        return this.fullscreenModal && !this.fullscreenModal.classList.contains('hidden');
    }

    /**
     * Get current image data for callbacks
     */
    getCurrentImageData() {
        if (this.allImages.length === 0 || this.currentImageIndex < 0 || this.currentImageIndex >= this.allImages.length) {
            return null;
        }
        return {
            ...this.allImages[this.currentImageIndex],
            index: this.currentImageIndex,
            total: this.allImages.length
        };
    }

}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ModalManager;
}