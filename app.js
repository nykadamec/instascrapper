const express = require("express");
const path = require("path");
const fs = require("fs");
const https = require("https");
const { execSync } = require("child_process");

// Load environment variables
require('dotenv').config({ path: '.env.local' });

// Configuration and utilities
const logger = require("./backend/src/utils/logger");
const serverUtils = require("./backend/src/utils/serverUtils");
const networkUtils = require("./backend/src/utils/network");
const apifyService = require("./backend/src/services/apifyService");

// Middleware
const { corsMiddleware, globalCorsHeaders } = require("./backend/src/middleware/cors");
const {
  errorHandler,
  notFoundHandler,
  requestIdMiddleware,
} = require("./backend/src/middleware/errorHandler");
const { metricsMiddleware } = require("./backend/src/middleware/metrics");
const { responseErrorTracker, setupGlobalErrorHandlers } = require("./backend/src/middleware/errorTracking");

// Routes
const apiRoutes = require("./backend/src/routes");

/**
 * Kill process running on specified port
 * @param {number} port - Port to check and kill process on
 */
const killProcessOnPort = (port) => {
  try {
    // Check if port is in use
    const checkCommand = process.platform === 'win32'
      ? `netstat -ano | findstr :${port}`
      : `lsof -i :${port} -t`;

    const output = execSync(checkCommand, { encoding: 'utf8', stdio: 'pipe' });

    if (output.trim()) {
      logger.info(`Port ${port} is in use, attempting to kill process...`);

      // Get PID and kill it
      const killCommand = process.platform === 'win32'
        ? `for /f "tokens=5" %a in ('netstat -ano ^| findstr :${port}') do taskkill /F /PID %a`
        : `lsof -ti :${port} | xargs kill -9`;

      execSync(killCommand, { stdio: 'pipe' });
      logger.info(`Successfully killed process on port ${port}`);

      // Wait a bit for port to be freed
      setTimeout(() => {}, 1000);
    }
  } catch (error) {
    // Port is free or command failed - this is OK
    logger.debug(`Port ${port} check/kill result: ${error.message}`);
  }
};

class App {
  constructor() {
    this.app = express();
    this.server = null;
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
    this.setupProcessHandlers();
  }

  /**
   * Setup Express middleware
   */
  setupMiddleware() {
    // Request ID middleware (must be first)
    this.app.use(requestIdMiddleware);

    // Metrics middleware (must be early)
    this.app.use(metricsMiddleware);

    // Error tracking middleware
    this.app.use(responseErrorTracker);

    // Enhanced CORS configuration
    this.app.use(corsMiddleware);

    // JSON parsing middleware
    this.app.use(express.json({ limit: "10mb" }));
    this.app.use(express.urlencoded({ extended: true, limit: "10mb" }));

    // Global CORS headers middleware (as fallback)
    this.app.use(globalCorsHeaders);

    // Cache control middleware for development
    this.app.use((req, res, next) => {
      if (req.url.startsWith('/src/js/') || req.url.startsWith('/src/locales/')) {
        res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.set('Pragma', 'no-cache');
        res.set('Expires', '0');
      }
      next();
    });

    // Request logging middleware
    // NOTE: Only show request logs when CONSOLE_LOG_LEVEL=debug
    this.app.use((req, res, next) => {
      logger.debug("Incoming request", {
        method: req.method,
        url: req.url,
        userAgent: req.headers["user-agent"],
        ip: req.ip,
        requestId: req.requestId,
      });
      next();
    });
  }

