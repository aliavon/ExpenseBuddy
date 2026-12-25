import React from 'react';
import { Block } from 'baseui/block';
import { Button, SIZE, KIND } from 'baseui/button';
import { LabelMedium } from 'baseui/typography';
import { useTranslation } from 'react-i18next';

const PersonalSettingsButtons = ({
  onEditProfileClick,
  onChangePasswordClick,
  onChangeEmailClick,
}) => {
  const { t } = useTranslation();

  return (
    <Block marginTop="scale600">
      <LabelMedium marginBottom="scale600">{t('profile.settings.title')}</LabelMedium>

      <Block marginBottom="scale400">
        <Button
          size={SIZE.default}
          kind={KIND.tertiary}
          onClick={onEditProfileClick}
          overrides={{
            BaseButton: {
              style: {
                width: '100%',
                justifyContent: 'flex-start',
              },
            },
          }}
        >
          {t('profile.settings.editInfo')}
        </Button>
      </Block>

      <Block marginBottom="scale400">
        <Button
          size={SIZE.default}
          kind={KIND.tertiary}
          onClick={onChangePasswordClick}
          overrides={{
            BaseButton: {
              style: {
                width: '100%',
                justifyContent: 'flex-start',
              },
            },
          }}
        >
          {t('profile.settings.changePassword')}
        </Button>
      </Block>

      <Block marginBottom="scale400">
        <Button
          size={SIZE.default}
          kind={KIND.tertiary}
          onClick={onChangeEmailClick}
          overrides={{
            BaseButton: {
              style: {
                width: '100%',
                justifyContent: 'flex-start',
              },
            },
          }}
        >
          {t('profile.settings.changeEmail')}
        </Button>
      </Block>
    </Block>
  );
};

export default PersonalSettingsButtons;
