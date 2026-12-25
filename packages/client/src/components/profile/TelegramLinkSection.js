import React, { useEffect, useState } from 'react';
import { useMutation } from '@apollo/client';
import { Block } from 'baseui/block';
import { Button, KIND, SIZE } from 'baseui/button';
import { LabelMedium, ParagraphSmall } from 'baseui/typography';
import { toaster } from 'baseui/toast';
import { useTranslation } from 'react-i18next';
import { Modal, ModalHeader, ModalBody, ModalFooter, ModalButton, ROLE } from 'baseui/modal';

import { useAuth } from '../../contexts/AuthContext';
import {
  REQUEST_TELEGRAM_LINK_MUTATION,
  CANCEL_TELEGRAM_LINK_MUTATION,
  UNLINK_TELEGRAM_MUTATION,
} from '../../gql/auth';

const POLL_MS = 2500;

const TelegramLinkSection = () => {
  const { t, i18n } = useTranslation();
  const { user, refetchUser } = useAuth();
  const [pending, setPending] = useState(null);
  const [showUnlinkConfirm, setShowUnlinkConfirm] = useState(false);

  const telegram = user?.telegram;
  const isLinked = Boolean(telegram?.isLinked);

  const [requestLink, { loading: requestLoading }] = useMutation(REQUEST_TELEGRAM_LINK_MUTATION, {
    onCompleted: data => {
      const nextPending = data.requestTelegramLink;
      setPending(nextPending);
      if (nextPending?.deepLink) {
        window.open(nextPending.deepLink, '_blank', 'noopener,noreferrer');
      }
    },
    onError: error => {
      toaster.negative(t('profile.telegram.startFailed', { message: error.message }));
    },
  });

  const [cancelLink, { loading: cancelLoading }] = useMutation(CANCEL_TELEGRAM_LINK_MUTATION, {
    onCompleted: () => {
      setPending(null);
      toaster.info(t('profile.telegram.cancelled'));
    },
    onError: error => {
      toaster.negative(t('profile.telegram.cancelFailed', { message: error.message }));
    },
  });

  const [unlinkTelegram, { loading: unlinkLoading }] = useMutation(UNLINK_TELEGRAM_MUTATION, {
    refetchQueries: ['Me'],
    awaitRefetchQueries: true,
    onCompleted: () => {
      setShowUnlinkConfirm(false);
      setPending(null);
      toaster.positive(t('profile.telegram.unlinked'));
    },
    onError: error => {
      toaster.negative(t('profile.telegram.unlinkFailed', { message: error.message }));
    },
  });

  useEffect(() => {
    if (isLinked) {
      setPending(null);
    }
  }, [isLinked]);

  useEffect(() => {
    if (!pending?.expiresAt) {
      return undefined;
    }

    const expiresAt = new Date(pending.expiresAt).getTime();
    const poll = async () => {
      if (Date.now() >= expiresAt) {
        setPending(null);
        toaster.info(i18n.t('profile.telegram.expired'));
        return;
      }
      if (typeof refetchUser === 'function') {
        try {
          await refetchUser();
        } catch (error) {
          console.error('Failed to refresh Telegram link status:', error);
        }
      }
    };

    const intervalId = setInterval(poll, POLL_MS);
    return () => clearInterval(intervalId);
  }, [pending, refetchUser, i18n]);

  if (!user) {
    return null;
  }

  const handleConnect = () => {
    requestLink();
  };

  const handleOpenTelegram = () => {
    if (pending?.deepLink) {
      window.open(pending.deepLink, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <Block marginTop="scale600">
      <LabelMedium marginBottom="scale300">{t('profile.telegram.title')}</LabelMedium>

      {isLinked ? (
        <>
          <ParagraphSmall color="#666" marginBottom="scale400">
            {telegram.username
              ? t('profile.telegram.connectedAs', { username: telegram.username })
              : t('profile.telegram.connected')}
          </ParagraphSmall>
          <Button
            size={SIZE.default}
            kind={KIND.tertiary}
            onClick={() => setShowUnlinkConfirm(true)}
            overrides={{
              BaseButton: {
                style: {
                  width: '100%',
                  justifyContent: 'flex-start',
                },
              },
            }}
          >
            {t('profile.telegram.unlink')}
          </Button>
        </>
      ) : pending ? (
        <>
          <ParagraphSmall color="#666" marginBottom="scale400">
            {t('profile.telegram.confirmInTelegram')}
          </ParagraphSmall>
          <Block marginBottom="scale400">
            <Button
              size={SIZE.default}
              kind={KIND.secondary}
              onClick={handleOpenTelegram}
              overrides={{
                BaseButton: {
                  style: { width: '100%' },
                },
              }}
            >
              {t('profile.telegram.open')}
            </Button>
          </Block>
          <Button
            size={SIZE.default}
            kind={KIND.tertiary}
            isLoading={cancelLoading}
            onClick={() => cancelLink()}
            overrides={{
              BaseButton: {
                style: {
                  width: '100%',
                  justifyContent: 'flex-start',
                },
              },
            }}
          >
            {t('profile.telegram.cancelLinking')}
          </Button>
        </>
      ) : (
        <>
          <ParagraphSmall color="#666" marginBottom="scale400">
            {t('profile.telegram.intro')}
          </ParagraphSmall>
          <Button
            size={SIZE.default}
            kind={KIND.tertiary}
            isLoading={requestLoading}
            onClick={handleConnect}
            overrides={{
              BaseButton: {
                style: {
                  width: '100%',
                  justifyContent: 'flex-start',
                },
              },
            }}
          >
            {t('profile.telegram.connect')}
          </Button>
        </>
      )}

      <Modal
        onClose={() => setShowUnlinkConfirm(false)}
        isOpen={showUnlinkConfirm}
        role={ROLE.dialog}
      >
        <ModalHeader>{t('profile.telegram.unlinkTitle')}</ModalHeader>
        <ModalBody>
          {t('profile.telegram.unlinkBody')}
        </ModalBody>
        <ModalFooter>
          <ModalButton
            kind={KIND.tertiary}
            onClick={() => setShowUnlinkConfirm(false)}
          >
            {t('common.cancel')}
          </ModalButton>
          <ModalButton
            isLoading={unlinkLoading}
            onClick={() => unlinkTelegram()}
          >
            {t('profile.telegram.unlinkButton')}
          </ModalButton>
        </ModalFooter>
      </Modal>
    </Block>
  );
};

export default TelegramLinkSection;
