import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Block } from 'baseui/block';
import { Spinner } from 'baseui/spinner';
import { HeadingMedium } from 'baseui/typography';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../contexts/AuthContext';

// Loading component
const LoadingSpinner = () => {
  const { t } = useTranslation();

  return (
    <Block
      display="flex"
      justifyContent="center"
      alignItems="center"
      height="100vh"
      flexDirection="column"
    >
      <Spinner size={48} />
      <HeadingMedium marginTop="scale600">
        {t('common.loading')}
      </HeadingMedium>
    </Block>
  );
};

// Component for protected routes
const ProtectedRoute = ({
  children,
  requiredRole = null,
  fallback = null,
}) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  const { t } = useTranslation();

  // Show loading while determining authentication status
  if (isLoading) {
    return <LoadingSpinner />;
  }

  // If not authenticated, redirect to login
  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        state={{ from: location.pathname }}
        replace
      />
    );
  }

  // Check role if required
  if (requiredRole && user?.roleInFamily !== requiredRole) {
    // Can add role hierarchy check
    const roleHierarchy = ['MEMBER', 'ADMIN', 'OWNER'];
    const userRoleIndex = roleHierarchy.indexOf(user?.roleInFamily);
    const requiredRoleIndex = roleHierarchy.indexOf(requiredRole);

    // If user role is below required
    if (userRoleIndex < requiredRoleIndex) {
      return fallback || (
        <Block
          display="flex"
          justifyContent="center"
          alignItems="center"
          height="100vh"
          flexDirection="column"
          backgroundColor="negative50"
          padding="scale600"
        >
          <HeadingMedium color="negative">
            {t('auth.accessDenied')}
          </HeadingMedium>
        </Block>
      );
    }
  }

  // If everything is ok, show content
  return children;
};

export default ProtectedRoute;
