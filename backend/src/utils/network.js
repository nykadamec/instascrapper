const os = require('os');
const axios = require('axios');
const logger = require('./logger');

function getLocalAddresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];

  for (const interfaceName of Object.keys(interfaces)) {
    const networkInterface = interfaces[interfaceName];

    if (!Array.isArray(networkInterface)) {
      continue;
    }

    for (const details of networkInterface) {
      if (details && details.family === 'IPv4' && !details.internal) {
        addresses.push(details.address);
      }
    }
  }

  return addresses;
}

function isValidIp(ip) {
  return typeof ip === 'string' && /^((25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(25[0-5]|2[0-4]\d|[01]?\d\d?)$/.test(ip.trim());
}

async function resolvePublicIp() {
  const endpoints = [
    'https://api.ipify.org?format=json',
    'https://ifconfig.me/ip'
  ];

  for (const endpoint of endpoints) {
    try {
      const response = await axios.get(endpoint, { timeout: 3000 });
      const { data } = response;

      if (typeof data === 'string') {
        const ip = data.trim();
        if (isValidIp(ip)) {
          return ip;
        }
      }

      if (data && typeof data === 'object') {
        const ip = data.ip || data.address;
        if (isValidIp(ip)) {
          return ip;
        }
      }
    } catch (error) {
      logger.debug('Failed to resolve public IP from endpoint', {
        endpoint,
        error: error.message
      });
    }
  }

  return null;
}

async function logAccessUrls(port, scheme = 'http') {
  const localAddresses = getLocalAddresses();

  if (localAddresses.length) {
    for (const ip of localAddresses) {
      console.log(`- Local network: ${scheme}://${ip}:${port}`);
    }
  }

  const publicIp = await resolvePublicIp();

  if (publicIp) {
    console.log(`- Public address: ${scheme}://${publicIp}:${port}`);
  } else {
    console.log('- Public address: Unable to determine automatically');
  }
}

module.exports = {
  getLocalAddresses,
  resolvePublicIp,
  logAccessUrls
};
