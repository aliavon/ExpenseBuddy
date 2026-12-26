// The access token lives in this module's memory only: a script on the page cannot read it back
// from storage, and a reload drops it. A reload gets a new one from the httpOnly refresh cookie.
let accessToken = null;

export const getAccessToken = () => accessToken;

export const setAccessToken = token => {
  accessToken = token || null;
};

export const clearAccessToken = () => {
  accessToken = null;
};

// Earlier versions kept both tokens in localStorage, where any script of the origin could read
// them. Removed on load so a token left behind by an old session does not linger.
export const purgeLegacyTokens = () => {
  try {
    window.localStorage.removeItem('accessToken');
    window.localStorage.removeItem('refreshToken');
  } catch (error) {
    // storage can be blocked by the browser; there is nothing to purge then
  }
};
