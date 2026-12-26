import { createUploadLink } from 'apollo-upload-client';
import { graphqlUri, createGraphqlLink } from '../graphqlLink';

jest.mock('apollo-upload-client', () => ({
  createUploadLink: jest.fn(() => ({ mocked: 'link' })),
}));

describe('graphqlUri', () => {
  it('is the relative path /graphql when nothing is configured', () => {
    expect(graphqlUri(undefined)).toBe('/graphql');
    expect(graphqlUri('')).toBe('/graphql');
    expect(graphqlUri('   ')).toBe('/graphql');
  });

  it('uses REACT_APP_GRAPHQL_URL when it is set', () => {
    expect(graphqlUri('https://api.example.com/graphql')).toBe('https://api.example.com/graphql');
  });

  it('does not point at the browser own localhost by default', () => {
    expect(graphqlUri(undefined)).not.toMatch(/localhost/);
  });
});

describe('createGraphqlLink', () => {
  beforeEach(() => createUploadLink.mockClear());

  it('builds the upload link for the relative path when no URL is set', () => {
    createGraphqlLink(undefined);

    expect(createUploadLink).toHaveBeenCalledWith(
      expect.objectContaining({ uri: '/graphql', credentials: 'same-origin' })
    );
  });

  it('builds the upload link for the configured URL', () => {
    createGraphqlLink('http://10.0.0.5:8000/graphql');

    expect(createUploadLink).toHaveBeenCalledWith(
      expect.objectContaining({ uri: 'http://10.0.0.5:8000/graphql' })
    );
  });

  it('keeps the preflight header the upload link needs', () => {
    createGraphqlLink(undefined);

    expect(createUploadLink.mock.calls[0][0].headers).toEqual({ 'Apollo-Require-Preflight': 'true' });
  });
});
