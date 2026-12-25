import React from 'react';
import { Block } from 'baseui/block';
import { LabelMedium } from 'baseui/typography';
import { Modal, ModalHeader, ModalBody, ModalFooter, ModalButton, ROLE } from 'baseui/modal';
import { Input } from 'baseui/input';
import { KIND } from 'baseui/button';
import { useTranslation } from 'react-i18next';

const EditProfileModal = ({
  isOpen,
  onClose,
  profileData,
  onProfileChange,
  onSave,
  loading = false,
}) => {
  const { t } = useTranslation();

  return (
    <Modal
      onClose={onClose}
      isOpen={isOpen}
      role={ROLE.dialog}
    >
      <ModalHeader>{t('profile.editModal.title')}</ModalHeader>
      <ModalBody>
        <Block marginBottom="scale600">
          <LabelMedium marginBottom="scale300">{t('profile.editModal.firstName')}</LabelMedium>
          <Input
            value={profileData.firstName}
            onChange={e => onProfileChange('firstName', e.target.value)}
            placeholder={t('profile.editModal.firstNamePlaceholder')}
          />
        </Block>
        <Block marginBottom="scale600">
          <LabelMedium marginBottom="scale300">{t('profile.editModal.lastName')}</LabelMedium>
          <Input
            value={profileData.lastName}
            onChange={e => onProfileChange('lastName', e.target.value)}
            placeholder={t('profile.editModal.lastNamePlaceholder')}
          />
        </Block>
        <Block marginBottom="scale600">
          <LabelMedium marginBottom="scale300">{t('profile.editModal.middleName')}</LabelMedium>
          <Input
            value={profileData.middleName}
            onChange={e => onProfileChange('middleName', e.target.value)}
            placeholder={t('profile.editModal.middleNamePlaceholder')}
          />
        </Block>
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
          disabled={loading || !profileData.firstName.trim() || !profileData.lastName.trim()}
          isLoading={loading}
        >
          {loading ? t('profile.editModal.saving') : t('profile.editModal.save')}
        </ModalButton>
      </ModalFooter>
    </Modal>
  );
};

export default EditProfileModal;
