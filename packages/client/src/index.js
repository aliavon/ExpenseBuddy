import React from 'react';
import { createRoot } from 'react-dom/client';
import { from, ApolloProvider, ApolloClient, InMemoryCache } from '@apollo/client';

import { BrowserRouter } from 'react-router-dom';
import { Client as Styletron } from 'styletron-engine-monolithic';
import { Provider as StyletronProvider } from 'styletron-react';
import { LightTheme, BaseProvider, styled } from 'baseui';
import { ToasterContainer, PLACEMENT } from 'baseui/toast';

import App from './App';
import authLink from './apollo/authLink';
import { createGraphqlLink } from './apollo/graphqlLink';
import { AuthProvider } from './contexts/AuthContext';
import BaseuiLocale from './i18n/BaseuiLocale';
import 'reset-css';
import './responsive.css';
import './i18n';

import * as serviceWorker from './serviceWorker';

const uploadLink = createGraphqlLink();

// Combine auth link and upload link
const link = from([authLink, uploadLink]);

const cache = new InMemoryCache();
const client = new ApolloClient({
  cache: cache,
  link: link,
});

const engine = new Styletron();

const Centered = styled('div', {
  display: 'flex',
  justifyContent: 'flex-start',
  alignItems: 'center',
  height: '100%',
});

const container = document.getElementById('root');
const root = createRoot(container);

root.render(
  <ApolloProvider client={client}>
    <BrowserRouter>
      <StyletronProvider value={engine}>
        <BaseProvider theme={LightTheme}>
          <AuthProvider>
            <BaseuiLocale>
              <Centered>
                <App />
              </Centered>
              <ToasterContainer
                autoHideDuration={5000}
                placement={PLACEMENT.topRight}
              />
            </BaseuiLocale>
          </AuthProvider>
        </BaseProvider>
      </StyletronProvider>
    </BrowserRouter>
  </ApolloProvider>
);

// If you want your app to work offline and load faster, you can change
// unregister() to register() below. Note this comes with some pitfalls.
// Learn more about service workers: https://bit.ly/CRA-PWA
serviceWorker.unregister();
