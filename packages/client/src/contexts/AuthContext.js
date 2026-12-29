import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useQuery, useMutation, gql } from '@apollo/client';
import { jwtDecode } from 'jwt-decode';
import { toaster } from 'baseui/toast';
import { setGlobalLogout } from '../apollo/authLink';
import {
  setAccessToken,
  clearAccessToken,
  purgeLegacyTokens,
} from '../apollo/tokenStore';
import '../i18n';
import useLanguage from '../hooks/use-language';

const ME_QUERY = gql`
  query Me {
    me {
      id
      firstName
      lastName
      middleName
      email
      isEmailVerified
      familyId
      roleInFamily
      language
      lastLoginAt
      createdAt
      telegram {
        isLinked
        username
        linkedAt
      }
    }
  }
`;

const LOGIN_MUTATION = gql`
  mutation Login($input: LoginInput!) {
    login(input: $input) {
      accessToken
      user {
        id
        firstName
        lastName
        middleName
        email
        familyId
        roleInFamily
        language
      }
    }
  }
`;

const REFRESH_MUTATION = gql`
  mutation RefreshToken {
    refreshToken {
      accessToken
    }
  }
`;

const LOGOUT_MUTATION = gql`
  mutation Logout {
    logout
  }
`;

const AuthContext = createContext({
  user: null,
  family: null,
  isAuthenticated: false,
  isLoading: true,
  login: () => {},
  logout: () => {},
  error: null,
});

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

const tokenExpiry = token => {
  try {
    return jwtDecode(token).exp || null;
  } catch (error) {
    console.error('Error decoding token:', error);
    return null;
  }
};

const REFRESH_AHEAD_MS = 60 * 1000;
const MIN_REFRESH_DELAY_MS = 5 * 1000;

export const AuthProvider = ({ children }) => {
  const [isRestoring, setIsRestoring] = useState(true);
  const [error, setError] = useState(null);

  // The access token is in memory only (see tokenStore); a reload starts without one and asks the
  // refresh cookie for a new one
  const [hasValidToken, setHasValidToken] = useState(false);
  const [accessExpiry, setAccessExpiry] = useState(null);

  const applyAccessToken = token => {
    setAccessToken(token);
    setAccessExpiry(tokenExpiry(token));
    setHasValidToken(true);
  };

  const { data: userData, loading: userLoading, refetch: refetchUser } = useQuery(ME_QUERY, {
    skip: !hasValidToken,
    errorPolicy: 'all',
    onCompleted: () => {
      setError(null);
    },
    onError: error => {
      setError(error.message);
      if (error.graphQLErrors?.some(e => e.extensions?.code === 'UNAUTHENTICATED')) {
        handleLogout();
      }
    },
  });

  const user = userData?.me || null;

  const { setLanguage } = useLanguage();
  // A ref keeps the effect from re-running when setLanguage changes identity: it would re-apply the
  // server language over a choice the user has just made, before the saved value comes back
  const setLanguageRef = useRef(setLanguage);
  setLanguageRef.current = setLanguage;
  useEffect(() => {
    if (user?.language) {
      setLanguageRef.current(user.language);
    }
  }, [user?.id, user?.language]);

  const [loginMutation] = useMutation(LOGIN_MUTATION, {
    onCompleted: data => {
      applyAccessToken(data.login.accessToken);
      setError(null);

      toaster.positive('Successfully logged in!');
    },
    onError: error => {
      console.error('Login error:', error);
      setError(error.message);

      const errorCode = error.graphQLErrors?.[0]?.extensions?.code;
      const errorMessage = error.message || error.graphQLErrors?.[0]?.message;

      if (errorCode === 'INVALID_CREDENTIALS' || errorMessage?.includes('Invalid email or password')) {
        toaster.negative('Invalid email or password');
      } else if (errorCode === 'EMAIL_NOT_VERIFIED') {
        toaster.info('Email verification required');
      } else {
        toaster.negative('Login error. Try again later.');
      }
    },
  });

  const [logoutMutation] = useMutation(LOGOUT_MUTATION, {
    onCompleted: () => {
      handleLogout();
    },
    onError: error => {
      console.error('Logout error:', error);
      handleLogout();
    },
  });

  const [refreshMutation] = useMutation(REFRESH_MUTATION);

  // Trades the refresh cookie for a new access token; rejects when the cookie is missing, expired
  // or revoked
  const refreshSession = async () => {
    const { data } = await refreshMutation();
    const token = data?.refreshToken?.accessToken;
    if (!token) {
      throw new Error('No access token in the refresh response');
    }
    applyAccessToken(token);
  };

  const login = async (email, password, preAuthData = null) => {
    try {
      setError(null);

      if (!preAuthData) {
        clearAccessToken();
        setHasValidToken(false);
      }

      if (preAuthData) {
        applyAccessToken(preAuthData.accessToken);
        setIsRestoring(false);

        return true;
      } else {
        // Traditional login
        // With onError set, Apollo resolves a failed mutation with { errors } instead of
        // rejecting, so the result has to be checked or the caller thinks the login worked.
        const result = await loginMutation({
          variables: {
            input: {
              email,
              password,
            },
          },
        });
        if (result?.errors || !result?.data?.login) {
          throw result?.errors || new Error('Login failed');
        }

        return true;
      }
    } catch (error) {
      console.error('Login failed:', error);
      throw error;
    }
  };

  const handleLogout = () => {
    clearAccessToken();

    setHasValidToken(false);
    setAccessExpiry(null);
    setError(null);
  };

  const logout = useCallback(async () => {
    await logoutMutation();
  }, [logoutMutation]);

  // On load: remove tokens an earlier version left in localStorage, then restore the session from
  // the refresh cookie. A ref keeps a remounted provider from spending the cookie twice: a refresh
  // token is single-use.
  const restoreStarted = useRef(false);
  useEffect(() => {
    if (restoreStarted.current) {
      return;
    }
    restoreStarted.current = true;
    purgeLegacyTokens();
    refreshSession()
      .catch(() => handleLogout())
      .finally(() => setIsRestoring(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshSessionRef = useRef(refreshSession);
  refreshSessionRef.current = refreshSession;
  useEffect(() => {
    if (!hasValidToken || !accessExpiry) {
      return undefined;
    }
    const delay = Math.max(accessExpiry * 1000 - Date.now() - REFRESH_AHEAD_MS, MIN_REFRESH_DELAY_MS);
    const timer = setTimeout(() => {
      refreshSessionRef.current().catch(() => handleLogout());
    }, delay);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasValidToken, accessExpiry]);

  const isLoading = isRestoring || (hasValidToken && userLoading);

  useEffect(() => {
    setGlobalLogout(handleLogout);
    console.log('Registered logout function with Apollo errorLink');

    return () => {
      setGlobalLogout(null);
    };
  }, []);

  const value = {
    user,
    family: null,
    isAuthenticated: hasValidToken && (!!user || userLoading),
    isLoading,
    login,
    logout,
    refetchUser,
    error,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;
