import React from 'react';
import { Block } from 'baseui/block';
import { Button, SIZE } from 'baseui/button';
import { LabelMedium, ParagraphSmall } from 'baseui/typography';
import { Card, StyledBody } from 'baseui/card';
import { useTranslation } from 'react-i18next';

const FamilyInfoSection = ({ user, onDashboardClick }) => {
  const { t } = useTranslation();

  if (!user?.family) {
    return null;
  }

  return (
    <Card overrides={{ Root: { style: { marginBottom: '24px' } } }}>
      <StyledBody>
        <Block
          display="flex"
          justifyContent="space-between"
          alignItems="center"
        >
          <Block>
            <LabelMedium marginBottom="scale200">{t('profile.family.current')}</LabelMedium>
            <ParagraphSmall marginBottom="scale100">
              <strong>{t('profile.family.member')}</strong>
            </ParagraphSmall>
            <ParagraphSmall color="#666">
              {t('profile.family.role')}
              {' '}
              {user.roleInFamily
                && t(`profile.family.roles.${user.roleInFamily}`, { defaultValue: user.roleInFamily })}
            </ParagraphSmall>
          </Block>
          <Button
            size={SIZE.compact}
            onClick={onDashboardClick}
          >
            {t('profile.family.dashboard')}
          </Button>
        </Block>
      </StyledBody>
    </Card>
  );
};

export default FamilyInfoSection;
