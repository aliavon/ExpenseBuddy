import React from 'react';
import { Modal, ModalHeader, ModalBody, ModalFooter, ModalButton, SIZE } from 'baseui/modal';
import { ParagraphSmall } from 'baseui/typography';
import { useMutation } from '@apollo/client';
import { toaster } from 'baseui/toast';
import { Trans, useTranslation } from 'react-i18next';
import { DELETE_FAMILY_INCOME_MUTATION } from '../../gql/income';
import useFormat from '../../hooks/use-format';

const DeleteIncomeDialog = ({ income, isOpen, onClose, refetch }) => {
  const { t } = useTranslation();
  const { formatDate, formatMoney } = useFormat();
  const [deleteIncome, { loading }] = useMutation(DELETE_FAMILY_INCOME_MUTATION, {
    onCompleted: () => {
      toaster.positive(t('income.delete.deleted'), {});
      refetch();
      onClose();
    },
    onError: err => {
      toaster.negative(t('income.delete.failed', { message: err.message }), {});
    },
  });

  const handleDelete = () => {
    deleteIncome({
      variables: {
        ids: [income.id],
      },
    });
  };

  if (!income) {
    return null;
  }

  return (
    <Modal
      onClose={onClose} isOpen={isOpen}
      size={SIZE.default} closeable
      animate>
      <ModalHeader>{t('income.delete.title')}</ModalHeader>
      <ModalBody>
        <ParagraphSmall>
          {t('income.delete.question')}
          <br />
          <br />
          <Trans
            i18nKey="income.delete.details"
            values={{
              amount: formatMoney(income.amount, income.currency?.code),
              date: formatDate(income.date),
            }}
            components={{ bold: <strong /> }}
          />
          <br />
          <br />
          {t('income.delete.undone')}
        </ParagraphSmall>
      </ModalBody>
      <ModalFooter>
        <ModalButton
          kind="tertiary" onClick={onClose}
          disabled={loading}>
          {t('common.cancel')}
        </ModalButton>
        <ModalButton onClick={handleDelete} isLoading={loading}>
          {t('common.delete')}
        </ModalButton>
      </ModalFooter>
    </Modal>
  );
};

export default DeleteIncomeDialog;

