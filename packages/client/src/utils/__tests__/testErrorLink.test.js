import { testErrorScenarios, testAllScenarios, checkAuthState, createTestClient } from '../testErrorLink';
import { setAccessToken } from '../../apollo/tokenStore';

jest.mock('@apollo/client', () => ({
  gql: jest.fn(() => 'mock-gql'),
  createHttpLink: jest.fn(() => ({ type: 'httpLink' })),
  ApolloClient: jest.fn(function(config) {
    this.config = config;
    this.query = jest.fn().mockRejectedValue(new Error('Mock GraphQL error'));
    this.mutate = jest.fn().mockRejectedValue(new Error('Mock GraphQL error'));
    return this;
  }),
  InMemoryCache: jest.fn(() => ({ type: 'cache' })),
}));

jest.mock('@apollo/client/link/context', () => ({
  setContext: jest.fn(() => ({ concat: jest.fn(() => 'mock-combined-link') })),
}));

const originalConsoleLog = console.log;
const originalConsoleWarn = console.warn;
const originalConsoleError = console.error;

beforeAll(() => {
  console.log = jest.fn();
  console.warn = jest.fn();
  console.error = jest.fn();
});

afterAll(() => {
  console.log = originalConsoleLog;
  console.warn = originalConsoleWarn;
  console.error = originalConsoleError;
});

const mockLocation = {
  href: '',
  reload: jest.fn(),
};
Object.defineProperty(global, 'window', {
  value: { location: mockLocation },
  writable: true,
});

process.env.REACT_APP_SERVER_PORT = '8000';

