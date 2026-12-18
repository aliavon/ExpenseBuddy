// Carries `code` only: `extensions` stays unset so withErrorHandling converts it
// to a GraphQLError, which Yoga does not mask like an unexpected Error.
class DomainError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = "DomainError";
    this.code = code;
  }
}

module.exports = DomainError;
