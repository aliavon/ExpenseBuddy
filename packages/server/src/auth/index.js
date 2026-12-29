/**
 * Authentication and Authorization utilities
 *
 * This module provides:
 * - JWT token generation, verification, and management
 * - Redis-based token blacklisting with TTL auto-cleanup
 * - Email services for registration, password reset, invitations
 * - GraphQL context enhancers for authentication and authorization
 */

const jwtUtils = require("./jwtUtils");

const redisClient = require("./redisClient");

const emailService = require("./emailService");

const authContext = require("./authContext");

module.exports = {
  ...jwtUtils,

  ...redisClient,

  ...emailService,

  ...authContext,

  jwt: jwtUtils,
  redis: redisClient,
  email: emailService,
  context: authContext,
};
