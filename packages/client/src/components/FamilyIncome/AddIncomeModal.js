import React from 'react';
import { Modal, ModalHeader, ModalBody, SIZE } from 'baseui/modal';
import { useMutation } from '@apollo/client';
import { toaster } from 'baseui/toast';
import { useTranslation } from 'react-i18next';
import { CREATE_FAMILY_INCOME_MUTATION } from '../../gql/income';
import IncomeForm from './IncomeForm';

const AddIncomeModal = ({ isOpen, onClose, refetch }) => {
  const { t } = useTranslation();
  const [createIncome, { loading }] = useMutation(CREATE_FAMILY_INCOME_MUTATION, {
    onCompleted: () => {
      toaster.positive(t('income.add.added'), {});
      refetch();
      onClose();
    },
    onError: err => {
      toaster.negative(t('income.add.failed', { message: err.message }), {});
    },
  });

  const handleSubmit = values => {
    createIncome({
      variables: {
        familyIncomes: [values],
      },
    });
  };

  return (
    <Modal
      onClose={onClose} isOpen={isOpen}
      size={SIZE.default} closeable
      autoFocus={false}
      animate>
      <ModalHeader>{t('income.add.title')}</ModalHeader>
      <ModalBody>
        <IncomeForm onSubmit={handleSubmit} loading={loading} />
      </ModalBody>
    </Modal>
  );
};

export default AddIncomeModal;

