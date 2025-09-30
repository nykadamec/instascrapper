const net = require('net');
const readline = require('readline');
const { spawn, exec } = require('child_process');
const logger = require('./logger');

class ServerUtils {
  /**
   * Check if a port is currently in use
   */
  checkPortInUse(port) {
    return new Promise((resolve) => {
      const server = net.createServer();

      server.once('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          resolve(true); // Port is in use
        } else {
          resolve(false); // Other error, assume port is free
        }
      });

      server.once('listening', () => {
        server.close();
        resolve(false); // Port is free
      });

      server.listen(port);
    });
  }

  /**
   * Get the PID of the process using a specific port
   */
  getProcessOnPort(port) {
    return new Promise((resolve) => {
      // Use lsof to get PID of process on macOS/Linux
      exec(`lsof -ti:${port}`, (error, stdout, stderr) => {
        if (error) {
          resolve(null); // No process found
        } else {
          const pid = stdout.trim();
          resolve(pid ? parseInt(pid) : null);
        }
      });
    });
  }

  /**
   * Get process information by PID
   */
  getProcessInfo(pid) {
    return new Promise((resolve) => {
      exec(`ps -p ${pid} -o pid,ppid,comm`, (error, stdout, stderr) => {
        if (error) {
          resolve(null);
        } else {
          const lines = stdout.trim().split('\n');
          if (lines.length > 1) {
            const processLine = lines[1].trim().split(/\s+/);
            resolve({
              pid: parseInt(processLine[0]),
              ppid: parseInt(processLine[1]),
              command: processLine.slice(2).join(' ')
            });
          } else {
            resolve(null);
          }
        }
      });
    });
  }

  /**
   * Kill a process by PID
   */
  killProcess(pid, force = false) {
    return new Promise((resolve, reject) => {
      let command, args;

      if (force) {
        // Force kill (SIGKILL)
        command = 'kill';
        args = ['-9', pid.toString()];
      } else {
        // Graceful kill (SIGTERM)
        command = 'kill';
        args = [pid.toString()];
      }

      const killProcess = spawn(command, args);

      killProcess.on('close', (code) => {
        if (code === 0) {
          resolve(true);
        } else {
          reject(new Error(`Failed to kill process ${pid} (exit code: ${code})`));
        }
      });

      killProcess.on('error', (err) => {
        reject(err);
      });
    });
  }

  /**
   * Ask user a question interactively
   */
  askUser(question) {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    return new Promise((resolve) => {
      rl.question(question, (answer) => {
        rl.close();
        resolve(answer.toLowerCase().trim());
      });
    });
  }

  /**
   * Handle port conflict by finding a free port or killing existing process
   */
  async handlePortConflict(port) {
    logger.warn(`Port ${port} is already in use`);

    // In non-interactive mode, try to find a free port automatically
    if (!process.stdout.isTTY || process.env.CI) {
      logger.info('Running in non-interactive mode, trying to find a free port...');

      try {
        const freePort = await this.findAvailablePort(port + 1, 10);
        if (freePort) {
          logger.info(`Found free port: ${freePort}`);
          // Modify the app's port in the environment
          process.env.PORT = freePort.toString();
          return true;
        } else {
          logger.error('Could not find a free port in range. Please specify a different PORT.');
          return false;
        }
      } catch (error) {
        logger.error('Error finding available port:', error.message);
        return false;
      }
    }

    // Interactive mode - ask user
    const pid = await this.getProcessOnPort(port);

    if (!pid) {
      logger.error('Could not identify process on port. Try manually killing processes.');
      return false;
    }

    const processInfo = await this.getProcessInfo(pid);

    if (processInfo) {
      logger.info(`Found process: PID ${pid}, Command: ${processInfo.command}`);
    } else {
      logger.info(`Found process with PID: ${pid}`);
    }

    const answer = await this.askUser('Do you want to kill this process? (y/n): ');

    if (answer === 'y' || answer === 'yes') {
      const forceAnswer = await this.askUser('Use force kill (SIGKILL)? (y/n): ');
      const useForce = forceAnswer === 'y' || forceAnswer === 'yes';

      try {
        await this.killProcess(pid, useForce);
        logger.info(`Process ${pid} killed successfully`);

        // Wait a moment for port to be released
        await this.delay(1000);

        // Verify port is now free
        const stillInUse = await this.checkPortInUse(port);
        if (stillInUse) {
          logger.warn('Port is still in use after killing process');
          return false;
        }

        return true;
      } catch (error) {
        logger.error(`Failed to kill process: ${error.message}`);

        if (!useForce) {
          logger.info('💡 Try running with force kill option.');
        } else {
          logger.info('💡 Try running with elevated privileges (sudo).');
        }
        return false;
      }
    } else {
      logger.info('Port conflict not resolved. Exiting...');
      return false;
    }
  }

  /**
   * Find an available port starting from a given port number
   */
  async findAvailablePort(startPort = 3000, maxAttempts = 10) {
    for (let port = startPort; port < startPort + maxAttempts; port++) {
      const inUse = await this.checkPortInUse(port);
      if (!inUse) {
        return port;
      }
    }
    throw new Error(`No available port found in range ${startPort}-${startPort + maxAttempts - 1}`);
  }

  /**
   * Delay helper function
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Setup graceful shutdown handlers
   */
  setupGracefulShutdown(server) {
    const gracefulShutdown = (signal) => {
      logger.serverShutdown(signal);
      console.log(`\n🛑 Shutting down HTTP server...`);

      server.close((err) => {
        if (err) {
          logger.error('Error during server shutdown', { error: err.message });
          process.exit(1);
        } else {
          logger.info('HTTP server closed successfully');
          process.exit(0);
        }
      });

      // Force exit after 10 seconds
      setTimeout(() => {
        logger.error('Forced exit after timeout');
        process.exit(1);
      }, 10000);
    };

    // Handle different termination signals
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGHUP', () => gracefulShutdown('SIGHUP'));
  }

  /**
   * Setup global error handlers
   */
  setupErrorHandlers() {
    process.on('unhandledRejection', (reason, promise) => {
      logger.unhandledRejection(reason, promise);
      console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
      process.exit(1);
    });

    process.on('uncaughtException', (error) => {
      logger.uncaughtException(error);
      console.error('❌ Uncaught Exception:', error);
      process.exit(1);
    });
  }

  /**
   * Start server with port conflict resolution
   */
  async startServer(app, port) {
    let currentPort = port;

    // Check if port is in use
    const isPortInUse = await this.checkPortInUse(currentPort);

    if (isPortInUse) {
      const resolved = await this.handlePortConflict(currentPort);
      if (!resolved) {
        throw new Error(`Could not resolve port conflict for port ${currentPort}`);
      }
      // Port might have been updated in handlePortConflict
      currentPort = parseInt(process.env.PORT) || currentPort;
    }

    return new Promise((resolve, reject) => {
      const server = app.listen(currentPort, (err) => {
        if (err) {
          reject(err);
        } else {
          resolve(server);
        }
      });

      server.on('error', async (error) => {
        if (error.code === 'EADDRINUSE') {
          logger.error(`Port ${currentPort} is already in use`);
          const resolved = await this.handlePortConflict(currentPort);
          if (resolved) {
            // Port might have been updated, try to start server again
            const newPort = parseInt(process.env.PORT) || currentPort;
            logger.info('🔄 Restarting server...');
            this.startServer(app, newPort).then(resolve).catch(reject);
          } else {
            reject(error);
          }
        } else {
          logger.error('Server error', { error: error.message });
          reject(error);
        }
      });
    });
  }
}

module.exports = new ServerUtils();
