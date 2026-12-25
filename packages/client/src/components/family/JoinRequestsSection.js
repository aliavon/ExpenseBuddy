import React from 'react';
import { Block } from 'baseui/block';
import { Button, SIZE, KIND } from 'baseui/button';
import { LabelMedium, ParagraphSmall, HeadingMedium } from 'baseui/typography';
import { Card, StyledBody } from 'baseui/card';
import { Spinner, SIZE as SPINNER_SIZE } from 'baseui/spinner';
import { Avatar } from 'baseui/avatar';
import { Textarea } from 'baseui/textarea';
import { useTranslation } from 'react-i18next';

import useFormat from '../../hooks/use-format';

const JoinRequestsSection = ({
  requests,
  loading,
  responseMessages,
  onResponseMessageChange,
  onHandleRequest,
  respondLoading,
}) => {
  const { t } = useTranslation();
  const { formatDate: formatLocalDate } = useFormat();
  const formatDate = dateString => formatLocalDate(dateString) || t('family.unknown');

  const getInitials = (firstName, lastName) =>
    `${firstName?.[0] || ''}${lastName?.[0] || ''}`.toUpperCase();

  return (
    <Card>
      <StyledBody>
        <HeadingMedium marginBottom="scale600">
          {t('family.joinRequests.title', { total: requests?.length || 0 })}
        </HeadingMedium>

        {loading ? (
          <Block
            display="flex"
            justifyContent="center"
            padding="scale800"
          >
            <Spinner size={SPINNER_SIZE.medium} />
          </Block>
        ) : !requests || requests.length === 0 ? (
          <ParagraphSmall color="#666">
            {t('family.joinRequests.empty')}
          </ParagraphSmall>
        ) : (
          <Block>
            {requests.map(request => (
              <Block key={request.id} marginBottom="scale600">
                <Block
                  backgroundColor="#F7F7F7"
                  padding="scale600"
                  borderRadius="8px"
                >
                  <Block
                    display="flex"
                    alignItems="center"
                    marginBottom="scale400"
                  >
                    <Avatar
                      name={getInitials(request.user.firstName, request.user.lastName)}
                      size="scale800"
                      overrides={{
                        Root: {
                          style: {
                            marginRight: '12px',
                          },
                        },
                      }}
                    />
                    <Block>
                      <LabelMedium>
                        {request.user.firstName}
                        {' '}
                        {request.user.lastName}
                      </LabelMedium>
                      <ParagraphSmall color="#666">
                        {request.user.email}
                        {' '}
                        •
                        {' '}
                        {formatDate(request.requestedAt)}
                      </ParagraphSmall>
                    </Block>
                  </Block>

                  {request.message && (
                    <Block marginBottom="scale400">
                      <LabelMedium>{t('family.joinRequests.message')}</LabelMedium>
                      <ParagraphSmall>
                        &quot;
                        {request.message}
                        &quot;
                      </ParagraphSmall>
                    </Block>
                  )}

                  <Block marginBottom="scale400">
                    <Textarea
                      value={responseMessages[request.id] || ''}
                      onChange={e => onResponseMessageChange(request.id, e.target.value)}
                      placeholder={t('family.joinRequests.responsePlaceholder')}
                      rows={2}
                    />
                  </Block>

                  <Block display="flex" gap="scale400">
                    <Button
                      size={SIZE.compact}
                      onClick={() => onHandleRequest(request.id, 'APPROVED')}
                      isLoading={respondLoading}
                    >
                      {t('family.joinRequests.approve')}
                    </Button>
                    <Button
                      size={SIZE.compact}
                      kind={KIND.tertiary}
                      onClick={() => onHandleRequest(request.id, 'REJECTED')}
                      isLoading={respondLoading}
                    >
                      {t('family.joinRequests.reject')}
                    </Button>
                  </Block>
                </Block>
              </Block>
            ))}
          </Block>
        )}
      </StyledBody>
    </Card>
  );
};

export default JoinRequestsSection;
