import React, { useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Formik } from 'formik';
import * as Yup from 'yup';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@apollo/client';
import { Block } from 'baseui/block';
import { FormControl } from 'baseui/form-control';
import { Input } from 'baseui/input';
import { Button, SIZE } from 'baseui/button';
import { HeadingXLarge, ParagraphMedium } from 'baseui/typography';
import { toaster } from 'baseui/toast';

import { REQUEST_PASSWORD_RESET } from '../../gql/auth';

const buildValidationSchema = t => Yup.object({
  email: Yup.string()
    .email(t('auth.validation.emailInvalid'))
    .required(t('auth.validation.emailRequired')),
});

const RequestPasswordResetPage = () => {
  const { t } = useTranslation();
  const validationSchema = useMemo(() => buildValidationSchema(t), [t]);
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);

  const [requestPasswordReset] = useMutation(REQUEST_PASSWORD_RESET, {
    onCompleted: () => {
      toaster.positive(t('auth.requestReset.sent'));
      // Redirect back to login after success
      setTimeout(() => navigate('/auth/login'), 2000);
    },
    onError: error => {
      console.error('Request password reset error:', error);
      toaster.negative(t('auth.requestReset.failed'));
    },
  });

  const handleSubmit = async (values, { setSubmitting, _setFieldError }) => {
    try {
      setIsLoading(true);
      await requestPasswordReset({
        variables: { email: values.email },
      });
    } catch (error) {
      console.error('Request failed:', error);
      // Error handling is done in onError callback
    } finally {
      setIsLoading(false);
      setSubmitting(false);
    }
  };

  return (
    <Block
      display="flex"
      justifyContent="center"
      alignItems="center"
      minHeight="100vh"
      backgroundColor="rgb(248, 249, 250)"
      padding="scale600"
    >
      <Block
        backgroundColor="white"
        padding="scale1000"
        overrides={{
          Block: {
            style: {
              borderRadius: '8px',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
              width: '100%',
              maxWidth: '400px',
            },
          },
        }}
      >
        <Block marginBottom="scale800">
          <HeadingXLarge marginBottom="scale400">
            {t('auth.requestReset.title')}
          </HeadingXLarge>
          <ParagraphMedium color="contentSecondary">
            {t('auth.requestReset.subtitle')}
          </ParagraphMedium>
        </Block>

        <Formik
          initialValues={{ email: '' }}
          validationSchema={validationSchema}
          onSubmit={handleSubmit}
        >
          {({ values, errors, touched, handleChange, handleBlur, handleSubmit, isSubmitting }) => (
            <form onSubmit={handleSubmit}>
              <Block marginBottom="scale600">
                <FormControl
                  label={t('auth.fields.email')}
                  error={touched.email && errors.email ? errors.email : null}
                >
                  <Input
                    name="email"
                    type="email"
                    placeholder={t('auth.fields.emailPlaceholder')}
                    value={values.email}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    error={touched.email && !!errors.email}
                  />
                </FormControl>
              </Block>

              <Block marginBottom="scale600">
                <Button
                  type="submit"
                  size={SIZE.large}
                  disabled={isSubmitting || isLoading}
                  overrides={{
                    BaseButton: {
                      style: {
                        width: '100%',
                      },
                    },
                  }}
                >
                  {isLoading ? t('auth.requestReset.buttonLoading') : t('auth.requestReset.button')}
                </Button>
              </Block>

              <Block textAlign="center">
                <ParagraphMedium>
                  {t('auth.requestReset.remember')}
                  {' '}
                  <Link to="/auth/login" style={{ color: '#0070f3', textDecoration: 'none' }}>
                    {t('auth.requestReset.back')}
                  </Link>
                </ParagraphMedium>
              </Block>
            </form>
          )}
        </Formik>
      </Block>
    </Block>
  );
};

export default RequestPasswordResetPage;
