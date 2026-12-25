import React from 'react';
import { Block } from 'baseui/block';
import { Button, SIZE, KIND } from 'baseui/button';
import { LabelMedium, ParagraphSmall, HeadingMedium } from 'baseui/typography';
import { Card, StyledBody } from 'baseui/card';
import { useTranslation } from 'react-i18next';

import useFormat from '../../hooks/use-format';

const FamilyInfoCard = ({ user, members, isOwner, onEditClick }) => {
  const { t } = useTranslation();
  const { formatDate: formatLocalDate } = useFormat();
  const formatDate = dateString => formatLocalDate(dateString) || t('family.unknown');

  return (
    <Card overrides={{ Root: { style: { marginBottom: '24px' } } }}>
      <StyledBody>
        <Block
          display="flex"
          justifyContent="space-between"
          alignItems="flex-start"
          flexWrap
          marginBottom="scale600"
        >
          <HeadingMedium marginBottom="scale400">
            {user?.family?.name || t('family.infoCard.defaultName')}
          </HeadingMedium>
          {isOwner && (
            <Button
              size={SIZE.compact}
              kind={KIND.tertiary}
              onClick={onEditClick}
            >
              {t('family.infoCard.edit')}
            </Button>
          )}
        </Block>

        <Block
          display="flex"
          flexWrap
          marginBottom="scale600"
        >
          <Block marginRight="scale800" marginBottom="scale400">
            <LabelMedium color="#666">{t('family.infoCard.description')}</LabelMedium>
            <ParagraphSmall>
              {user?.family?.description || t('family.infoCard.noDescription')}
            </ParagraphSmall>
          </Block>
          <Block marginRight="scale800" marginBottom="scale400">
            <LabelMedium color="#666">{t('family.infoCard.members')}</LabelMedium>
            <ParagraphSmall>
              {t('family.infoCard.membersCount', { count: members?.length || 0 })}
            </ParagraphSmall>
          </Block>
          <Block marginBottom="scale400">
            <LabelMedium color="#666">{t('family.infoCard.created')}</LabelMedium>
            <ParagraphSmall>{formatDate(user?.family?.createdAt)}</ParagraphSmall>
          </Block>
        </Block>
      </StyledBody>
    </Card>
  );
};

export default FamilyInfoCard;
