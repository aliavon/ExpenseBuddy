import { setContext } from '@apollo/client/link/context';
import { onError } from '@apollo/client/link/error';
import { from } from '@apollo/client';
import { toaster } from 'baseui/toast';

import i18n from '../i18n';
import routes, { authPaths } from '../constants/routes';
import { getAccessToken, clearAccessToken } from './tokenStore';

export const authContextFn = (_, { headers }) => {
  const token = getAccessToken();

  return {
    headers: {
      ...headers,
      ...(token && { authorization: `Bearer ${token}` }),
    },
  };
};

const authLink = setContext(authContextFn);

/**
 * Global logout function that can be called from errorLink
 * This will be set by AuthProvider when it initializes
 */
let globalLogoutFn = null;

export const setGlobalLogout = logoutFn => {
  globalLogoutFn = logoutFn;
};

export const getGlobalLogout = () => globalLogoutFn;

export const handleAuthError = () => {
  console.log('Handling authentication error...');

  clearAccessToken();

  // Call global logout function if available
  if (globalLogoutFn) {
    try {
      globalLogoutFn();
      console.log('Called global logout function');
    } catch (error) {
      console.error('Error calling global logout:', error);
    }
  }

  const currentPath = window.location.pathname;
  if (!authPaths.some(path => currentPath.startsWith(path))) {
    console.log('Redirecting to login...');

    setTimeout(() => {
      window.location.href = routes.login;
    }, 1000);
  }
};

export const errorHandlerFn = ({ graphQLErrors, networkError, operation, _forward }) => {
  const skipOperations = [
    'Login',
    'Register',
    'Logout',
    'RefreshToken',
    'Me',
  ];
  if (skipOperations.includes(operation.operationName)) {
    console.log(`Skipping global error handler for ${operation.operationName} operation`);
    return;
  }

  if (graphQLErrors) {
    graphQLErrors.forEach(({ message, locations, path, extensions }) => {
      console.error(
        `[GraphQL error]: Message: ${message}, Location: ${locations}, Path: ${path}, Operation: ${operation.operationName}`
      );

      switch (extensions?.code) {
      case 'UNAUTHENTICATED':
        console.warn('Authentication error - user needs to login');

        toaster.negative(
          i18n.t('errors.link.authRequired'),
          { autoHideDuration: 6000 }
        );

        handleAuthError();
        break;

      case 'FORBIDDEN':
        console.warn('Authorization error - insufficient permissions');

        toaster.negative(
          i18n.t('errors.link.forbidden'),
          { autoHideDuration: 5000 }
        );

        break;

      case 'VALIDATION_ERROR':
        console.warn('Validation error:', message);

        toaster.negative(
          i18n.t('errors.link.validation', { message }),
          { autoHideDuration: 4000 }
        );
        break;

      case 'RATE_LIMITED':
        console.warn('Rate limit exceeded');

        toaster.warning(
          i18n.t('errors.link.rateLimited'),
          { autoHideDuration: 6000 }
        );
        break;

      case 'EMAIL_CHANGE_REQUEST_FAILED':
      case 'EMAIL_CHANGE_CONFIRMATION_FAILED':
      case 'PASSWORD_RESET_FAILED':
        console.warn('Authentication operation failed:', message);

        toaster.negative(
          message || i18n.t('errors.link.authOperationFailed'),
          { autoHideDuration: 6000 }
        );
        break;

      case 'FAMILY_OPERATION_FAILED':
        console.warn('Family operation failed:', message);

        toaster.negative(
          message || i18n.t('errors.link.familyOperationFailed'),
          { autoHideDuration: 5000 }
        );
        break;

      case 'INTERNAL_SERVER_ERROR':
        console.error('Server error:', message);

        toaster.negative(
          i18n.t('errors.link.serverError'),
          { autoHideDuration: 5000 }
        );
        break;

      default:
        console.warn('Unhandled GraphQL error:', message);

        if (message && !message.includes('duplicate') && !message.includes('not found')) {
          toaster.negative(
            message.length > 100 ? i18n.t('errors.link.genericError') : message,
            { autoHideDuration: 4000 }
          );
        }
        break;
      }
    });
  }

  if (networkError) {
    console.error('[Network error]:', networkError);

    if (networkError.statusCode === 401) {
      console.warn('Network authentication error (401)');

      toaster.negative(
        i18n.t('errors.link.sessionExpired'),
        { autoHideDuration: 6000 }
      );

      handleAuthError();
    } else if (networkError.statusCode === 403) {
      console.warn('Network authorization error (403)');

      toaster.negative(
        i18n.t('errors.link.forbidden'),
        { autoHideDuration: 5000 }
      );
    } else if (networkError.statusCode >= 500) {
      console.error('Server error:', networkError);

      toaster.negative(
        i18n.t('errors.link.serverErrorStatus', { status: networkError.statusCode }),
        { autoHideDuration: 6000 }
      );
    } else if (networkError.name === 'NetworkError' || !navigator.onLine) {
      console.error('Network connectivity error');

      toaster.warning(
        i18n.t('errors.link.offline'),
        { autoHideDuration: 8000 }
      );
    } else {
      console.error('Unhandled network error:', networkError);

      toaster.negative(
        i18n.t('errors.link.connection'),
        { autoHideDuration: 4000 }
      );
    }
  }
};

const errorLink = onError(errorHandlerFn);

const combinedAuthLink = from([errorLink, authLink]);

export default combinedAuthLink;
