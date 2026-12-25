import React from 'react';
import { Modal, ModalHeader, ModalBody, SIZE } from 'baseui/modal';
import { useMutation } from '@apollo/client';
import { toaster } from 'baseui/toast';
import { useTranslation } from 'react-i18next';
import { UPDATE_FAMILY_INCOME_MUTATION } from '../../gql/income';
import IncomeForm from './IncomeForm';

const EditIncomeModal = ({ income, isOpen, onClose, refetch }) => {
  const { t } = useTranslation();
  const [updateIncome, { loading }] = useMutation(UPDATE_FAMILY_INCOME_MUTATION, {
    onCompleted: () => {
      toaster.positive(t('income.edit.updated'), {});
      refetch();
      onClose();
    },
    onError: err => {
      toaster.negative(t('income.edit.failed', { message: err.message }), {});
    },
  });

  const handleSubmit = values => {
    updateIncome({
      variables: {
        updates: [
          {
            id: income.id,
            ...values,
          },
        ],
      },
    });
  };

  const initialValues = income
    ? {
      date: new Date(income.date),
      amount: income.amount,
      currencyId: income.currency?.id || '',
      typeId: income.type?.id || '',
      contributorId: income.contributor?.id || '',
      periodicity: income.periodicity,
      note: income.note || '',
    }
    : null;

  if (!income) {
    return null;
  }

  return (
    <Modal
      onClose={onClose} isOpen={isOpen}
      autoFocus={false}
      size={SIZE.default} closeable
      animate>
      <ModalHeader>{t('income.edit.title')}</ModalHeader>
      <ModalBody>
        <IncomeForm
          initialValues={initialValues} onSubmit={handleSubmit}
          loading={loading} />
      </ModalBody>
    </Modal>
  );
};

export default EditIncomeModal;

