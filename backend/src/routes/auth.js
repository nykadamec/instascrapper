const express = require('express');
const router = express.Router();
const AuthService = require('../services/authService');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const logger = require('../utils/logger');

const authService = new AuthService();

/**
 * POST /api/auth/register
 * Registrace nového uživatele
 */
router.post('/register', async (req, res) => {
  try {
    const { username, email, password, confirmPassword } = req.body;

    // Kontrola potvrzení hesla
    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Hesla se neshodují'
      });
    }

    const result = await authService.register({
      username,
      email,
      password
    });

    if (result.success) {
      logger.info('Nový uživatel zaregistrován', {
        userId: result.user.id,
        username: result.user.username,
        email: result.user.email,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });

      res.status(201).json({
        success: true,
        message: result.message,
        user: result.user,
        token: result.token
      });
    } else {
      res.status(400).json({
        success: false,
        message: result.message
      });
    }

  } catch (error) {
    logger.error('Chyba při registraci', {
      error: error.message,
      stack: error.stack,
      body: req.body,
      ip: req.ip
    });

    res.status(500).json({
      success: false,
      message: 'Vnitřní chyba serveru'
    });
  }
});

/**
 * GET /api/auth/test-token
 * Získání testovacího tokenu pro vývoj
 */
router.get('/test-token', async (req, res) => {
  try {
    // Vytvoření testovacího uživatele
    const testUser = {
      id: '36fd8f15-a230-4a2f-a680-60fdb3e7d3b8',
      username: 'testuser',
      email: 'test@example.com'
    };

    // Generování tokenu
    const token = authService.generateToken(testUser);

    logger.info('Test token vydán', {
      userId: testUser.id,
      username: testUser.username,
      ip: req.ip
    });

    res.json({
      success: true,
      message: 'Test token vydán',
      user: testUser,
      token: token
    });

  } catch (error) {
    logger.error('Chyba při vydávání test tokenu', {
      error: error.message,
      ip: req.ip
    });

    res.status(500).json({
      success: false,
      message: 'Vnitřní chyba serveru'
    });
  }
});

/**
 * POST /api/auth/login
 * Přihlášení uživatele
 */
router.post('/login', async (req, res) => {
  try {
    const { usernameOrEmail, password } = req.body;

    const result = await authService.login({
      usernameOrEmail,
      password
    });

    if (result.success) {
      logger.info('Uživatel se přihlásil', {
        userId: result.user.id,
        username: result.user.username,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });

      res.json({
        success: true,
        message: result.message,
        user: result.user,
        token: result.token
      });
    } else {
      // Log neúspěšného přihlášení pro bezpečnostní monitoring
      logger.warn('Neúspěšný pokus o přihlášení', {
        usernameOrEmail,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });

      res.status(401).json({
        success: false,
        message: result.message
      });
    }

  } catch (error) {
    logger.error('Chyba při přihlašování', {
      error: error.message,
      stack: error.stack,
      body: req.body,
      ip: req.ip
    });

    res.status(500).json({
      success: false,
      message: 'Vnitřní chyba serveru'
    });
  }
});

/**
 * POST /api/auth/logout
 * Odhlášení uživatele (v současnosti jen placeholder, JWT tokeny jsou stateless)
 */
router.post('/logout', requireAuth(), (req, res) => {
  try {
    logger.info('Uživatel se odhlásil', {
      userId: req.user.id,
      username: req.user.username,
      ip: req.ip
    });

    res.json({
      success: true,
      message: 'Úspěšně odhlášen'
    });

  } catch (error) {
    logger.error('Chyba při odhlašování', {
      error: error.message,
      userId: req.user?.id,
      ip: req.ip
    });

    res.status(500).json({
      success: false,
      message: 'Vnitřní chyba serveru'
    });
  }
});

/**
 * GET /api/auth/verify
 * Ověření platnosti tokenu a získání informací o uživateli
 */
router.get('/verify', requireAuth(), (req, res) => {
  try {
    res.json({
      success: true,
      message: 'Token je platný',
      user: req.user,
      tokenInfo: {
        userId: req.token.userId,
        issuedAt: new Date(req.token.iat * 1000),
        expiresAt: new Date(req.token.exp * 1000)
      }
    });

  } catch (error) {
    logger.error('Chyba při ověřování tokenu', {
      error: error.message,
      userId: req.user?.id,
      ip: req.ip
    });

    res.status(500).json({
      success: false,
      message: 'Vnitřní chyba serveru'
    });
  }
});