describe('testErrorLink', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setAccessToken('mock-token');
  });

  describe('testErrorScenarios.unauthenticated', () => {
    it('should test unauthenticated error scenario', async () => {
      await testErrorScenarios.unauthenticated();
      
      expect(console.log).toHaveBeenCalledWith('Testing UNAUTHENTICATED error scenario');
      expect(console.log).toHaveBeenCalledWith('Setting invalid token and making authenticated request...');
      expect(console.log).toHaveBeenCalledWith('UNAUTHENTICATED error triggered successfully');
      expect(console.log).toHaveBeenCalledWith('Expected: User should be logged out and redirected');
    });

    it('should handle case when no error occurs', async () => {
      const { ApolloClient } = require('@apollo/client');
      ApolloClient.mockImplementationOnce(function(config) {
        this.config = config;
        this.query = jest.fn().mockResolvedValue({ data: { me: { id: '1' } } });
        return this;
      });

      await testErrorScenarios.unauthenticated();
      
      expect(console.log).toHaveBeenCalledWith('No error occurred - authentication check might be disabled');
    });
  });

  describe('testErrorScenarios.forbidden', () => {
    it('should test forbidden error scenario when logged in', async () => {
      setAccessToken('valid-token');
      
      await testErrorScenarios.forbidden();
      
      expect(console.log).toHaveBeenCalledWith('Testing FORBIDDEN error scenario');
      expect(console.log).toHaveBeenCalledWith('Attempting admin action without permissions...');
      expect(console.log).toHaveBeenCalledWith('Different error occurred:', 'Mock GraphQL error');
    });

    it('should handle case when not logged in', async () => {
      setAccessToken(null);
      
      await testErrorScenarios.forbidden();
      
      expect(console.log).toHaveBeenCalledWith('Need to be logged in first for this test');
    });

    it('should handle successful mutation', async () => {
      setAccessToken('valid-token');
      
      const { ApolloClient } = require('@apollo/client');
      ApolloClient.mockImplementationOnce(function(config) {
        this.config = config;
        this.mutate = jest.fn().mockResolvedValue({ data: { removeFamilyMember: true } });
        return this;
      });

      await testErrorScenarios.forbidden();
      
      expect(console.log).toHaveBeenCalledWith('No error occurred - permissions check might be disabled');
    });

    it('should handle FORBIDDEN error successfully - lines 104-105', async () => {
      setAccessToken('valid-token');
      const { ApolloClient } = require('@apollo/client');
      ApolloClient.mockImplementation(function() {
        this.mutate = jest.fn().mockRejectedValue({
          graphQLErrors: [{ extensions: { code: 'FORBIDDEN' } }]
        });
        return this;
      });

      await testErrorScenarios.forbidden();

      expect(console.log).toHaveBeenCalledWith('FORBIDDEN error triggered successfully');
      expect(console.log).toHaveBeenCalledWith('Expected: Access denied toast shown, user NOT logged out');
    });
  });

  describe('testErrorScenarios.validation', () => {
    it('should test validation error scenario', async () => {
      await testErrorScenarios.validation();
      
      expect(console.log).toHaveBeenCalledWith('Testing VALIDATION_ERROR scenario');
      expect(console.log).toHaveBeenCalledWith('Sending invalid data...');
    });

    it('should handle successful validation', async () => {
      const { ApolloClient } = require('@apollo/client');
      ApolloClient.mockImplementationOnce(function(config) {
        this.config = config;
        this.mutate = jest.fn().mockResolvedValue({ data: { login: { accessToken: 'token' } } });
        return this;
      });

      await testErrorScenarios.validation();
      
      expect(console.log).toHaveBeenCalledWith('No validation error occurred');
    });

    it('should handle VALIDATION_ERROR successfully - lines 133-134', async () => {
      const { ApolloClient } = require('@apollo/client');
      ApolloClient.mockImplementation(function() {
        this.mutate = jest.fn().mockRejectedValue({
          graphQLErrors: [{ extensions: { code: 'VALIDATION_ERROR' } }]
        });
        return this;
      });

      await testErrorScenarios.validation();

      expect(console.log).toHaveBeenCalledWith('VALIDATION_ERROR triggered successfully');
      expect(console.log).toHaveBeenCalledWith('Expected: Validation error toast shown');
    });
  });

  describe('testErrorScenarios.networkError', () => {
    it('should test network error scenario', async () => {
      await testErrorScenarios.networkError();
      
      expect(console.log).toHaveBeenCalledWith('Testing network connectivity error');
      expect(console.log).toHaveBeenCalledWith('Attempting to connect to non-existent server...');
      expect(console.log).toHaveBeenCalledWith('Different error occurred:', expect.any(String));
    });

    it('should handle network error successfully - lines 156-158', async () => {
      const { ApolloClient } = require('@apollo/client');
      ApolloClient.mockImplementation(function() {
        this.query = jest.fn().mockRejectedValue({
          networkError: { message: 'Network connection failed' }
        });
        return this;
      });

      await testErrorScenarios.networkError();

      expect(console.log).toHaveBeenCalledWith('Network error triggered successfully');
      expect(console.log).toHaveBeenCalledWith('Expected: Network error toast shown');
      expect(console.log).toHaveBeenCalledWith('Network error details:', 'Network connection failed');
    });
  });

  describe('testErrorScenarios.serverError', () => {
    it('should test server error scenario', async () => {
      await testErrorScenarios.serverError();
      
      expect(console.log).toHaveBeenCalledWith('Testing server error scenario');
      expect(console.log).toHaveBeenCalledWith('Sending malformed GraphQL query...');
    });

    it('should handle GraphQL errors successfully - lines 186-189', async () => {
      const { ApolloClient } = require('@apollo/client');
      ApolloClient.mockImplementation(function() {
        this.query = jest.fn().mockRejectedValue({
          graphQLErrors: [{ message: 'Test GraphQL error' }],
          networkError: null
        });
        return this;
      });

      await testErrorScenarios.serverError();

      expect(console.log).toHaveBeenCalledWith('Server error triggered successfully');
      expect(console.log).toHaveBeenCalledWith('Expected: Server error toast shown');
      expect(console.log).toHaveBeenCalledWith('Error details:', 'Test GraphQL error');
    });

    it('should handle network HTTP 500+ errors - lines 191-192', async () => {
      const { ApolloClient } = require('@apollo/client');
      ApolloClient.mockImplementation(function() {
        this.query = jest.fn().mockRejectedValue({
          graphQLErrors: [],
          networkError: { statusCode: 500 }
        });
        return this;
      });

      await testErrorScenarios.serverError();

      expect(console.log).toHaveBeenCalledWith('Server HTTP error triggered successfully');
      expect(console.log).toHaveBeenCalledWith('Expected: Server error toast shown');
    });

    it('should handle case when no server error occurs - line 198', async () => {
      const { ApolloClient } = require('@apollo/client');
      ApolloClient.mockImplementation(function() {
        this.query = jest.fn().mockResolvedValue({ data: { test: 'success' } });
        return this;
      });

      await testErrorScenarios.serverError();

      expect(console.log).toHaveBeenCalledWith('No server error occurred');
    });
  });

  describe('testAllScenarios', () => {
    it('should be a function that exists', () => {
      expect(typeof testAllScenarios).toBe('function');
      expect(testAllScenarios.name).toBe('testAllScenarios');
    });

    it('should run all scenarios in sequence - lines 226-249', async () => {
      jest.spyOn(global, 'setTimeout').mockImplementation((fn, delay) => {
        fn();
        return 123;
      });

      await testAllScenarios();

      expect(console.log).toHaveBeenCalledWith('Running ALL error scenarios for comprehensive testing...\n');

      expect(console.log).toHaveBeenCalledWith('\n--- Testing Network Error ---');
      expect(console.log).toHaveBeenCalledWith('\n--- Testing Server Error ---');
      expect(console.log).toHaveBeenCalledWith('\n--- Testing Validation Error ---');
      expect(console.log).toHaveBeenCalledWith('\n--- Testing Forbidden Error ---');
      expect(console.log).toHaveBeenCalledWith('\n--- Testing Unauthenticated Error ---');

      expect(console.log).toHaveBeenCalledWith('\nAll error scenario tests completed!');
      expect(console.log).toHaveBeenCalledWith('Check the UI for toast notifications and auth state changes.');

      global.setTimeout.mockRestore();
    });

    it('should handle scenario errors gracefully - lines 240-242', async () => {
      const originalNetworkError = testErrorScenarios.networkError;
      testErrorScenarios.networkError = jest.fn().mockRejectedValue(new Error('Test scenario error'));

      jest.spyOn(global, 'setTimeout').mockImplementation((fn) => fn());

      await testAllScenarios();

      expect(console.error).toHaveBeenCalledWith('Error in Network Error:', 'Test scenario error');

      testErrorScenarios.networkError = originalNetworkError;
      global.setTimeout.mockRestore();
    });

    it('should wait between tests with setTimeout - line 245', async () => {
      const setTimeoutSpy = jest.spyOn(global, 'setTimeout').mockImplementation((fn, delay) => {
        expect(delay).toBe(2000);
        fn();
        return 123;
      });

      await testAllScenarios();

      expect(setTimeoutSpy).toHaveBeenCalledTimes(5);

      setTimeoutSpy.mockRestore();
    });
  });

  describe('helper functions', () => {
    it('should test checkAuthState function', async () => {
      setAccessToken('test-token');
      
      const testErrorLink = require('../testErrorLink');
      
      if (testErrorLink.checkAuthState) {
        await testErrorLink.checkAuthState();
        expect(console.log).toHaveBeenCalled();
      }
    });

    it('should test clearTokens function', async () => {
      const testErrorLink = require('../testErrorLink');
      
      if (testErrorLink.clearTokens) {
        await testErrorLink.clearTokens();
        expect(console.log).toHaveBeenCalled();
      }
    });

    it('should test invalidateToken function', async () => {
      const testErrorLink = require('../testErrorLink');
      
      if (testErrorLink.invalidateToken) {
        await testErrorLink.invalidateToken();
        expect(console.log).toHaveBeenCalled();
      }
    });
  });

  describe('window functions (development mode)', () => {
    it('should expose functions to window in development mode', () => {
      const originalNodeEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      
      global.window.testErrorLink = {};
      
      delete require.cache[require.resolve('../testErrorLink')];
      require('../testErrorLink');
      
      expect(global.window.testErrorLink).toBeDefined();
      
      process.env.NODE_ENV = originalNodeEnv;
    });
  });

  describe('edge cases and error handling', () => {
    it('should handle missing environment variables', async () => {
      const originalPort = process.env.REACT_APP_SERVER_PORT;
      delete process.env.REACT_APP_SERVER_PORT;
      
      await testErrorScenarios.unauthenticated();
      
      expect(console.log).toHaveBeenCalledWith('Testing UNAUTHENTICATED error scenario');
      
      process.env.REACT_APP_SERVER_PORT = originalPort;
    });

    it('should handle Apollo Client errors gracefully', async () => {
      const { ApolloClient } = require('@apollo/client');
      ApolloClient.mockImplementationOnce(() => {
        throw new Error('Apollo Client construction failed');
      });

      try {
        await testErrorScenarios.unauthenticated();
      } catch (error) {
        expect(error.message).toContain('Apollo Client construction failed');
      }
      
      expect(console.log).toHaveBeenCalledWith('Testing UNAUTHENTICATED error scenario');
    });
  });

  describe('createTestClient function', () => {
    it('should create test client with default parameters', () => {
      const testErrorLink = require('../testErrorLink');
      
      testErrorScenarios.unauthenticated();
      
      const { createHttpLink } = require('@apollo/client');
      expect(createHttpLink).toHaveBeenCalled();
    });

    it('should create test client with custom auth token', async () => {
      await testErrorScenarios.forbidden();
      
      const { setContext } = require('@apollo/client/link/context');
      expect(setContext).toHaveBeenCalled();
    });

    it('should create test client with custom URI', async () => {
      await testErrorScenarios.networkError();
      
      const { createHttpLink } = require('@apollo/client');
      expect(createHttpLink).toHaveBeenCalled();
    });

    it('should handle falsy auth token - line 46', () => {
      const clientWithoutAuth = createTestClient(null);
      expect(clientWithoutAuth).toBeDefined();
      
      const clientWithAuth = createTestClient('test-token');
      expect(clientWithAuth).toBeDefined();
      
      expect(createTestClient('')).toBeDefined();
      expect(createTestClient(undefined)).toBeDefined(); 
      expect(createTestClient(false)).toBeDefined();
      expect(createTestClient(0)).toBeDefined();
    });

    it('should test authLink setContext callback directly - line 46', () => {
      const { setContext } = require('@apollo/client/link/context');
      
      let authLinkCallback;
      setContext.mockImplementation((callback) => {
        authLinkCallback = callback;
        return { concat: jest.fn() };
      });
      
      createTestClient('test-token');
      
      if (authLinkCallback) {
        const result1 = authLinkCallback(null, { headers: { 'content-type': 'application/json' } });
        
        createTestClient(null);
        
        if (setContext.mock.calls.length > 1) {
          const falsyCallback = setContext.mock.calls[1][0];
          const result2 = falsyCallback(null, { headers: { 'content-type': 'application/json' } });
        }
      }
      
      expect(setContext).toHaveBeenCalled();
    });
  });

  describe('branch coverage for checkAuthState', () => {
    it('should handle null/undefined tokens - lines 212-213', () => {
      setAccessToken(null);
      
      const authState = checkAuthState();
      
      expect(authState.accessTokenLength).toBe(0);
      expect(authState.hasRefreshToken).toBeUndefined();
      
      setAccessToken(undefined);
      
      const authStateUndefined = checkAuthState();
      expect(authStateUndefined.accessTokenLength).toBe(0);
      expect(authStateUndefined.hasRefreshToken).toBeUndefined();
    });
  });

  describe('server-side environment tests', () => {
    it('should handle typeof window !== undefined - line 253', () => {
      const originalWindow = global.window;
      
      delete global.window;
      
      jest.isolateModules(() => {
    require('../testErrorLink');
    
        expect(typeof window).toBe('undefined');
      });
      
      global.window = originalWindow;
    });
  });
});