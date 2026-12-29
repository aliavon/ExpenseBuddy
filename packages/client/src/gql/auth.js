import { gql } from '@apollo/client';

export const REQUEST_PASSWORD_RESET = gql`
  mutation RequestPasswordReset($email: String!) {
    requestPasswordReset(email: $email)
  }
`;

export const RESET_PASSWORD = gql`
  mutation ResetPassword($input: ResetPasswordInput!) {
    resetPassword(input: $input)
  }
`;

export const REGISTER_MUTATION = gql`
  mutation Register($input: RegisterInput!) {
    register(input: $input) {
      success
      message
    }
  }
`;

export const SEND_VERIFICATION_EMAIL_MUTATION = gql`
  mutation SendVerificationEmail($email: String!) {
    sendVerificationEmail(email: $email)
  }
`;

export const VERIFY_EMAIL_MUTATION = gql`
  mutation VerifyEmail($token: String!) {
    verifyEmail(token: $token)
  }
`;

export const UPDATE_PROFILE_MUTATION = gql`
  mutation UpdateUser($user: UpdateUserInput!) {
    updateUser(user: $user) {
      id
      firstName
      middleName
      lastName
      email
      isEmailVerified
      familyId
      roleInFamily
    }
  }
`;

export const UPDATE_LANGUAGE_MUTATION = gql`
  mutation UpdateUserLanguage($user: UpdateUserInput!) {
    updateUser(user: $user) {
      id
      language
    }
  }
`;

export const CHANGE_PASSWORD_MUTATION = gql`
  mutation ChangePassword($input: ChangePasswordInput!) {
    changePassword(input: $input)
  }
`;

export const REQUEST_EMAIL_CHANGE_MUTATION = gql`
  mutation RequestEmailChange($input: RequestEmailChangeInput!) {
    requestEmailChange(input: $input)
  }
`;

export const CONFIRM_EMAIL_CHANGE_MUTATION = gql`
  mutation ConfirmEmailChange($token: String!) {
    confirmEmailChange(token: $token)
  }
`;

export const REQUEST_TELEGRAM_LINK_MUTATION = gql`
  mutation RequestTelegramLink {
    requestTelegramLink {
      deepLink
      expiresAt
    }
  }
`;

export const CANCEL_TELEGRAM_LINK_MUTATION = gql`
  mutation CancelTelegramLink {
    cancelTelegramLink
  }
`;

export const UNLINK_TELEGRAM_MUTATION = gql`
  mutation UnlinkTelegram {
    unlinkTelegram {
      id
      telegram {
        isLinked
        username
        linkedAt
      }
    }
  }
`;
