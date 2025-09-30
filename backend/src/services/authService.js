const jwt = require('jsonwebtoken');
const UserModel = require('../models/userModel');

class AuthService {
  constructor() {
    this.userModel = new UserModel();
    // JWT secret - MUST be set in environment variables for security
    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET environment variable is required but not set. Please set a secure random string.');
    }
    this.jwtSecret = process.env.JWT_SECRET;
    this.jwtExpiresIn = process.env.JWT_EXPIRES_IN || '7d';
  }

  // Registrace nového uživatele
  async register(userData) {
    try {
      // Základní validace
      const { username, email, password } = userData;
      
      if (!username || !email || !password) {
        throw new Error('Všechna pole jsou povinná');
      }

      if (username.length < 3) {
        throw new Error('Uživatelské jméno musí mít alespoň 3 znaky');
      }

      if (password.length < 6) {
        throw new Error('Heslo musí mít alespoň 6 znaků');
      }

      // Email validace (jednoduchá)
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        throw new Error('Neplatný formát emailu');
      }

      // Vytvoření uživatele
      const newUser = await this.userModel.createUser({
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password
      });

      // Generování JWT tokenu
      const token = this.generateToken(newUser);

      return {
        success: true,
        message: 'Registrace úspěšná',
        user: newUser,
        token
      };

    } catch (error) {
      return {
        success: false,
        message: error.message
      };
    }
  }

  // Přihlášení uživatele
  async login(credentials) {
    try {
      const { usernameOrEmail, password } = credentials;

      if (!usernameOrEmail || !password) {
        throw new Error('Uživatelské jméno/email a heslo jsou povinné');
      }

      // Najde uživatele podle username nebo email
      const user = await this.userModel.findUserByCredentials(usernameOrEmail.trim());

      if (!user) {
        throw new Error('Neplatné přihlašovací údaje');
      }

      // Ověření hesla
      const isPasswordValid = await this.userModel.verifyPassword(password, user.password_hash);

      if (!isPasswordValid) {
        throw new Error('Neplatné přihlašovací údaje');
      }

      // Aktualizace posledního přihlášení
      await this.userModel.updateLastLogin(user.id);

      // Generování JWT tokenu
      const { password_hash, ...userWithoutPassword } = user;
      const token = this.generateToken(userWithoutPassword);

      return {
        success: true,
        message: 'Přihlášení úspěšné',
        user: userWithoutPassword,
        token
      };

    } catch (error) {
      return {
        success: false,
        message: error.message
      };
    }
  }

  // Generování JWT tokenu
  generateToken(user) {
    const payload = {
      userId: user.id,
      username: user.username,
      email: user.email,
      iat: Math.floor(Date.now() / 1000)
    };

    return jwt.sign(payload, this.jwtSecret, {
      expiresIn: this.jwtExpiresIn
    });
  }

  // Ověření JWT tokenu
  verifyToken(token) {
    try {
      const decoded = jwt.verify(token, this.jwtSecret);
      return {
        success: true,
        data: decoded
      };
    } catch (error) {
      return {
        success: false,
        message: this.getTokenErrorMessage(error)
      };
    }
  }

  // Získání chybové zprávy pro token errory
  getTokenErrorMessage(error) {
    if (error.name === 'TokenExpiredError') {
      return 'Token vypršel';
    } else if (error.name === 'JsonWebTokenError') {
      return 'Neplatný token';
    } else if (error.name === 'NotBeforeError') {
      return 'Token ještě není aktivní';
    } else {
      return 'Chyba ověření tokenu';
    }
  }

  // Refresh token (volitelné)
  async refreshToken(token) {
    try {
      const verification = this.verifyToken(token);
      
      if (!verification.success) {
        return verification;
      }

      // Najde aktuální uživatele
      const user = await this.userModel.findUserById(verification.data.userId);
      
      if (!user) {
        return {
          success: false,
          message: 'Uživatel nenalezen'
        };
      }

      // Generuje nový token
      const newToken = this.generateToken(user);

      return {
        success: true,
        token: newToken,
        user
      };

    } catch (error) {
      return {
        success: false,
        message: 'Chyba při obnovení tokenu'
      };
    }
  }

  // Extrakce tokenu z Authorization header
  extractTokenFromHeader(authHeader) {
    if (!authHeader) {
      return null;
    }

    // Očekává formát: "Bearer <token>"
    const parts = authHeader.split(' ');
    
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return null;
    }

    return parts[1];
  }

  // Middleware helper pro ověření uživatele
  async authenticateUser(req, res, next) {
    try {
      const authHeader = req.headers.authorization;
      const token = this.extractTokenFromHeader(authHeader);

      if (!token) {
        return res.status(401).json({
          success: false,
          message: 'Přístupový token nebyl poskytnut'
        });
      }

      const verification = this.verifyToken(token);

      if (!verification.success) {
        return res.status(401).json({
          success: false,
          message: verification.message
        });
      }

      // Najde aktuální uživatele
      const user = await this.userModel.findUserById(verification.data.userId);

      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Uživatel nenalezen'
        });
      }

      // Přidá uživatele do request objektu
      req.user = user;
      req.token = verification.data;

      next();

    } catch (error) {
      return res.status(500).json({
        success: false,
        message: 'Chyba při ověřování uživatele'
      });
    }
  }

  // Volitelné middleware pro kontrolu existence tokenu (bez vyžadování platnosti)
  async optionalAuth(req, res, next) {
    try {
      const authHeader = req.headers.authorization;
      const token = this.extractTokenFromHeader(authHeader);

      if (token) {
        const verification = this.verifyToken(token);
        
        if (verification.success) {
          const user = await this.userModel.findUserById(verification.data.userId);
          
          if (user) {
            req.user = user;
            req.token = verification.data;
          }
        }
      }

      next();

    } catch (error) {
      // Tiše pokračuje bez autentifikace
      next();
    }
  }
}

module.exports = AuthService;