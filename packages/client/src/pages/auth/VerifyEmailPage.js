import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useMutation } from '@apollo/client';
import { Block } from 'baseui/block';
import { Button, SIZE } from 'baseui/button';
import { HeadingXLarge, ParagraphMedium } from 'baseui/typography';
import { toaster } from 'baseui/toast';
import { Spinner } from 'baseui/spinner';
import { useTranslation } from 'react-i18next';

import { VERIFY_EMAIL_MUTATION } from '../../gql/auth';

const VerifyEmailPage = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [verificationStatus, setVerificationStatus] = useState('verifying'); // verifying | success | error

  const token = searchParams.get('token');

  const [verifyEmail] = useMutation(VERIFY_EMAIL_MUTATION, {
    onCompleted: data => {
      if (data.verifyEmail) {
        setVerificationStatus('success');
        toaster.positive(t('auth.verifyEmail.successToast'));
      } else {
        setVerificationStatus('error');
        toaster.negative(t('auth.verifyEmail.failedToast'));
      }
    },
    onError: error => {
      console.error('Email verification error:', error);
      setVerificationStatus('error');

      if (error.message.includes('Invalid or expired')) {
        toaster.negative(t('auth.verifyEmail.expiredToast'));
      } else {
        toaster.negative(t('auth.verifyEmail.failedToast'));
      }
    },
  });

  useEffect(() => {
    if (!token) {
      setVerificationStatus('error');
      toaster.negative(i18n.t('auth.verifyEmail.missingToken'));
      return;
    }

    // Start verification process
    verifyEmail({
      variables: { token },
    });
  }, [token, verifyEmail, i18n]);

  const handleGoToLogin = () => {
    navigate('/auth/login');
  };

  const renderContent = () => {
    switch (verificationStatus) {
    case 'verifying':
      return (
        <Block textAlign="center">
          <Spinner size={SIZE.medium} />
          <HeadingXLarge marginTop="scale600" marginBottom="scale400">
            {t('auth.verifyEmail.verifyingTitle')}
          </HeadingXLarge>
          <ParagraphMedium color="contentSecondary">
            {t('auth.verifyEmail.verifyingText')}
          </ParagraphMedium>
        </Block>
      );

    case 'success':
      return (
        <Block textAlign="center">
          <Block
            marginBottom="scale600"
            fontSize="48px"
            color="positive"
          >
            ✅
          </Block>
          <HeadingXLarge marginBottom="scale400" color="positive">
            {t('auth.verifyEmail.successTitle')}
          </HeadingXLarge>
          <ParagraphMedium color="contentSecondary" marginBottom="scale600">
            {t('auth.verifyEmail.successText')}
          </ParagraphMedium>
          <Button
            size={SIZE.large}
            onClick={handleGoToLogin}
            overrides={{ Root: { style: { width: '200px' } } }}
          >
            {t('auth.verifyEmail.goToLogin')}
          </Button>
        </Block>
      );

    case 'error':
      return (
        <Block textAlign="center">
          <Block
            marginBottom="scale600"
            fontSize="48px"
            color="negative"
          >
            ❌
          </Block>
          <HeadingXLarge marginBottom="scale400" color="negative">
            {t('auth.verifyEmail.failTitle')}
          </HeadingXLarge>
          <ParagraphMedium color="contentSecondary" marginBottom="scale600">
            {t('auth.verifyEmail.failText')}
          </ParagraphMedium>
          <Block>
            <Button
              size={SIZE.large}
              onClick={handleGoToLogin}
              overrides={{ Root: { style: { width: '200px', marginRight: '12px' } } }}
            >
              {t('auth.verifyEmail.goToLogin')}
            </Button>
            <Link to="/auth/register">
              <Button
                kind="secondary"
                size={SIZE.large}
                overrides={{ Root: { style: { width: '200px' } } }}
              >
                {t('auth.verifyEmail.registerAgain')}
              </Button>
            </Link>
          </Block>
        </Block>
      );

    default:
      return null;
    }
  };

  return (
    <Block
      display="flex"
      justifyContent="center"
      alignItems="center"
      minHeight="100vh"
      backgroundColor="primary50"
      padding="scale600"
    >
      <Block
        width="500px"
        maxWidth="90vw"
        backgroundColor="backgroundPrimary"
        borderRadius="scale300"
        boxShadow="0 4px 6px rgba(0, 0, 0, 0.1)"
        padding="scale800"
      >
        {renderContent()}
      </Block>
    </Block>
  );
};

export default VerifyEmailPage;
