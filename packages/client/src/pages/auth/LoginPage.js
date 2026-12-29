import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useMutation } from '@apollo/client';
import { Formik } from 'formik';
import * as Yup from 'yup';
import { useTranslation } from 'react-i18next';
import { Block } from 'baseui/block';
// Card replaced with styled Block
import { FormControl } from 'baseui/form-control';
import { Input } from 'baseui/input';
import { Button, SIZE, KIND } from 'baseui/button';
import { HeadingXLarge, ParagraphMedium } from 'baseui/typography';

import { useAuth } from '../../contexts/AuthContext';
import { SEND_VERIFICATION_EMAIL_MUTATION } from '../../gql/auth';
import LanguageSelect from '../../components/profile/LanguageSelect';

const buildValidationSchema = t => Yup.object({
  email: Yup.string()
    .email(t('auth.validation.emailInvalid'))
    .required(t('auth.validation.emailRequired')),
  password: Yup.string()
    .min(6, t('auth.validation.passwordMin', { min: 6 }))
    .required(t('auth.validation.passwordRequired')),
});

const LoginPage = () => {
  const { t } = useTranslation();
  const validationSchema = useMemo(() => buildValidationSchema(t), [t]);
  const navigate = useNavigate();
  const { login, isAuthenticated, isLoading: authLoading } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [loginError, setLoginError] = useState(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState(null);
  const [resendState, setResendState] = useState('idle');
  const [sendVerification] = useMutation(SEND_VERIFICATION_EMAIL_MUTATION);

  // Redirect authenticated users
  useEffect(() => {
    if (isAuthenticated && !authLoading) {
      navigate('/add', { replace: true });
    }
  }, [isAuthenticated, authLoading, navigate]);

  // Don't show login form if user is authenticated or being redirected
  if (isAuthenticated || authLoading) {
    return null;
  }

  const handleResend = async () => {
    setResendState('sending');
    try {
      await sendVerification({ variables: { email: unverifiedEmail } });
      setResendState('sent');
    } catch (error) {
      console.error('Resend verification failed:', error);
      setResendState('failed');
    }
  };

  const handleSubmit = async (values, { setSubmitting }) => {
    try {
      setIsLoading(true);
      setLoginError(null);
      setUnverifiedEmail(null);
      setResendState('idle');
      await login(values.email, values.password);

      // Don't show success toast immediately - wait for full auth completion
      // Success handling moved to AuthContext

      // Redirect to main page
      navigate('/add');
    } catch (error) {
      console.error('Login failed:', error);

      const code = error?.graphQLErrors?.[0]?.extensions?.code;
      if (code === 'INVALID_CREDENTIALS') {
        setLoginError(t('auth.signIn.invalidCredentials'));
      } else if (code === 'PASSWORD_RESET_REQUIRED') {
        setLoginError(t('auth.signIn.passwordResetRequired'));
      } else if (code === 'EMAIL_NOT_VERIFIED') {
        setLoginError(t('auth.signIn.emailNotVerified'));
        setUnverifiedEmail(values.email);
      } else if (code === 'RATE_LIMITED') {
        setLoginError(t('auth.signIn.tooManyAttempts'));
      } else if (error?.graphQLErrors?.length) {
        setLoginError(error.graphQLErrors[0].message);
      } else {
        setLoginError(t('auth.signIn.loginFailed'));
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
      height="100vh"
      backgroundColor="primary50"
      padding="scale600"
    >
      <Block
        width="400px"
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
              {t('auth.signIn.title')}
            </HeadingXLarge>
            <ParagraphMedium color="contentSecondary">
              {t('auth.signIn.subtitle')}
            </ParagraphMedium>
          </Block>

          {/* Form */}
          <Formik
            initialValues={{
              email: '',
              password: '',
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
                {loginError && (
                  <Block
                    role="alert"
                    marginBottom="scale500"
                    padding="scale500"
                    backgroundColor="negative50"
                    color="negative"
                    overrides={{ Block: { style: { borderRadius: '4px', fontSize: '14px' } } }}
                  >
                    {loginError}
                    {unverifiedEmail && (
                      <Block marginTop="scale300">
                        {resendState === 'sent' ? t('auth.signIn.resendSent') : (
                          <Button
                            type="button"
                            size={SIZE.compact}
                            kind={KIND.secondary}
                            isLoading={resendState === 'sending'}
                            onClick={handleResend}
                          >
                            {t('auth.signIn.resend')}
                          </Button>
                        )}
                        {resendState === 'failed' && (
                          <Block marginTop="scale200">{t('auth.signIn.resendFailed')}</Block>
                        )}
                      </Block>
                    )}
                  </Block>
                )}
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
                    placeholder={t('auth.fields.passwordPlaceholder')}
                    value={values.password}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    error={touched.password && !!errors.password}
                    disabled={isLoading}
                    autoComplete="current-password"
                  />
                </FormControl>

                <Block marginTop="scale600">
                  <Button
                    type="submit"
                    size={SIZE.large}
                    isLoading={isLoading || isSubmitting}
                    disabled={isLoading || isSubmitting}
                    overrides={{ Root: { style: { width: '100%' } } }}
                  >
                    {isLoading ? t('auth.signIn.buttonLoading') : t('auth.signIn.button')}
                  </Button>
                </Block>

                <Block textAlign="center" marginTop="scale600">
                  <ParagraphMedium>
                    <Link
                      to="/auth/request-reset"
                      style={{
                        color: '#0070f3',
                        textDecoration: 'none',
                        fontSize: '14px',
                      }}
                    >
                      {t('auth.signIn.forgot')}
                    </Link>
                  </ParagraphMedium>
                  <ParagraphMedium marginTop="scale300">
                    {t('auth.signIn.noAccount')}
                    {' '}
                    <Link
                      to="/auth/register"
                      style={{
                        color: '#0070f3',
                        textDecoration: 'none',
                        fontSize: '14px',
                        fontWeight: 'bold',
                      }}
                    >
                      {t('auth.signIn.createAccount')}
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

export default LoginPage;
