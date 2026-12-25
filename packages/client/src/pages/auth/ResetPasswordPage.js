import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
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

import { RESET_PASSWORD } from '../../gql/auth';

const MIN_PASSWORD_LENGTH = 8;

const buildValidationSchema = t => Yup.object({
  newPassword: Yup.string()
    .min(MIN_PASSWORD_LENGTH, t('auth.validation.newPasswordMin', { min: MIN_PASSWORD_LENGTH }))
    .required(t('auth.validation.newPasswordRequired')),
  confirmPassword: Yup.string()
    .oneOf([Yup.ref('newPassword')], t('auth.validation.passwordsMustMatch'))
    .required(t('auth.validation.confirmRequired')),
});

const ResetPasswordPage = () => {
  const { t, i18n } = useTranslation();
  const validationSchema = useMemo(() => buildValidationSchema(t), [t]);
  const navigate = useNavigate();
  const { token } = useParams();
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!token) {
      toaster.negative(i18n.t('auth.resetPassword.invalidToken'));
      navigate('/auth/login');
    }
  }, [token, navigate, i18n]);

  const [resetPassword] = useMutation(RESET_PASSWORD, {
    onCompleted: () => {
      toaster.positive(t('auth.resetPassword.success'));
      // Redirect to login after success
      setTimeout(() => navigate('/auth/login'), 2000);
    },
    onError: error => {
      console.error('Reset password error:', error);
      if (error.message.includes('Invalid or expired')) {
        toaster.negative(t('auth.resetPassword.expired'));
      } else {
        toaster.negative(t('auth.resetPassword.failed'));
      }
    },
  });

  const handleSubmit = async (values, { setSubmitting, _setFieldError }) => {
    try {
      setIsLoading(true);
      await resetPassword({
        variables: {
          input: {
            token,
            newPassword: values.newPassword,
          },
        },
      });
    } catch (error) {
      console.error('Reset failed:', error);
      // Error handling is done in onError callback
    } finally {
      setIsLoading(false);
      setSubmitting(false);
    }
  };

  if (!token) {
    return null; // Will redirect in useEffect
  }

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
            {t('auth.resetPassword.title')}
          </HeadingXLarge>
          <ParagraphMedium color="contentSecondary">
            {t('auth.resetPassword.subtitle', { min: MIN_PASSWORD_LENGTH })}
          </ParagraphMedium>
        </Block>

        <Formik
          initialValues={{ newPassword: '', confirmPassword: '' }}
          validationSchema={validationSchema}
          onSubmit={handleSubmit}
        >
          {({ values, errors, touched, handleChange, handleBlur, handleSubmit, isSubmitting }) => (
            <form onSubmit={handleSubmit}>
              <Block marginBottom="scale600">
                <FormControl
                  label={t('auth.fields.newPassword')}
                  error={touched.newPassword && errors.newPassword ? errors.newPassword : null}
                >
                  <Input
                    name="newPassword"
                    type="password"
                    placeholder={t('auth.fields.newPasswordPlaceholder')}
                    value={values.newPassword}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    error={touched.newPassword && !!errors.newPassword}
                  />
                </FormControl>
              </Block>

              <Block marginBottom="scale600">
                <FormControl
                  label={t('auth.fields.confirmPassword')}
                  error={touched.confirmPassword && errors.confirmPassword ? errors.confirmPassword : null}
                >
                  <Input
                    name="confirmPassword"
                    type="password"
                    placeholder={t('auth.fields.confirmNewPasswordPlaceholder')}
                    value={values.confirmPassword}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    error={touched.confirmPassword && !!errors.confirmPassword}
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
                  {isLoading ? t('auth.resetPassword.buttonLoading') : t('auth.resetPassword.button')}
                </Button>
              </Block>

              <Block textAlign="center">
                <ParagraphMedium>
                  <Link to="/auth/login" style={{ color: '#0070f3', textDecoration: 'none' }}>
                    {t('auth.resetPassword.back')}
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

export default ResetPasswordPage;
