import routes, { authPaths, routePrefix } from '../routes';

describe('authPaths', () => {
  it('lists only routes that exist in the route constants', () => {
    const known = Object.values(routes).map(routePrefix);

    expect(authPaths.length).toBeGreaterThan(0);
    for (const path of authPaths) {
      expect(known).toContain(path);
    }
  });

  it('covers every public auth page', () => {
    for (const route of [
      routes.login,
      routes.authLogin,
      routes.register,
      routes.requestReset,
      routes.resetPassword,
      routes.verifyEmail,
      routes.confirmEmailChange,
    ]) {
      expect(authPaths).toContain(routePrefix(route));
    }
  });

  it('does not list paths the router does not have', () => {
    expect(authPaths).not.toContain('/register');
    expect(authPaths).not.toContain('/auth/reset-password');
  });

  it('cuts a route at its first parameter', () => {
    expect(routePrefix('/auth/reset/:token')).toBe('/auth/reset');
    expect(routePrefix('/login')).toBe('/login');
  });
});
