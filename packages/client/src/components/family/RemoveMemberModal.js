import React from 'react';
import { Modal, ModalHeader, ModalBody, ModalFooter, ModalButton, ROLE } from 'baseui/modal';
import { KIND } from 'baseui/button';
import { Trans, useTranslation } from 'react-i18next';

const RemoveMemberModal = ({
  isOpen,
  onClose,
  memberToRemove,
  onConfirm,
  loading,
}) => {
  const { t } = useTranslation();

  return (
    <Modal
      onClose={onClose}
      isOpen={isOpen}
      role={ROLE.dialog}
    >
      <ModalHeader>{t('family.removeModal.title')}</ModalHeader>
      <ModalBody>
        <Trans
          i18nKey="family.removeModal.message"
          values={{ name: `${memberToRemove?.firstName ?? ''} ${memberToRemove?.lastName ?? ''}` }}
          components={{ bold: <strong /> }}
        />
      </ModalBody>
      <ModalFooter>
        <ModalButton
          kind={KIND.tertiary}
          onClick={onClose}
        >
          {t('common.cancel')}
        </ModalButton>
        <ModalButton
          onClick={onConfirm}
          isLoading={loading}
        >
          {t('family.removeModal.confirm')}
        </ModalButton>
      </ModalFooter>
    </Modal>
  );
};

export default RemoveMemberModal;
