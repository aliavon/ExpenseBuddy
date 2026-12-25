import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useLazyQuery, useQuery } from '@apollo/client';
import { Formik } from 'formik';
import * as Yup from 'yup';
import { Block } from 'baseui/block';
import { FormControl } from 'baseui/form-control';
import { Input } from 'baseui/input';
import { Button, SIZE, KIND } from 'baseui/button';
import { Radio, RadioGroup } from 'baseui/radio';
import { HeadingXLarge, HeadingMedium, ParagraphMedium, LabelMedium } from 'baseui/typography';
import { Card, StyledBody } from 'baseui/card';
import { toaster } from 'baseui/toast';
import { Spinner, SIZE as SPINNER_SIZE } from 'baseui/spinner';

import { useAuth } from '../../contexts/AuthContext';
import useFormat from '../../hooks/use-format';
import {
  CREATE_FAMILY_MUTATION,
  SEARCH_FAMILIES_QUERY,
  REQUEST_JOIN_FAMILY_MUTATION,
  MY_JOIN_REQUESTS_QUERY,
} from '../../gql/family';

const buildCreateFamilySchema = t => Yup.object({
  familyName: Yup.string()
    .required(t('family.setup.validation.nameRequired'))
    .min(2, t('family.setup.validation.nameMin', { min: 2 })),
  familyDescription: Yup.string(),
});

const buildFindFamilySchema = t => Yup.object({
  searchTerm: Yup.string()
    .required(t('family.setup.validation.searchRequired'))
    .min(2, t('family.setup.validation.searchMin', { min: 2 })),
});

