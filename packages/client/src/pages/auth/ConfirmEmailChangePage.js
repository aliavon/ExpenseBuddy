import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useMutation } from '@apollo/client';
import { Block } from 'baseui/block';
import { HeadingLarge, ParagraphMedium } from 'baseui/typography';
import { Button } from 'baseui/button';
import { Spinner } from 'baseui/spinner';
import { toaster } from 'baseui/toast';
import { useTranslation } from 'react-i18next';

import { CONFIRM_EMAIL_CHANGE_MUTATION } from '../../gql/auth';
import { useAuth } from '../../contexts/AuthContext';

const ConfirmEmailChangePage = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [status, setStatus] = useState('loading'); // loading, success, error
  const [errorMessage, setErrorMessage] = useState('');
  const [isMissingToken, setIsMissingToken] = useState(false);

  const [confirmEmailChange] = useMutation(CONFIRM_EMAIL_CHANGE_MUTATION, {
    onCompleted: async () => {
      setStatus('success');
      toaster.positive(t('auth.confirmEmailChange.successToast'));

      // Logout user to clear old authentication with previous email
      try {
        await logout();
      } catch (error) {
        console.warn('Logout error during email change:', error);
        // Continue anyway - user will be redirected to login
      }

      // Redirect to login after a delay
      setTimeout(() => {
        navigate('/login');
      }, 2000);
    },
    onError: error => {
      console.error('Email change confirmation error:', error);
      setStatus('error');
      setErrorMessage(error.message);
      toaster.negative(t('auth.confirmEmailChange.failedToast', { message: error.message }));
    },
  });

  useEffect(() => {
    const token = searchParams.get('token');

    if (!token) {
      setStatus('error');
      setIsMissingToken(true);
      return;
    }

    // Automatically confirm email change
    confirmEmailChange({
      variables: { token },
    });
  }, [searchParams, confirmEmailChange]);

  const handleReturnToLogin = () => {
    navigate('/login');
  };

  return (
    <Block
      display="flex"
      flexDirection="column"
      alignItems="center"
      justifyContent="center"
      minHeight="100vh"
      padding="scale800"
    >
      <Block
        backgroundColor="backgroundSecondary"
        padding="scale800"
        borderRadius="scale300"
        maxWidth="500px"
        textAlign="center"
      >
        {status === 'loading' && (
          <>
            <Spinner size="scale1200" />
            <HeadingLarge marginTop="scale600" marginBottom="scale400">
              {t('auth.confirmEmailChange.loadingTitle')}
            </HeadingLarge>
            <ParagraphMedium color="contentSecondary">
              {t('auth.confirmEmailChange.loadingText')}
            </ParagraphMedium>
          </>
        )}

        {status === 'success' && (
          <>
            <Block fontSize="60px" marginBottom="scale600">
              ✅
            </Block>
            <HeadingLarge marginBottom="scale400" color="positive">
              {t('auth.confirmEmailChange.successTitle')}
            </HeadingLarge>
            <ParagraphMedium marginBottom="scale600" color="contentSecondary">
              {t('auth.confirmEmailChange.successText')}
            </ParagraphMedium>
            <Button onClick={handleReturnToLogin}>
              {t('auth.confirmEmailChange.goToLogin')}
            </Button>
          </>
        )}

        {status === 'error' && (
          <>
            <Block fontSize="60px" marginBottom="scale600">
              ❌
            </Block>
            <HeadingLarge marginBottom="scale400" color="negative">
              {t('auth.confirmEmailChange.failTitle')}
            </HeadingLarge>
            <ParagraphMedium marginBottom="scale600" color="contentSecondary">
              {errorMessage || (isMissingToken
                ? t('auth.confirmEmailChange.missingToken')
                : t('auth.confirmEmailChange.failText'))}
            </ParagraphMedium>
            <Block>
              <Button
                onClick={handleReturnToLogin} kind="secondary"
                size="compact">
                {t('auth.confirmEmailChange.goToLogin')}
              </Button>
            </Block>
          </>
        )}
      </Block>
    </Block>
  );
};

export default ConfirmEmailChangePage;
