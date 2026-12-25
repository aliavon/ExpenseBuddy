import React from 'react';
import { useMutation } from '@apollo/client';
import { Select } from 'baseui/select';
import { toaster } from 'baseui/toast';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../contexts/AuthContext';
import useLanguage from '../../hooks/use-language';
import { UPDATE_LANGUAGE_MUTATION } from '../../gql/auth';

// Switches the UI language at once; a signed-in user's choice is also saved on the server.
const LanguageSelect = () => {
  const { t } = useTranslation();
  const { language, setLanguage, supportedLanguages } = useLanguage();
  const { user } = useAuth();

  const [saveLanguage] = useMutation(UPDATE_LANGUAGE_MUTATION, {
    onError: () => {
      toaster.negative(t('common.languageSaveFailed'));
    },
  });

  const options = supportedLanguages.map(code => ({
    id: code,
    label: t(`common.languages.${code}`),
  }));

  const handleChange = ({ value }) => {
    const code = value[0]?.id;
    if (!code || code === language) {
      return;
    }

    setLanguage(code);
    if (user?.id) {
      saveLanguage({ variables: { user: { id: user.id, language: code } } }).catch(() => {});
    }
  };

  return (
    <Select
      options={options}
      value={options.filter(option => option.id === language)}
      onChange={handleChange}
      clearable={false}
      searchable={false}
      size="compact"
      aria-label={t('common.language')}
      overrides={{ Root: { style: { width: '160px' } } }}
    />
  );
};

export default LanguageSelect;
