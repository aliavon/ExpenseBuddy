import React, { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Block } from 'baseui/block';

import ProtectedRoute from '../components/auth/ProtectedRoute';
import routes from '../constants/routes';
import { useAuth } from '../contexts/AuthContext';

// each page is its own chunk, fetched when its route opens
const AddPurchasesComponent = lazy(() => import('../components/AddPurchasesComponent'));
const ViewPurchasesComponent = lazy(() => import('../components/ViewPurchasesComponent'));
const FamilyIncome = lazy(() => import('../components/FamilyIncome'));
const LoginPage = lazy(() => import('../pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('../pages/auth/RegisterPage'));
const RequestPasswordResetPage = lazy(() => import('../pages/auth/RequestPasswordResetPage'));
const ResetPasswordPage = lazy(() => import('../pages/auth/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('../pages/auth/VerifyEmailPage'));
const ConfirmEmailChangePage = lazy(() => import('../pages/auth/ConfirmEmailChangePage'));
const FamilyInvitationPage = lazy(() => import('../pages/auth/FamilyInvitationPage'));
const FamilySetupPage = lazy(() => import('../pages/family/FamilySetupPage'));
const FamilyDashboard = lazy(() => import('../pages/family/FamilyDashboard'));
const InventoryPage = lazy(() => import('../pages/inventory/InventoryPage'));
const ShoppingListsPage = lazy(() => import('../pages/shoppingLists/ShoppingListsPage'));
const ShoppingListDetailPage = lazy(() => import('../pages/shoppingLists/ShoppingListDetailPage'));

const RootRoutes = () => {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Programmatic redirect for users without familyId
  useEffect(() => {
    if (isAuthenticated && user && (!user.familyId || user.familyId === null)) {
      // Only redirect if we're not already on auth or family-setup pages
      const currentPath = location.pathname;
      if (!currentPath.startsWith('/auth') && currentPath !== '/family-setup') {
        navigate('/family-setup', { replace: true });
      }
    }
  }, [
    isAuthenticated,
    user,
    navigate,
    location,
  ]);

  return (
    <Block
      display="flex"
      padding={isAuthenticated ? 'scale700' : '0'}
      width="100%"
      minWidth="0"
      overrides={{ Block: { style: { boxSizing: 'border-box', overflowX: 'auto', flex: '1 1 auto', minHeight: 0 } } }}
    >
      <Suspense fallback={null}>
        <Routes>
          {/* Public routes - Auth */}
          <Route
            path={routes.login}
            element={<LoginPage />}
          />
          <Route
            path={routes.authLogin}
            element={<LoginPage />}
          />
          <Route
            path={routes.register}
            element={<RegisterPage />}
          />
          <Route
            path={routes.requestReset}
            element={<RequestPasswordResetPage />}
          />
          <Route
            path={routes.resetPassword}
            element={<ResetPasswordPage />}
          />
          <Route
            path={routes.verifyEmail}
            element={<VerifyEmailPage />}
          />
          <Route
            path={routes.confirmEmailChange}
            element={<ConfirmEmailChangePage />}
          />
          <Route
            path={routes.familyInvitation}
            element={<FamilyInvitationPage />}
          />
          {/* Family Setup - protected but for users without family */}
          <Route
            path="/family-setup"
            element={(
              <ProtectedRoute>
                <FamilySetupPage />
              </ProtectedRoute>
            )}
          />

          {/* Protected routes */}
          <Route
            path="/add"
            element={(
              <ProtectedRoute>
                <AddPurchasesComponent />
              </ProtectedRoute>
            )}
          />
          <Route
            path="/view"
            element={(
              <ProtectedRoute>
                <ViewPurchasesComponent />
              </ProtectedRoute>
            )}
          />
          <Route
            path="/income"
            element={(
              <ProtectedRoute>
                <FamilyIncome />
              </ProtectedRoute>
            )}
          />
          <Route
            path="/family"
            element={(
              <ProtectedRoute>
                <FamilyDashboard />
              </ProtectedRoute>
            )}
          />
          <Route
            path={routes.inventory}
            element={(
              <ProtectedRoute>
                <InventoryPage />
              </ProtectedRoute>
            )}
          />
          <Route
            path={routes.shoppingLists}
            element={(
              <ProtectedRoute>
                <ShoppingListsPage />
              </ProtectedRoute>
            )}
          />
          <Route
            path={routes.shoppingListDetail}
            element={(
              <ProtectedRoute>
                <ShoppingListDetailPage />
              </ProtectedRoute>
            )}
          />

          {/* Default redirect */}
          <Route
            path="/"
            element={
              isAuthenticated ? (
                <Navigate
                  to="/add"
                  replace
                />
              ) : (
                <Navigate
                  to="/login"
                  replace
                />
              )
            }
          />

          {/* Catch all - redirect to home */}
          <Route
            path="*"
            element={<Navigate
              to="/"
              replace
            />}
          />
        </Routes>
      </Suspense>
    </Block>
  );
};

export default RootRoutes;
