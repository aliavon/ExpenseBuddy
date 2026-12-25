import React from 'react';
import { Block } from 'baseui/block';
import { LabelMedium, ParagraphSmall } from 'baseui/typography';
import { Modal, ModalHeader, ModalBody, ModalFooter, ModalButton, ROLE } from 'baseui/modal';
import { Input } from 'baseui/input';
import { KIND } from 'baseui/button';
import { useTranslation } from 'react-i18next';

const ChangeEmailModal = ({
  isOpen,
  onClose,
  user,
  emailData,
  onEmailChange,
  onSave,
  loading = false,
}) => {
  const { t } = useTranslation();
  const isValidEmail = emailData.newEmail.includes('@');

  return (
    <Modal
      onClose={onClose}
      isOpen={isOpen}
      role={ROLE.dialog}
    >
      <ModalHeader>{t('profile.emailModal.title')}</ModalHeader>
      <ModalBody>
        <Block marginBottom="scale600">
          <LabelMedium marginBottom="scale300">{t('profile.emailModal.current')}</LabelMedium>
          <ParagraphSmall color="#666" marginBottom="scale400">
            {user?.email}
            {' '}
            {user?.isEmailVerified ? t('profile.header.verified') : t('profile.header.notVerified')}
          </ParagraphSmall>
        </Block>
        <Block marginBottom="scale600">
          <LabelMedium marginBottom="scale300">{t('profile.emailModal.new')}</LabelMedium>
          <Input
            type="email"
            value={emailData.newEmail}
            onChange={e => onEmailChange('newEmail', e.target.value)}
            placeholder={t('profile.emailModal.newPlaceholder')}
          />
        </Block>
        <Block marginBottom="scale600">
          <LabelMedium marginBottom="scale300">{t('profile.emailModal.currentPassword')}</LabelMedium>
          <Input
            type="password"
            value={emailData.currentPassword}
            onChange={e => onEmailChange('currentPassword', e.target.value)}
            placeholder={t('profile.emailModal.currentPasswordPlaceholder')}
          />
        </Block>
        <ParagraphSmall color="#666" fontSize="12px">
          {t('profile.emailModal.notice')}
        </ParagraphSmall>
      </ModalBody>
      <ModalFooter>
        <ModalButton
          kind={KIND.tertiary}
          onClick={onClose}
        >
          {t('common.cancel')}
        </ModalButton>
        <ModalButton
          onClick={onSave}
          disabled={
            loading ||
            !emailData.newEmail.trim() ||
            !emailData.currentPassword.trim() ||
            !isValidEmail
          }
          isLoading={loading}
        >
          {loading ? t('profile.emailModal.processing') : t('profile.emailModal.button')}
        </ModalButton>
      </ModalFooter>
    </Modal>
  );
};

export default ChangeEmailModal;
