const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const d1Utils = require('../utils/d1Utils');

class UserModel {
  constructor() {
    // Žádná inicializace souborového systému není potřeba
  }

  generateId() {
    return crypto.randomUUID();
  }

  async hashPassword(password) {
    try {
      const saltRounds = 12;
      return await bcrypt.hash(password, saltRounds);
    } catch (error) {
      throw new Error('Chyba při hashování hesla');
    }
  }

  async verifyPassword(password, hashedPassword) {
    try {
      return await bcrypt.compare(password, hashedPassword);
    } catch (error) {
      return false;
    }
  }

  // Vytvoří nového uživatele
  async createUser(userData) {
    // Kontrola existence uživatele
    const existingUser = await d1Utils.findUserByCredentials(userData.username) ||
                         await d1Utils.findUserByCredentials(userData.email);

    if (existingUser) {
      throw new Error('Uživatel s tímto jménem nebo emailem již existuje');
    }

    // Vytvoření nového uživatele
    const hashedPassword = await this.hashPassword(userData.password);
    const newUser = {
      id: this.generateId(),
      username: userData.username,
      email: userData.email,
      password_hash: hashedPassword
    };

    const createdUser = await d1Utils.createUser(newUser);

    // Vrátí uživatele bez hashe hesla
    const { password_hash, ...userWithoutPassword } = createdUser;
    return userWithoutPassword;
  }

  // Najde uživatele podle username nebo email
  async findUserByCredentials(usernameOrEmail) {
    return await d1Utils.findUserByCredentials(usernameOrEmail);
  }

  // Najde uživatele podle ID
  async findUserById(userId) {
    const user = await d1Utils.findUserById(userId);
    if (user) {
      // Vrátí uživatele bez hashe hesla
      const { password_hash, ...userWithoutPassword } = user;
      return userWithoutPassword;
    }
    return null;
  }

  // Aktualizuje last_login pro uživatele
  async updateLastLogin(userId) {
    return await d1Utils.updateLastLogin(userId);
  }

  // Získá všechny uživatele (bez hesel)
  async getAllUsers() {
    return await d1Utils.getAllUsers();
  }

  // Aktualizuje uživatelská data
  async updateUser(userId, updateData) {
    // Kontrola existence uživatele
    const existingUser = await this.findUserById(userId);
    if (!existingUser) {
      throw new Error('Uživatel nenalezen');
    }

    // Kontrola duplicitních username/email (pokud se aktualizuje)
    if (updateData.username || updateData.email) {
      const duplicateCheck = await d1Utils.findUserByCredentials(updateData.username || updateData.email);
      if (duplicateCheck && duplicateCheck.id !== userId) {
        throw new Error('Uživatel s tímto jménem nebo emailem již existuje');
      }
    }

    // Příprava dat pro aktualizaci
    const updateFields = { ...updateData };

    // Hashování nového hesla, pokud je poskytnuté
    if (updateFields.password) {
      updateFields.password_hash = await this.hashPassword(updateFields.password);
      delete updateFields.password;
    }

    const updatedUser = await d1Utils.updateUser(userId, updateFields);

    // Vrátí uživatele bez hashe hesla
    const { password_hash, ...userWithoutPassword } = updatedUser;
    return userWithoutPassword;
  }

  // Smaže uživatele
  async deleteUser(userId) {
    // Kontrola existence uživatele
    const existingUser = await this.findUserById(userId);
    if (!existingUser) {
      throw new Error('Uživatel nenalezen');
    }

    return await d1Utils.deleteUser(userId);
  }
}

module.exports = UserModel;