  /**
   * Setup application routes
   */
  setupRoutes() {
    // Serve static files from frontend public directory
    this.app.use(express.static(path.join(__dirname, 'frontend', 'public')));

    // Serve JS files from frontend modules directory (legacy support)
    this.app.use("/src/js", express.static(path.join(__dirname, 'frontend', 'src', 'modules')));

    // Serve JS files from new organized structure
    this.app.use("/src/modules", express.static(path.join(__dirname, 'frontend', 'src', 'modules')));

    // Serve specific module files with backward compatibility
    this.app.get('/src/js/modules/:file', (req, res, next) => {
      const file = req.params.file;
      if (file.endsWith('.js')) {
        // Try to find file in organized structure first
        const organizedPaths = [
          path.join(__dirname, 'frontend', 'src', 'modules', 'core', file),
          path.join(__dirname, 'frontend', 'src', 'modules', 'ui', file),
          path.join(__dirname, 'frontend', 'src', 'modules', 'services', file),
          path.join(__dirname, 'frontend', 'src', 'modules', file) // fallback
        ];
        
        for (const filePath of organizedPaths) {
          if (fs.existsSync(filePath)) {
            return res.sendFile(filePath);
          }
        }
      }
      next();
    });

    // Serve utility JS files
    this.app.use("/src/utils", express.static(path.join(__dirname, 'frontend', 'src', 'utils')));

    // Serve locales (i18n) JSON files
    // NOTE: Allows frontend to fetch /src/locales/en.json
    this.app.use("/src/locales", express.static(path.join(__dirname, 'frontend', 'src', 'locales')));

    // Serve HTML templates for frontend
    this.app.use('/src/templates', express.static(path.join(__dirname, 'frontend', 'src', 'templates')));

    // Serve specific JS files with extension
    this.app.get('/src/js/:file', (req, res, next) => {
      const file = req.params.file;
      if (file.endsWith('.js')) {
        res.sendFile(path.join(__dirname, 'frontend', 'src', 'modules', file));
      } else {
        next();
      }
    });

    this.app.get('/src/js/modules/:file', (req, res, next) => {
      const file = req.params.file;
      if (file.endsWith('.js')) {
        res.sendFile(path.join(__dirname, 'frontend', 'src', 'modules', file));
      } else {
        next();
      }
    });

    // Serve HTML file at root
    this.app.get("/", (req, res) => {
      res.sendFile(path.join(__dirname, 'frontend', 'public', "index.html"));
    });

    // Session-based routes - serve HTML with session context
    this.app.get("/session/:sessionId", (req, res) => {
      const sessionManager = require('./backend/src/services/sessionManager');
      const session = sessionManager.getSession(req.params.sessionId);

      if (!session) {
        // Session neexistuje nebo expirovala - redirect na hlavní stránku
        return res.redirect('/');
      }

      // Serve HTML file s session kontextem
      res.sendFile(path.join(__dirname, 'frontend', 'public', "index.html"));
    });

    // Configuration endpoint for frontend
    this.app.get("/config", (req, res) => {
      res.json({
        CLOUDFLARE_R2_PUBLIC_BUCKET: process.env.CLOUDFLARE_R2_PUBLIC_BUCKET || 'instascrapper-data',
        CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID || 'fc177d2153a86a2a5b3f91eef89da2bc',
        CLOUDFLARE_R2_PUBLIC_ENDPOINT: process.env.CLOUDFLARE_R2_PUBLIC_ENDPOINT || 'https://data.insta.adamec.pro',
        NEED_MOBILE: String(process.env.NEED_MOBILE || '').toLowerCase() === 'true'
      });
    });

    // API routes
    this.app.use("/api", apiRoutes);

    // 404 handler (must be after all routes)
    this.app.use(notFoundHandler);
  }

  /**
   * Setup error handling
   */
  setupErrorHandling() {
    // Global error handler (must be last)
    this.app.use(errorHandler);

    // Setup global process error handlers
    serverUtils.setupErrorHandlers();

    // Setup global error tracking handlers
    setupGlobalErrorHandlers();
  }

  /**
   * Setup process signal handlers
   */
  setupProcessHandlers() {
    // Setup graceful shutdown handlers
    process.nextTick(() => {
      if (this.server) {
        serverUtils.setupGracefulShutdown(this.server);
      }
    });
  }

