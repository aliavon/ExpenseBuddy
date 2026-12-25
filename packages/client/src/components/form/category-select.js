import React, { useState } from 'react';
import { useQuery } from '@apollo/client';
import { Select } from 'baseui/select';
import { useTranslation } from 'react-i18next';

import { GET_CATEGORIES } from '../../gql';

const CategorySelect = ({ value, onChange, ...restProps }) => {
  const { t } = useTranslation();
  const [options, setOptions] = useState([]);
  const { loading, error } = useQuery(GET_CATEGORIES, {
    fetchPolicy: 'cache-and-network',
    onCompleted: data => {
      const categories = data.getCategories || [];
      setOptions(categories.map(category => ({
        id: category,
        label: category,
      })));
    },
  });

  return (
    <Select
      options={options}
      value={value ? [
        {
          id: value,
          label: value,
        },
      ] : []}
      onChange={params => {
        onChange(params?.option?.id);
      }}
      placeholder={t('common.form.categoryPlaceholder')}
      creatable
      isLoading={loading}
      clearable
      error={!!error}
      {...restProps}
    />
  );
};

export default CategorySelect;
