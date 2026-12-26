import { createUploadLink } from 'apollo-upload-client';

// A relative path goes to whichever host served the page: nginx proxies /graphql to the server in
// every deployment, and `proxy` in package.json does it for `yarn start`. A fixed host would make
// every deployed browser call its own localhost.
export const graphqlUri = (configured = process.env.REACT_APP_GRAPHQL_URL) => {
  const value = typeof configured === 'string' ? configured.trim() : '';
  return value || '/graphql';
};

export const createGraphqlLink = configured =>
  createUploadLink({
    uri: graphqlUri(configured),
    // the refresh cookie is httpOnly and Strict: the browser sends it with same-origin requests
    credentials: 'same-origin',
    headers: { 'Apollo-Require-Preflight': 'true' },
  });
