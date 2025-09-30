const winston = require('winston');
const path = require('path');

// Create Winston logger with multiple transports
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp({
      format: 'YYYY-MM-DD HH:mm:ss'
    }),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'instagram-scraper' },
  transports: [
    // Write all logs with importance level of `error` or less to `error.log`
    new winston.transports.File({
      filename: path.join(process.cwd(), 'logs', 'error.log'),
      level: 'error',
      maxsize: 5242880, // 5MB
      maxFiles: 5
    }),
    // Write all logs with importance level of `info` or less to `combined.log`
    new winston.transports.File({
      filename: path.join(process.cwd(), 'logs', 'combined.log'),
      maxsize: 5242880, // 5MB
      maxFiles: 5
    }),
  ],
});

// If we're not in production then log to the console with colors
if (process.env.NODE_ENV !== 'production') {
  logger.add(new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize(),
      winston.format.simple(),
      winston.format.printf(({ level, message, timestamp }) => {
        return `${timestamp} ${level}: ${message}`;
      })
    )
  }));
}

// Create logs directory if it doesn't exist
const fs = require('fs');
const logsDir = path.join(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

class Logger {
  constructor() {
    this.winston = logger;
  }

  generateRequestId() {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  generateBatchId() {
    return `batch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  log(level, message, data = {}) {
    this.winston.log(level, message, data);
  }

  info(message, data = {}) {
    this.winston.info(message, data);
  }

  warn(message, data = {}) {
    this.winston.warn(message, data);
  }

  error(message, data = {}) {
    this.winston.error(message, data);
  }

  debug(message, data = {}) {
    this.winston.debug(message, data);
  }

  // Structured logging methods for specific events
  requestStart(requestId, req) {
    this.info('Request started', {
      requestId,
      method: req.method,
      url: req.url,
      userAgent: req.headers['user-agent'],
      ip: req.ip
    });
  }

  requestSuccess(requestId, data = {}) {
    this.info('Request completed successfully', { requestId, ...data });
  }

  requestError(requestId, error, data = {}) {
    const shortMessage = error.message ? error.message.split('\n')[0] : 'Unknown error';
    const stackLine = error.stack ? error.stack.split('\n')[1]?.trim() : '';
    const location = stackLine ? ` (${stackLine.replace('at ', '')})` : '';
    this.error(`Request failed: ${shortMessage}${location}`);
  }

  serverStart(port, data = {}) {
    this.info('Server started', {
      port,
      platform: process.platform,
      arch: process.arch,
      nodeVersion: process.version,
      ...data
    });
  }

  serverShutdown(signal) {
    this.info('Server shutting down', { signal });
  }

  proxyRequest(url) {
    this.info('Proxying request', { url });
  }

  proxySuccess(url) {
    this.info('Proxy request successful', { url });
  }

  proxyError(url, error) {
    const shortMessage = error.message ? error.message.split('\n')[0] : 'Unknown error';
    const stackLine = error.stack ? error.stack.split('\n')[1]?.trim() : '';
    const location = stackLine ? ` (${stackLine.replace('at ', '')})` : '';
    this.error(`Proxy request failed for ${url}: ${shortMessage}${location}`);
  }

  imageConversionStart(url) {
    this.info('Starting image conversion', { url });
  }

  imageConversionSuccess(url, dataUrlLength) {
    this.info('Image converted successfully', { url, dataUrlLength });
  }

  batchConversionStart(requestId, urlsCount, urls) {
    this.info('Starting batch conversion', { requestId, urlsCount, urls });
  }

  batchConversionComplete(requestId, stats) {
    this.info('Batch conversion complete', { requestId, stats });
  }

  apifyStart(requestId, url) {
    this.info('Starting Apify scrape', { requestId, url });
  }

  apifyActorRunning() {
    this.info('Running Apify actor');
  }

  apifyActorComplete(runId) {
    this.info('Apify run completed', { runId });
  }

  apifyDatasetFetched(itemsCount) {
    this.info('Found items in dataset', { itemsCount });
  }

  apifyProcessingItem(index, type, caption) {
    this.debug('Processing item', { index, type, caption: caption?.substring(0, 100) });
  }

  apifyCarouselPost(childCount) {
    this.debug('Carousel post - skipping main media', { childCount });
  }

  apifyChildPromoted(childIndex, mediaUrl) {
    this.debug('Child promoted to main result', { childIndex, mediaUrl });
  }

  apifySinglePost(mediaUrl) {
    this.debug('Single post', { mediaUrl });
  }

  apifyVideo(videoUrl) {
    this.debug('Video', { videoUrl });
  }

  apifyTotalExtracted(count) {
    this.info('Total extracted media files', { count });
  }

  apifyConversionStart(count) {
    this.info('Starting image conversion to base64', { count });
  }

  apifyConversionComplete(successful, total, totalTime) {
    this.info('Image conversion completed', { successful, total, totalTime });
  }

  // Step-by-step process logging
  apifyStepStart(requestId, step, description) {
    this.info('Step started', { requestId, step, description });
  }

  apifyStepComplete(requestId, step, description, duration = null) {
    this.info('Step completed', { requestId, step, description, duration });
  }

  apifyStepError(requestId, step, description, error) {
    const shortMessage = error.message ? error.message.split('\n')[0] : 'Unknown error';
    const stackLine = error.stack ? error.stack.split('\n')[1]?.trim() : '';
    const location = stackLine ? ` (${stackLine.replace('at ', '')})` : '';
    this.error(`Step ${step} (${description}) failed: ${shortMessage}${location}`);
  }

  imageConversionStepStart(requestId, step, imageUrl, imageIndex) {
    this.debug('Image conversion step started', { requestId, step, imageUrl, imageIndex });
  }

  imageConversionStepComplete(requestId, step, imageIndex, dataUrlLength, duration) {
    this.debug('Image conversion step completed', { requestId, step, imageIndex, dataUrlLength, duration });
  }

  imageConversionStepError(requestId, step, imageIndex, imageUrl, error) {
    const shortMessage = error.message ? error.message.split('\n')[0] : 'Unknown error';
    const stackLine = error.stack ? error.stack.split('\n')[1]?.trim() : '';
    const location = stackLine ? ` (${stackLine.replace('at ', '')})` : '';
    this.error(`Image conversion step ${step} failed for ${imageUrl}: ${shortMessage}${location}`);
  }

  imageSaveStepStart(requestId, step, filename, postCode, userId) {
    this.debug('Image save step started', { requestId, step, filename, postCode, userId });
  }

  imageSaveStepComplete(requestId, step, filename, fileSize, publicPath, duration) {
    this.debug('Image save step completed', { requestId, step, filename, fileSize, publicPath, duration });
  }

  imageSaveStepError(requestId, step, filename, error) {
    const shortMessage = error.message ? error.message.split('\n')[0] : 'Unknown error';
    const stackLine = error.stack ? error.stack.split('\n')[1]?.trim() : '';
    const location = stackLine ? ` (${stackLine.replace('at ', '')})` : '';
    this.error(`Image save step ${step} failed for ${filename}: ${shortMessage}${location}`);
  }

  processSummaryStart(requestId, processType) {
    this.info('Process started', { requestId, processType });
  }

  processSummaryComplete(requestId, processType, stats, totalDuration) {
    this.info('Process completed', { requestId, processType, stats, totalDuration });
  }

  processSummaryError(requestId, processType, error, partialStats = {}) {
    const shortMessage = error.message ? error.message.split('\n')[0] : 'Unknown error';
    const stackLine = error.stack ? error.stack.split('\n')[1]?.trim() : '';
    const location = stackLine ? ` (${stackLine.replace('at ', '')})` : '';
    this.error(`Process ${processType} failed: ${shortMessage}${location}`);
  }

  apifyError(error) {
    const shortMessage = error.message ? error.message.split('\n')[0] : 'Unknown error';
    const stackLine = error.stack ? error.stack.split('\n')[1]?.trim() : '';
    const location = stackLine ? ` (${stackLine.replace('at ', '')})` : '';
    this.error(`Apify scrape failed: ${shortMessage}${location}`);
  }

  validationError(requestId, error, field = null) {
    const shortMessage = error ? error.toString().split('\n')[0] : 'Unknown error';
    this.warn(`Validation error: ${shortMessage}${field ? ` (field: ${field})` : ''}`);
  }

  configError(requestId, error, envVar = null) {
    const shortMessage = error ? error.toString().split('\n')[0] : 'Unknown error';
    const stackLine = error.stack ? error.stack.split('\n')[1]?.trim() : '';
    const location = stackLine ? ` (${stackLine.replace('at ', '')})` : '';
    this.error(`Configuration error: ${shortMessage}${envVar ? ` (env: ${envVar})` : ''}${location}`);
  }

  unhandledRejection(reason, promise) {
    const shortReason = reason ? reason.toString().split('\n')[0] : 'Unknown reason';
    const stackLine = reason && reason.stack ? reason.stack.split('\n')[1]?.trim() : '';
    const location = stackLine ? ` (${stackLine.replace('at ', '')})` : '';
    this.error(`Unhandled rejection: ${shortReason}${location}`);
  }

  uncaughtException(error) {
    const shortMessage = error.message ? error.message.split('\n')[0] : 'Unknown error';
    const stackLine = error.stack ? error.stack.split('\n')[1]?.trim() : '';
    const location = stackLine ? ` (${stackLine.replace('at ', '')})` : '';
    this.error(`Uncaught exception: ${shortMessage}${location}`);
  }
}

module.exports = new Logger();
