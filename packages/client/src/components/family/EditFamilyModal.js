import React from 'react';
import { Block } from 'baseui/block';
import { LabelMedium } from 'baseui/typography';
import { Modal, ModalHeader, ModalBody, ModalFooter, ModalButton, ROLE } from 'baseui/modal';
import { Input } from 'baseui/input';
import { Textarea } from 'baseui/textarea';
import { KIND } from 'baseui/button';
import { useTranslation } from 'react-i18next';

const EditFamilyModal = ({
  isOpen,
  onClose,
  familyInfo,
  onFamilyInfoChange,
  onSave,
  loading,
}) => {
  const { t } = useTranslation();

  return (
    <Modal
      onClose={onClose}
      isOpen={isOpen}
      role={ROLE.dialog}
    >
      <ModalHeader>{t('family.editModal.title')}</ModalHeader>
      <ModalBody>
        <Block marginBottom="scale600">
          <LabelMedium marginBottom="scale300">{t('family.editModal.name')}</LabelMedium>
          <Input
            value={familyInfo?.name || ''}
            onChange={e => onFamilyInfoChange('name', e.target.value)}
            placeholder={t('family.editModal.namePlaceholder')}
          />
        </Block>
        <Block marginBottom="scale600">
          <LabelMedium marginBottom="scale300">{t('family.editModal.description')}</LabelMedium>
          <Textarea
            value={familyInfo?.description || ''}
            onChange={e => onFamilyInfoChange('description', e.target.value)}
            placeholder={t('family.editModal.descriptionPlaceholder')}
            rows={3}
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
          isLoading={loading}
          disabled={!familyInfo?.name?.trim()}
        >
          {t('family.editModal.save')}
        </ModalButton>
      </ModalFooter>
    </Modal>
  );
};

export default EditFamilyModal;
