import React from 'react';
import { Block } from 'baseui/block';
import { LabelMedium, ParagraphSmall } from 'baseui/typography';
import { Modal, ModalHeader, ModalBody, ModalFooter, ModalButton, ROLE } from 'baseui/modal';
import { Input } from 'baseui/input';
import { KIND } from 'baseui/button';
import { useTranslation } from 'react-i18next';

const MIN_PASSWORD_LENGTH = 8;

const ChangePasswordModal = ({
  isOpen,
  onClose,
  passwordData,
  onPasswordChange,
  onSave,
  loading = false,
}) => {
  const { t } = useTranslation();
  const passwordsMatch = passwordData.newPassword === passwordData.confirmPassword;
  const hasValidLength = passwordData.newPassword.length >= MIN_PASSWORD_LENGTH;

  return (
    <Modal
      onClose={onClose}
      isOpen={isOpen}
      role={ROLE.dialog}
    >
      <ModalHeader>{t('profile.passwordModal.title')}</ModalHeader>
      <ModalBody>
        <Block marginBottom="scale600">
          <LabelMedium marginBottom="scale300">{t('profile.passwordModal.current')}</LabelMedium>
          <Input
            type="password"
            value={passwordData.currentPassword}
            onChange={e => onPasswordChange('currentPassword', e.target.value)}
            placeholder={t('profile.passwordModal.currentPlaceholder')}
          />
        </Block>
        <Block marginBottom="scale600">
          <LabelMedium marginBottom="scale300">{t('profile.passwordModal.new')}</LabelMedium>
          <Input
            type="password"
            value={passwordData.newPassword}
            onChange={e => onPasswordChange('newPassword', e.target.value)}
            placeholder={t('profile.passwordModal.newPlaceholder', { min: MIN_PASSWORD_LENGTH })}
          />
        </Block>
        <Block marginBottom="scale600">
          <LabelMedium marginBottom="scale300">{t('profile.passwordModal.confirm')}</LabelMedium>
          <Input
            type="password"
            value={passwordData.confirmPassword}
            onChange={e => onPasswordChange('confirmPassword', e.target.value)}
            placeholder={t('profile.passwordModal.confirmPlaceholder')}
          />
        </Block>
        {passwordData.newPassword && passwordData.confirmPassword &&
          !passwordsMatch && (
          <ParagraphSmall color="#D44333">
            {t('profile.passwordModal.mismatch')}
          </ParagraphSmall>
        )}
        {passwordData.newPassword && !hasValidLength && (
          <ParagraphSmall color="#D44333">
            {t('profile.passwordModal.tooShort', { min: MIN_PASSWORD_LENGTH })}
          </ParagraphSmall>
        )}
      </ModalBody>
      <ModalFooter>
        <ModalButton
          kind={KIND.tertiary}
          onClick={onClose}
          disabled={loading}
        >
          {t('common.cancel')}
        </ModalButton>
        <ModalButton
          onClick={onSave}
          disabled={
            loading ||
            !passwordData.currentPassword.trim() ||
            !passwordData.newPassword.trim() ||
            !passwordData.confirmPassword.trim() ||
            !passwordsMatch ||
            !hasValidLength
          }
          isLoading={loading}
        >
          {loading ? t('profile.passwordModal.changing') : t('profile.passwordModal.button')}
        </ModalButton>
      </ModalFooter>
    </Modal>
  );
};

export default ChangePasswordModal;
