import React, { useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useMutation } from '@apollo/client';
import { Formik } from 'formik';
import * as Yup from 'yup';
import { useTranslation } from 'react-i18next';
import { Block } from 'baseui/block';
import { FormControl } from 'baseui/form-control';
import { Input } from 'baseui/input';
import { Button, SIZE } from 'baseui/button';
import { HeadingXLarge, ParagraphMedium, LabelMedium } from 'baseui/typography';
import { toaster } from 'baseui/toast';

import { REGISTER_MUTATION } from '../../gql/auth';
import LanguageSelect from '../../components/profile/LanguageSelect';

// the server refuses a shorter password
const MIN_PASSWORD_LENGTH = 8;

const buildValidationSchema = t => Yup.object({
  firstName: Yup.string()
    .required(t('auth.validation.firstNameRequired'))
    .min(2, t('auth.validation.nameMin', { min: 2 })),
  lastName: Yup.string()
    .required(t('auth.validation.lastNameRequired'))
    .min(2, t('auth.validation.nameMin', { min: 2 })),
  middleName: Yup.string(),
  email: Yup.string()
    .email(t('auth.validation.emailInvalid'))
    .required(t('auth.validation.emailRequired')),
  password: Yup.string()
    .min(MIN_PASSWORD_LENGTH, t('auth.validation.passwordMin', { min: MIN_PASSWORD_LENGTH }))
    .required(t('auth.validation.passwordRequired')),
  confirmPassword: Yup.string()
    .oneOf([Yup.ref('password'), null], t('auth.validation.passwordsMustMatch'))
    .required(t('auth.validation.confirmRequired')),
});

const RegisterPage = () => {
  const { t } = useTranslation();
  const validationSchema = useMemo(() => buildValidationSchema(t), [t]);
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);

  const [registerUser] = useMutation(REGISTER_MUTATION, {
    onCompleted: data => {
      toaster.positive(data.register.message || t('auth.register.success'));
      navigate('/auth/login');
    },
    onError: error => {
      console.error('Registration error:', error);

      if (error.message.includes('already exists')) {
        toaster.negative(t('auth.register.toastExists'));
      } else {
        toaster.negative(t('auth.register.failed'));
      }
    },
  });

  const handleSubmit = async (values, { setSubmitting, setFieldError }) => {
    try {
      setIsLoading(true);

      await registerUser({
        variables: {
          input: {
            firstName: values.firstName,
            lastName: values.lastName,
            middleName: values.middleName || '',
            email: values.email,
            password: values.password,
          },
        },
      });
    } catch (error) {
      console.error('Registration failed:', error);

      // Set specific field errors for better UX
      if (error.message.includes('already exists')) {
        setFieldError('email', t('auth.register.fieldExists'));
      }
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
      backgroundColor="primary50"
      padding="scale600"
    >
      <Block
        width="500px"
        maxWidth="90vw"
        backgroundColor="backgroundPrimary"
        borderRadius="scale300"
        boxShadow="0 4px 6px rgba(0, 0, 0, 0.1)"
      >
        <Block padding="scale800">
          <Block
            display="flex" justifyContent="flex-end"
            marginBottom="scale400">
            <LanguageSelect />
          </Block>

          {/* Header */}
          <Block
            marginBottom="scale800"
            textAlign="center"
          >
            <HeadingXLarge marginBottom="scale400">
              {t('auth.register.title')}
            </HeadingXLarge>
            <ParagraphMedium color="contentSecondary">
              {t('auth.register.subtitle')}
            </ParagraphMedium>
          </Block>

          {/* Form */}
          <Formik
            initialValues={{
              firstName: '',
              lastName: '',
              middleName: '',
              email: '',
              password: '',
              confirmPassword: '',
            }}
            validationSchema={validationSchema}
            onSubmit={handleSubmit}
          >
            {({
              values,
              errors,
              touched,
              handleChange,
              handleBlur,
              handleSubmit: formikSubmit,
              isSubmitting,
            }) => (
              <form onSubmit={formikSubmit}>
                {/* Personal Information */}
                <Block marginBottom="scale600">
                  <LabelMedium marginBottom="scale400">{t('auth.register.personalInfo')}</LabelMedium>

                  <FormControl
                    label={t('auth.fields.firstName')}
                    error={touched.firstName && errors.firstName ? errors.firstName : null}
                  >
                    <Input
                      name="firstName"
                      placeholder={t('auth.fields.firstNamePlaceholder')}
                      value={values.firstName}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      error={touched.firstName && !!errors.firstName}
                      disabled={isLoading}
                      autoComplete="given-name"
                    />
                  </FormControl>

                  <FormControl
                    label={t('auth.fields.lastName')}
                    error={touched.lastName && errors.lastName ? errors.lastName : null}
                  >
                    <Input
                      name="lastName"
                      placeholder={t('auth.fields.lastNamePlaceholder')}
                      value={values.lastName}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      error={touched.lastName && !!errors.lastName}
                      disabled={isLoading}
                      autoComplete="family-name"
                    />
                  </FormControl>

                  <FormControl
                    label={t('auth.fields.middleName')}
                    error={touched.middleName && errors.middleName ? errors.middleName : null}
                  >
                    <Input
                      name="middleName"
                      placeholder={t('auth.fields.middleNamePlaceholder')}
                      value={values.middleName}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      error={touched.middleName && !!errors.middleName}
                      disabled={isLoading}
                      autoComplete="additional-name"
                    />
                  </FormControl>
                </Block>

                {/* Account Information */}
                <Block marginBottom="scale600">
                  <LabelMedium marginBottom="scale400">{t('auth.register.accountInfo')}</LabelMedium>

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
                      disabled={isLoading}
                      autoComplete="email"
                    />
                  </FormControl>

                  <FormControl
                    label={t('auth.fields.password')}
                    error={touched.password && errors.password ? errors.password : null}
                  >
                    <Input
                      name="password"
                      type="password"
                      placeholder={t('auth.fields.passwordPlaceholderMin8')}
                      value={values.password}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      error={touched.password && !!errors.password}
                      disabled={isLoading}
                      autoComplete="new-password"
                    />
                  </FormControl>

                  <FormControl
                    label={t('auth.fields.confirmPassword')}
                    error={touched.confirmPassword && errors.confirmPassword ? errors.confirmPassword : null}
                  >
                    <Input
                      name="confirmPassword"
                      type="password"
                      placeholder={t('auth.fields.confirmPasswordPlaceholder')}
                      value={values.confirmPassword}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      error={touched.confirmPassword && !!errors.confirmPassword}
                      disabled={isLoading}
                      autoComplete="new-password"
                    />
                  </FormControl>
                </Block>

                <Block marginTop="scale600">
                  <Button
                    type="submit"
                    size={SIZE.large}
                    isLoading={isLoading || isSubmitting}
                    disabled={isLoading || isSubmitting}
                    overrides={{ Root: { style: { width: '100%' } } }}
                  >
                    {isLoading ? t('auth.register.buttonLoading') : t('auth.register.button')}
                  </Button>
                </Block>

                <Block textAlign="center" marginTop="scale600">
                  <ParagraphMedium>
                    {t('auth.register.haveAccount')}
                    {' '}
                    <Link
                      to="/auth/login"
                      style={{
                        color: '#0070f3',
                        textDecoration: 'none',
                        fontSize: '14px',
                      }}
                    >
                      {t('auth.register.signIn')}
                    </Link>
                  </ParagraphMedium>
                </Block>
              </form>
            )}
          </Formik>
        </Block>
      </Block>
    </Block>
  );
};

export default RegisterPage;
