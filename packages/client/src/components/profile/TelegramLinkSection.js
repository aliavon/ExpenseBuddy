import React, { useEffect, useState } from 'react';
import { useMutation } from '@apollo/client';
import { Block } from 'baseui/block';
import { Button, KIND, SIZE } from 'baseui/button';
import { LabelMedium, ParagraphSmall } from 'baseui/typography';
import { toaster } from 'baseui/toast';
import { Modal, ModalHeader, ModalBody, ModalFooter, ModalButton, ROLE } from 'baseui/modal';

import { useAuth } from '../../contexts/AuthContext';
import {
  REQUEST_TELEGRAM_LINK_MUTATION,
  CANCEL_TELEGRAM_LINK_MUTATION,
  UNLINK_TELEGRAM_MUTATION,
} from '../../gql/auth';

const POLL_MS = 2500;

const TelegramLinkSection = () => {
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
      toaster.negative(`Could not start Telegram linking: ${error.message}`);
    },
  });

  const [cancelLink, { loading: cancelLoading }] = useMutation(CANCEL_TELEGRAM_LINK_MUTATION, {
    onCompleted: () => {
      setPending(null);
      toaster.info('Telegram linking cancelled');
    },
    onError: error => {
      toaster.negative(`Could not cancel Telegram linking: ${error.message}`);
    },
  });

  const [unlinkTelegram, { loading: unlinkLoading }] = useMutation(UNLINK_TELEGRAM_MUTATION, {
    refetchQueries: ['Me'],
    awaitRefetchQueries: true,
    onCompleted: () => {
      setShowUnlinkConfirm(false);
      setPending(null);
      toaster.positive('Telegram unlinked');
    },
    onError: error => {
      toaster.negative(`Could not unlink Telegram: ${error.message}`);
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
        toaster.info('Telegram link expired. You can request a new one.');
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
  }, [pending, refetchUser]);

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
      <LabelMedium marginBottom="scale300">Telegram</LabelMedium>

      {isLinked ? (
        <>
          <ParagraphSmall color="#666" marginBottom="scale400">
            {telegram.username ? `Connected as @${telegram.username}` : 'Connected'}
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
            Unlink Telegram
          </Button>
        </>
      ) : pending ? (
        <>
          <ParagraphSmall color="#666" marginBottom="scale400">
            Confirm the link in Telegram. If this is not you, ignore the message.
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
              Open Telegram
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
            Cancel linking
          </Button>
        </>
      ) : (
        <>
          <ParagraphSmall color="#666" marginBottom="scale400">
            Connect Telegram to confirm it is your account. The bot stays silent until you use the link from here.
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
            Connect Telegram
          </Button>
        </>
      )}

      <Modal
        onClose={() => setShowUnlinkConfirm(false)}
        isOpen={showUnlinkConfirm}
        role={ROLE.dialog}
      >
        <ModalHeader>Unlink Telegram</ModalHeader>
        <ModalBody>
          This Telegram account will no longer be connected to your profile.
        </ModalBody>
        <ModalFooter>
          <ModalButton
            kind={KIND.tertiary}
            onClick={() => setShowUnlinkConfirm(false)}
          >
            Cancel
          </ModalButton>
          <ModalButton
            isLoading={unlinkLoading}
            onClick={() => unlinkTelegram()}
          >
            Unlink
          </ModalButton>
        </ModalFooter>
      </Modal>
    </Block>
  );
};

export default TelegramLinkSection;
