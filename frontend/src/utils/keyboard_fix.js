(function initializeKeyboardViewportFix() {
	// Guard for multiple inclusions
	if (window.__keyboardViewportFixInitialized) return;
	window.__keyboardViewportFixInitialized = true;

	const rootElement = document.documentElement;
	const CLOSE_THRESHOLD_PX = 4;
	let lastMeasuredHeight = 0;
	let stabilizeRafId = null;
	let appRootCached = null;
	let iosKeyboardOpen = false;

	function getAppRoot() {
		if (!appRootCached) {
			try { appRootCached = document.getElementById('appRoot'); } catch (_) { appRootCached = null; }
		}
		return appRootCached;
	}

	function isIOS() {
		const ua = navigator.userAgent || '';
		const platform = navigator.platform || '';
		const isIPhoneIPadIPod = /iPhone|iPad|iPod/i.test(ua);
		const isIPadOS13Plus = platform === 'MacIntel' && navigator.maxTouchPoints > 1;
		return isIPhoneIPadIPod || isIPadOS13Plus;
	}

	function getVisualViewport() {
		try { return window.visualViewport || null; } catch (_) { return null; }
	}

	function measureViewportHeight() {
		const vv = getVisualViewport();
		return vv ? vv.height : window.innerHeight;
	}

	function updateViewportCssVars() {
		const visualViewport = getVisualViewport();
		const currentHeight = measureViewportHeight();
		lastMeasuredHeight = currentHeight;
		rootElement.style.setProperty('--app-height', `${currentHeight}px`);

		// Compute keyboard offset cross‑platform
		let keyboardOffsetPx = 0;
		if (visualViewport) {
			// When keyboard shows, vv.height shrinks (both iOS Safari, Android Chrome)
			const delta = Math.max(0, window.innerHeight - visualViewport.height);
			keyboardOffsetPx = delta > 0 ? -delta : 0;
		} else {
			// Fallback heuristic: compare against available screen height
			const delta = Math.max(0, window.innerHeight - document.documentElement.clientHeight);
			keyboardOffsetPx = delta > 0 ? -delta : 0;
		}
		rootElement.style.setProperty('--bottom-offset', `${keyboardOffsetPx}px`);

		// Neutralize visualViewport.offsetTop impact on layout
		let topOffsetPx = 0;
		let keyboardLikelyOpen = false;
		if (visualViewport) {
			const heightDelta = Math.max(0, window.innerHeight - visualViewport.height);
			keyboardLikelyOpen = heightDelta > CLOSE_THRESHOLD_PX;
			const keyboardClosed = !keyboardLikelyOpen;
			topOffsetPx = keyboardClosed ? 0 : -visualViewport.offsetTop;
		} else {
			topOffsetPx = 0;
		}
		rootElement.style.setProperty('--top-offset', `${topOffsetPx}px`);
		const appRoot = getAppRoot();
		if (appRoot) {
			appRoot.style.transform = `translateY(${topOffsetPx}px)`;
		}

		// iOS-specific: detect transition open -> closed and hard reset offsets
		if (isIOS()) {
			if (!iosKeyboardOpen && keyboardLikelyOpen) {
				iosKeyboardOpen = true;
			}
			if (iosKeyboardOpen && !keyboardLikelyOpen) {
				iosKeyboardOpen = false;
				onIOSKeyboardClosed();
			}
		}
	}

	function onIOSKeyboardClosed() {
		rootElement.style.setProperty('--bottom-offset', '0px');
		rootElement.style.setProperty('--top-offset', '0px');
		const appRoot = getAppRoot();
		if (appRoot) {
			appRoot.style.transform = 'translateY(0px)';
		}
		// Re-validate after a short delay to overcome Safari animations
		setTimeout(updateViewportCssVars, 0);
		setTimeout(updateViewportCssVars, 250);
		setTimeout(updateViewportCssVars, 600);
	}

	function stabilizeViewportFor(durationMs) {
		const start = performance.now();
		let stableFrames = 0;
		const tick = () => {
			const current = measureViewportHeight();
			if (current !== lastMeasuredHeight) {
				updateViewportCssVars();
				stableFrames = 0;
			} else {
				stableFrames++;
			}
			if (stableFrames < 3 && (performance.now() - start) < durationMs) {
				stabilizeRafId = requestAnimationFrame(tick);
			} else {
				stabilizeRafId = null;
			}
		};
		if (!stabilizeRafId) stabilizeRafId = requestAnimationFrame(tick);
	}

	function onWindowResize() {
		updateViewportCssVars();
		stabilizeViewportFor(800);
	}

	function onOrientationChange() {
		setTimeout(updateViewportCssVars, 0);
		setTimeout(updateViewportCssVars, 250);
		setTimeout(updateViewportCssVars, 600);
	}

	function onFocusIn() {
		updateViewportCssVars();
		stabilizeViewportFor(1000);
	}

	function onFocusOut() {
		setTimeout(updateViewportCssVars, 0);
		setTimeout(updateViewportCssVars, 200);
		setTimeout(updateViewportCssVars, 500);
		setTimeout(updateViewportCssVars, 900);
	}

	// Initial run after DOM ready
	const init = () => {
		updateViewportCssVars();
		window.addEventListener('resize', onWindowResize);
		window.addEventListener('orientationchange', onOrientationChange);
		if (getVisualViewport()) {
			try {
				window.visualViewport.addEventListener('resize', onWindowResize);
				window.visualViewport.addEventListener('scroll', updateViewportCssVars);
			} catch (_) {}
		}
		document.addEventListener('focusin', onFocusIn, true);
		document.addEventListener('focusout', onFocusOut, true);
	};

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init, { once: true });
	} else {
		init();
	}
})();