  /**
   * Start the server
   */
  async start() {
    try {
      const port = parseInt(process.env.PORT) || 3000;
      const useSSL = String(process.env.USE_SSL || '').toLowerCase() === 'true';
      const sslPort = parseInt(process.env.SSL_PORT) || 3443;
      const keyPath = process.env.SSL_KEY_PATH || path.join(__dirname, 'ssl', 'server.key');
      const certPath = process.env.SSL_CERT_PATH || path.join(__dirname, 'ssl', 'server.crt');

      // Kill any existing process on the target port
      const targetPort = useSSL ? sslPort : port;
      killProcessOnPort(targetPort);

      logger.info(`Starting server on port ${targetPort}...`);

      if (useSSL && fs.existsSync(keyPath) && fs.existsSync(certPath)) {
        const key = fs.readFileSync(keyPath, 'utf8');
        const cert = fs.readFileSync(certPath, 'utf8');

        // Start HTTPS server
        await new Promise((resolve, reject) => {
          const server = https.createServer({ key, cert }, this.app);
          server.listen(sslPort, (err) => {
            if (err) return reject(err);
            resolve();
          });
          server.on('error', reject);
          this.server = server;
        });

        // Setup graceful shutdown now that server is created
        serverUtils.setupGracefulShutdown(this.server);

        // Log server start
        logger.serverStart(sslPort, {
          apifyTokenConfigured: !!process.env.APIFY_TOKEN,
          nodeEnv: process.env.NODE_ENV || 'development',
          corsOrigin: process.env.CORS_ORIGIN || '*',
        });

        // Initialize ApifyService
        const apifyInitialized = apifyService.initialize();
        logger.info(`Apify service initialization: ${apifyInitialized ? 'successful' : 'failed'}`);

        console.log(`HTTPS Server running on https://localhost:${sslPort}`);

        // Display all available access URLs
        await networkUtils.logAccessUrls(sslPort, 'https');

        console.log(`🔗 Open your browser and navigate to any of the URLs above`);
      } else {
        // Start server with port conflict resolution (HTTP)
        this.server = await serverUtils.startServer(this.app, port);

        // Setup graceful shutdown now that server is created
        serverUtils.setupGracefulShutdown(this.server);

        // Log server start
        logger.serverStart(port, {
          apifyTokenConfigured: !!process.env.APIFY_TOKEN,
          nodeEnv: process.env.NODE_ENV || 'development',
          corsOrigin: process.env.CORS_ORIGIN || '*',
        });

        // Initialize ApifyService
        const apifyInitialized = apifyService.initialize();
        logger.info(`Apify service initialization: ${apifyInitialized ? 'successful' : 'failed'}`);

        console.log(`🌐 HTTP Server running on http://localhost:${port}`);
        
        // Display all available access URLs
        await networkUtils.logAccessUrls(port, 'http');
        
        console.log(`🔗 Open your browser and navigate to any of the URLs above`);
      }

      if (!process.env.APIFY_TOKEN) {
        console.log(
          "⚠️  APIFY_TOKEN environment variable not set - Apify scraping will not work",
        );
      }

      return this.server;
    } catch (error) {
      logger.error("Failed to start server", {
        error: error.message,
        stack: error.stack,
        port: parseInt(process.env.PORT) || 3000,
      });
      process.exit(1);
    }
  }

  /**
   * Stop the server gracefully
   */
  async stop() {
    if (this.server) {
      return new Promise((resolve, reject) => {
        this.server.close((err) => {
          if (err) {
            logger.error("Error stopping server", { error: err.message });
            reject(err);
          } else {
            logger.info("Server stopped successfully");
            resolve();
          }
        });
      });
    }
  }

  /**
   * Get Express app instance
   */
  getApp() {
    return this.app;
  }

  /**
   * Get server instance
   */
  getServer() {
    return this.server;
  }
}

// Create and export app instance
const appInstance = new App();

// Server se nespouští automaticky - musí být spuštěn explicitně
// Pro explicitní spuštění použijte: appInstance.start()

// Export for testing and external use
module.exports = appInstance;

// Pokud je nastavena proměnná START_SERVER=true, spusť server
if (process.env.START_SERVER === 'true') {
  appInstance.start().catch((error) => {
    logger.error("Failed to start application", {
      error: error.message,
      stack: error.stack,
    });
    process.exit(1);
  });
}



