import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useMutation } from '@apollo/client';
import { Block } from 'baseui/block';
import { HeadingLarge, ParagraphMedium } from 'baseui/typography';
import { Button } from 'baseui/button';
import { Spinner } from 'baseui/spinner';
import { toaster } from 'baseui/toast';
import { useTranslation } from 'react-i18next';

import { ACCEPT_FAMILY_INVITATION_MUTATION } from '../../gql/family';
import { useAuth } from '../../contexts/AuthContext';
import routes from '../../constants/routes';

const KNOWN_ERRORS = [
  'TOKEN_EXPIRED',
  'INVALID_TOKEN',
  'FORBIDDEN',
  'ALREADY_IN_FAMILY',
  'FAMILY_NOT_FOUND',
];

const FamilyInvitationPage = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, refetchUser } = useAuth();
  const [status, setStatus] = useState('loading'); // loading, success, error
  const [errorKey, setErrorKey] = useState('generic');
  const token = searchParams.get('token');
  // the effect runs again when the session finishes loading; the token must be spent only once
  const started = useRef(false);

  const [acceptInvitation] = useMutation(ACCEPT_FAMILY_INVITATION_MUTATION);

  useEffect(() => {
    if (!token || !isAuthenticated || started.current) {
      return undefined;
    }
    started.current = true;
    let timer;

    acceptInvitation({ variables: { token } })
      .then(async () => {
        setStatus('success');
        toaster.positive(t('auth.familyInvitation.toast'));
        await refetchUser();
        timer = setTimeout(() => navigate('/family'), 1500);
      })
      .catch(error => {
        const code = error.graphQLErrors?.[0]?.extensions?.code;
        setErrorKey(KNOWN_ERRORS.includes(code) ? code : 'generic');
        setStatus('error');
      });

    return () => clearTimeout(timer);
  }, [token, isAuthenticated]); // eslint-disable-line react-hooks/exhaustive-deps

  let content;
  if (!token) {
    content = (
      <>
        <HeadingLarge>{t('auth.familyInvitation.failTitle')}</HeadingLarge>
        <ParagraphMedium>{t('auth.familyInvitation.missingToken')}</ParagraphMedium>
      </>
    );
  } else if (!isAuthenticated) {
    content = (
      <>
        <HeadingLarge>{t('auth.familyInvitation.signInTitle')}</HeadingLarge>
        <ParagraphMedium>{t('auth.familyInvitation.signInText')}</ParagraphMedium>
        <Button onClick={() => navigate(routes.login)}>{t('auth.familyInvitation.signIn')}</Button>
      </>
    );
  } else if (status === 'success') {
    content = (
      <>
        <HeadingLarge>{t('auth.familyInvitation.successTitle')}</HeadingLarge>
        <ParagraphMedium>{t('auth.familyInvitation.successText')}</ParagraphMedium>
      </>
    );
  } else if (status === 'error') {
    content = (
      <>
        <HeadingLarge>{t('auth.familyInvitation.failTitle')}</HeadingLarge>
        <ParagraphMedium>{t(`auth.familyInvitation.errors.${errorKey}`)}</ParagraphMedium>
        <Button onClick={() => navigate('/')}>{t('auth.familyInvitation.backToFamily')}</Button>
      </>
    );
  } else {
    content = (
      <>
        <Spinner />
        <ParagraphMedium>{t('auth.familyInvitation.working')}</ParagraphMedium>
      </>
    );
  }

  return (
    <Block
      display="flex"
      justifyContent="center"
      padding="scale800">
      <Block
        maxWidth="480px"
        width="100%"
        display="flex"
        flexDirection="column"
        alignItems="center"
        gridGap="scale600">
        {content}
      </Block>
    </Block>
  );
};

export default FamilyInvitationPage;
