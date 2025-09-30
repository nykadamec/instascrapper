const AuthService = require('../services/authService');

class AuthMiddleware {
  constructor() {
    this.authService = new AuthService();
  }

  // Middleware pro vyžadování autentifikace
  requireAuth() {
    return (req, res, next) => {
      this.authService.authenticateUser(req, res, next);
    };
  }

  // Middleware pro volitelnou autentifikaci
  optionalAuth() {
    return (req, res, next) => {
      this.authService.optionalAuth(req, res, next);
    };
  }

  // Middleware pro kontrolu admin práv (rozšíření do budoucna)
  requireAdmin() {
    return (req, res, next) => {
      this.authService.authenticateUser(req, res, (err) => {
        if (err) return next(err);
        
        // V budoucnu můžeme přidat kontrolu admin role
        // if (!req.user.isAdmin) {
        //   return res.status(403).json({
        //     success: false,
        //     message: 'Nedostatečná oprávnění'
        //   });
        // }
        
        next();
      });
    };
  }

  // Middleware pro kontrolu vlastnictví resource (např. uživatel může editovat jen svá data)
  requireOwnership(getResourceUserId) {
    return (req, res, next) => {
      this.authService.authenticateUser(req, res, (err) => {
        if (err) return next(err);
        
        const resourceUserId = getResourceUserId(req);
        
        if (req.user.id !== resourceUserId) {
          return res.status(403).json({
            success: false,
            message: 'Nemáte oprávnění k této akci'
          });
        }
        
        next();
      });
    };
  }

  // Získání současného uživatele z tokenu
  getCurrentUser() {
    return (req, res, next) => {
      const authHeader = req.headers.authorization;
      const token = this.authService.extractTokenFromHeader(authHeader);

      if (token) {
        const verification = this.authService.verifyToken(token);
        
        if (verification.success) {
          const user = this.authService.userModel.findUserById(verification.data.userId);
          
          if (user) {
            req.user = user;
            req.token = verification.data;
          }
        }
      }

      next();
    };
  }
}

// Export singleton instance
const authMiddleware = new AuthMiddleware();

module.exports = {
  // Main middleware functions
  requireAuth: authMiddleware.requireAuth.bind(authMiddleware),
  optionalAuth: authMiddleware.optionalAuth.bind(authMiddleware),
  requireAdmin: authMiddleware.requireAdmin.bind(authMiddleware),
  requireOwnership: authMiddleware.requireOwnership.bind(authMiddleware),
  getCurrentUser: authMiddleware.getCurrentUser.bind(authMiddleware),
  
  // Direct access to instance if needed
  instance: authMiddleware
};