const FamilySetupPage = () => {
  const { t } = useTranslation();
  const { formatDate } = useFormat();
  const createFamilySchema = useMemo(() => buildCreateFamilySchema(t), [t]);
  const findFamilySchema = useMemo(() => buildFindFamilySchema(t), [t]);
  const navigate = useNavigate();
  const { user, refetchUser } = useAuth();
  const [setupOption, setSetupOption] = useState('create'); // 'create' | 'find'
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Fetch user's join requests
  const { data: joinRequestsData, loading: joinRequestsLoading, refetch: refetchJoinRequests } = useQuery(MY_JOIN_REQUESTS_QUERY, {
    fetchPolicy: 'cache-and-network', // Always fetch fresh data
    errorPolicy: 'all', // Don't fail silently
    onError: error => {
      console.error('Failed to fetch join requests:', error);
      // Don't show error to user unless it's critical
    },
  });

  const joinRequests = joinRequestsData?.myJoinRequests || [];

  // TODO: Replace with actual mutations when implemented
  const [createFamily] = useMutation(CREATE_FAMILY_MUTATION, {
    onCompleted: async () => {
      toaster.positive(t('family.setup.created'));
      await refetchUser(); // Refresh user data to get familyId
      navigate('/add');
    },
    onError: error => {
      console.error('Create family error:', error);
      toaster.negative(t('family.setup.createFailed'));
    },
  });

  const [searchFamilies] = useLazyQuery(SEARCH_FAMILIES_QUERY, {
    onCompleted: data => {
      setSearchResults(data.searchFamilies || []);
      setIsSearching(false);
    },
    onError: error => {
      console.error('Search families error:', error);
      toaster.negative(t('family.setup.searchFailed'));
      setIsSearching(false);
    },
  });

  const [requestJoinFamily] = useMutation(REQUEST_JOIN_FAMILY_MUTATION, {
    onCompleted: () => {
      toaster.positive(t('family.setup.joinSent'));
      refetchJoinRequests(); // Refresh the join requests list
    },
    onError: error => {
      console.error('Request join family error:', error);
      toaster.negative(t('family.setup.joinFailed'));
    },
  });

  const handleCreateFamily = async (values, { setSubmitting }) => {
    try {
      await createFamily({
        variables: {
          input: {
            name: values.familyName,
            description: values.familyDescription || '',
          },
        },
      });
    } catch (error) {
      console.error('Create family failed:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSearchFamilies = async (values, { setSubmitting }) => {
    setIsSearching(true);
    setSearchResults([]);
    setHasSearched(true);

    try {
      await searchFamilies({
        variables: { searchTerm: values.searchTerm },
      });
    } catch (error) {
      console.error('Search failed:', error);
      setIsSearching(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestJoin = async familyId => {
    try {
      await requestJoinFamily({
        variables: { familyId },
      });
    } catch (error) {
      console.error('Join request failed:', error);
    }
  };

  return (
    <Block
      display="flex"
      justifyContent="center"
      alignItems="center"
      minHeight="100vh"
      backgroundColor="primary50"
      padding="scale600"
    >
      <Block
        width="600px"
        maxWidth="90vw"
        backgroundColor="backgroundPrimary"
        borderRadius="scale300"
        boxShadow="0 4px 6px rgba(0, 0, 0, 0.1)"
        padding="scale800"
      >
        {/* Header */}
        <Block textAlign="center" marginBottom="scale800">
          <HeadingXLarge marginBottom="scale400">
            {t('family.setup.title')}
          </HeadingXLarge>
          <ParagraphMedium color="contentSecondary">
            {t('family.setup.welcome', { name: user?.firstName ?? '' })}
          </ParagraphMedium>
        </Block>

        {/* Show user's join requests if any */}
        {joinRequests.length > 0 && (
          <Block marginBottom="scale800">
            <LabelMedium marginBottom="scale400">{t('family.setup.yourRequests')}</LabelMedium>
            {joinRequests.map(request => (
              <Card
                key={request.id}
                overrides={{
                  Root: {
                    style: {
                      marginBottom: '12px',
                      backgroundColor:
                        request.status === 'PENDING' ? '#FFF8E1' :
                          request.status === 'APPROVED' ? '#E8F5E8' :
                            request.status === 'REJECTED' ? '#FFEBEE' : '#F5F5F5',
                    },
                  },
                }}
              >
                <StyledBody>
                  <Block
                    display="flex" justifyContent="space-between"
                    alignItems="flex-start">
                    <Block>
                      <LabelMedium marginBottom="scale200">{request.family.name}</LabelMedium>
                      <ParagraphMedium marginBottom="scale200">
                        {request.family.description || t('family.infoCard.noDescription')}
                      </ParagraphMedium>
                      <ParagraphMedium marginBottom="scale200">
                        {t('family.setup.owner', { name: `${request.owner.firstName} ${request.owner.lastName}` })}
                      </ParagraphMedium>
                      <ParagraphMedium>
                        {t('family.setup.requested', { date: formatDate(request.requestedAt) })}
                      </ParagraphMedium>
                    </Block>
                    <Block>
                      <Block
                        padding="scale200"
                        backgroundColor={
                          request.status === 'PENDING' ? 'warning50' :
                            request.status === 'APPROVED' ? 'positive50' :
                              request.status === 'REJECTED' ? 'negative50' : 'backgroundSecondary'
                        }
                        borderRadius="scale100"
                      >
                        <LabelMedium>
                          {t(`family.setup.status.${request.status}`, { defaultValue: '' })}
                        </LabelMedium>
                      </Block>
                    </Block>
                  </Block>
                  {request.responseMessage && (
                    <Block marginTop="scale400">
                      <LabelMedium>{t('family.setup.response')}</LabelMedium>
                      <ParagraphMedium>{request.responseMessage}</ParagraphMedium>
                    </Block>
                  )}
                </StyledBody>
              </Card>
            ))}
          </Block>
        )}

        {joinRequestsLoading && (
          <Block marginBottom="scale600" textAlign="center">
            <Spinner size={SPINNER_SIZE.large} />
            <ParagraphMedium marginTop="scale400">{t('family.setup.loadingRequests')}</ParagraphMedium>
          </Block>
        )}

        {/* Setup Option Selection */}
        <Block marginBottom="scale800">
          <LabelMedium marginBottom="scale400">{t('family.setup.chooseOption')}</LabelMedium>
          <RadioGroup
            value={setupOption}
            onChange={e => {
              setSetupOption(e.target.value);
              setSearchResults([]); // Clear search results when switching
              setHasSearched(false); // Reset search state
            }}
          >
            <Radio value="create">
              {t('family.setup.optionCreate')}
            </Radio>
            <Radio value="find">
              {t('family.setup.optionFind')}
            </Radio>
          </RadioGroup>
        </Block>

        {/* Create Family Form */}
        {setupOption === 'create' && (
          <Block>
            <HeadingMedium marginBottom="scale600">{t('family.setup.createTitle')}</HeadingMedium>
            <Formik
              initialValues={{
                familyName: '',
                familyDescription: '',
              }}
              validationSchema={createFamilySchema}
              onSubmit={handleCreateFamily}
            >
              {({
                values,
                errors,
                touched,
                handleChange,
                handleBlur,
                handleSubmit,
                isSubmitting,
              }) => (
                <form onSubmit={handleSubmit}>
                  <FormControl
                    label={t('family.setup.nameLabel')}
                    error={touched.familyName && errors.familyName ? errors.familyName : null}
                  >
                    <Input
                      name="familyName"
                      placeholder={t('family.setup.namePlaceholder')}
                      value={values.familyName}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      error={touched.familyName && !!errors.familyName}
                      disabled={isSubmitting}
                    />
                  </FormControl>

                  <FormControl
                    label={t('family.setup.descriptionLabel')}
                    error={touched.familyDescription && errors.familyDescription ? errors.familyDescription : null}
                  >
                    <Input
                      name="familyDescription"
                      placeholder={t('family.setup.descriptionPlaceholder')}
                      value={values.familyDescription}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      error={touched.familyDescription && !!errors.familyDescription}
                      disabled={isSubmitting}
                    />
                  </FormControl>

                  <Block marginTop="scale600">
                    <Button
                      type="submit"
                      size={SIZE.large}
                      isLoading={isSubmitting}
                      disabled={isSubmitting}
                      overrides={{ Root: { style: { width: '100%' } } }}
                    >
                      {t('family.setup.createButton')}
                    </Button>
                  </Block>
                </form>
              )}
            </Formik>
          </Block>
        )}

        {/* Find Family Form */}
        {setupOption === 'find' && (
          <Block>
            <HeadingMedium marginBottom="scale600">{t('family.setup.findTitle')}</HeadingMedium>

            <Formik
              initialValues={{ searchTerm: '' }}
              validationSchema={findFamilySchema}
              onSubmit={handleSearchFamilies}
            >
              {({
                values,
                errors,
                touched,
                handleChange,
                handleBlur,
                handleSubmit,
                isSubmitting,
              }) => (
                <form onSubmit={handleSubmit}>
                  <FormControl
                    label={t('family.setup.searchLabel')}
                    error={touched.searchTerm && errors.searchTerm ? errors.searchTerm : null}
                  >
                    <Input
                      name="searchTerm"
                      placeholder={t('family.setup.searchPlaceholder')}
                      value={values.searchTerm}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      error={touched.searchTerm && !!errors.searchTerm}
                      disabled={isSubmitting || isSearching}
                    />
                  </FormControl>

                  <Block marginTop="scale400" marginBottom="scale600">
                    <Button
                      type="submit"
                      size={SIZE.large}
                      isLoading={isSubmitting || isSearching}
                      disabled={isSubmitting || isSearching}
                      overrides={{ Root: { style: { width: '100%' } } }}
                    >
                      {t('family.setup.searchButton')}
                    </Button>
                  </Block>
                </form>
              )}
            </Formik>

            {/* Search Results */}
            {isSearching && (
              <Block textAlign="center" paddingTop="scale600">
                <Spinner size={SIZE.medium} />
                <ParagraphMedium marginTop="scale400">{t('family.setup.searching')}</ParagraphMedium>
              </Block>
            )}

            {searchResults.length > 0 && (
              <Block>
                <LabelMedium marginBottom="scale400">{t('family.setup.results')}</LabelMedium>
                {searchResults.map(family => (
                  <Card key={family.id} overrides={{ Root: { style: { marginBottom: '16px' } } }}>
                    <StyledBody>
                      <Block
                        display="flex"
                        justifyContent="space-between"
                        alignItems="center"
                      >
                        <Block>
                          <HeadingMedium marginBottom="scale200">{family.name}</HeadingMedium>
                          {family.description && (
                            <ParagraphMedium marginBottom="scale200">{family.description}</ParagraphMedium>
                          )}
                          <ParagraphMedium color="contentSecondary">
                            {t('family.setup.ownerMembers', {
                              name: `${family.owner.firstName} ${family.owner.lastName}`,
                              count: family.memberCount,
                            })}
                          </ParagraphMedium>
                        </Block>
                        <Button
                          kind={KIND.primary}
                          size={SIZE.compact}
                          onClick={() => handleRequestJoin(family.id)}
                        >
                          {t('family.setup.requestJoin')}
                        </Button>
                      </Block>
                    </StyledBody>
                  </Card>
                ))}
              </Block>
            )}

            {!isSearching && searchResults.length === 0 && hasSearched && (
              <Block textAlign="center" paddingTop="scale600">
                <ParagraphMedium color="contentSecondary">
                  {t('family.setup.noResults')}
                </ParagraphMedium>
              </Block>
            )}
          </Block>
        )}
      </Block>
    </Block>
  );
};

export default FamilySetupPage;
