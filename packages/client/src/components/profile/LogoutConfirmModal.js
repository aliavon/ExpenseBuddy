import React from 'react';
import { Modal, ModalHeader, ModalBody, ModalFooter, ModalButton, ROLE } from 'baseui/modal';
import { KIND } from 'baseui/button';
import { useTranslation } from 'react-i18next';

const LogoutConfirmModal = ({
  isOpen,
  onClose,
  onConfirm,
}) => {
  const { t } = useTranslation();

  return (
    <Modal
      onClose={onClose}
      isOpen={isOpen}
      role={ROLE.dialog}
    >
      <ModalHeader>{t('profile.logoutModal.title')}</ModalHeader>
      <ModalBody>
        {t('profile.logoutModal.message')}
      </ModalBody>
      <ModalFooter>
        <ModalButton
          kind={KIND.tertiary}
          onClick={onClose}
        >
          {t('common.cancel')}
        </ModalButton>
        <ModalButton onClick={onConfirm}>
          {t('profile.logoutModal.confirm')}
        </ModalButton>
      </ModalFooter>
    </Modal>
  );
};

export default LogoutConfirmModal;