/**
 * POST /api/auth/refresh
 * Obnovení JWT tokenu
 */
router.post('/refresh', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authService.extractTokenFromHeader(authHeader);

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Token nebyl poskytnut'
      });
    }

    const result = await authService.refreshToken(token);

    if (result.success) {
      logger.info('Token obnoven', {
        userId: result.user.id,
        username: result.user.username,
        ip: req.ip
      });

      res.json({
        success: true,
        message: 'Token úspěšně obnoven',
        user: result.user,
        token: result.token
      });
    } else {
      res.status(401).json({
        success: false,
        message: result.message
      });
    }

  } catch (error) {
    logger.error('Chyba při obnovování tokenu', {
      error: error.message,
      ip: req.ip
    });

    res.status(500).json({
      success: false,
      message: 'Vnitřní chyba serveru'
    });
  }
});

/**
 * GET /api/auth/profile
 * Získání profilu přihlášeného uživatele
 */
router.get('/profile', requireAuth(), (req, res) => {
  try {
    res.json({
      success: true,
      user: req.user
    });

  } catch (error) {
    logger.error('Chyba při načítání profilu', {
      error: error.message,
      userId: req.user?.id,
      ip: req.ip
    });

    res.status(500).json({
      success: false,
      message: 'Vnitřní chyba serveru'
    });
  }
});

/**
 * PUT /api/auth/profile
 * Aktualizace profilu přihlášeného uživatele
 */
router.put('/profile', requireAuth(), async (req, res) => {
  try {
    const { username, email, currentPassword, newPassword } = req.body;
    const updateData = {};

    // Přidání polí k aktualizaci
    if (username) updateData.username = username.trim();
    if (email) updateData.email = email.trim().toLowerCase();
    
    // Změna hesla vyžaduje současné heslo
    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({
          success: false,
          message: 'Pro změnu hesla je nutné zadat současné heslo'
        });
      }

      // Ověření současného hesla
      const user = authService.userModel.findUserByCredentials(req.user.username);
      const isCurrentPasswordValid = await authService.userModel.verifyPassword(currentPassword, user.password_hash);

      if (!isCurrentPasswordValid) {
        return res.status(400).json({
          success: false,
          message: 'Současné heslo není správné'
        });
      }

      updateData.password = newPassword;
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Žádná data k aktualizaci'
      });
    }

    const updatedUser = await authService.userModel.updateUser(req.user.id, updateData);

    logger.info('Profil uživatele aktualizován', {
      userId: req.user.id,
      updatedFields: Object.keys(updateData),
      ip: req.ip
    });

    res.json({
      success: true,
      message: 'Profil úspěšně aktualizován',
      user: updatedUser
    });

  } catch (error) {
    logger.error('Chyba při aktualizaci profilu', {
      error: error.message,
      userId: req.user?.id,
      ip: req.ip
    });

    res.status(500).json({
      success: false,
      message: error.message || 'Vnitřní chyba serveru'
    });
  }
});

/**
 * DELETE /api/auth/profile
 * Smazání účtu přihlášeného uživatele
 */
router.delete('/profile', requireAuth(), async (req, res) => {
  try {
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({
        success: false,
        message: 'Pro smazání účtu je nutné zadat heslo'
      });
    }

    // Ověření hesla před smazáním
    const user = authService.userModel.findUserByCredentials(req.user.username);
    const isPasswordValid = await authService.userModel.verifyPassword(password, user.password_hash);

    if (!isPasswordValid) {
      return res.status(400).json({
        success: false,
        message: 'Nesprávné heslo'
      });
    }

    await authService.userModel.deleteUser(req.user.id);

    logger.info('Uživatelský účet smazán', {
      userId: req.user.id,
      username: req.user.username,
      ip: req.ip
    });

    res.json({
      success: true,
      message: 'Účet byl úspěšně smazán'
    });

  } catch (error) {
    logger.error('Chyba při mazání účtu', {
      error: error.message,
      userId: req.user?.id,
      ip: req.ip
    });

    res.status(500).json({
      success: false,
      message: 'Vnitřní chyba serveru'
    });
  }
});

module.exports = router;