const root = '/';
const capital = '/capital';
const investmentCalculator = '/investment-calculator';
const expenses = '/expenses';
const income = '/income';
const login = '/login';
const authLogin = '/auth/login';
const register = '/auth/register';
const requestReset = '/auth/request-reset';
const resetPassword = '/auth/reset/:token';
const verifyEmail = '/auth/verify-email';
const confirmEmailChange = '/auth/confirm-email-change';
const familyInvitation = '/auth/family-invitation';
const inventory = '/inventory';
const shoppingLists = '/shopping-lists';
const shoppingListDetail = `${shoppingLists}/:listId`;

const routes = {
  root,
  capital,
  investmentCalculator,
  expenses,
  income,
  login,
  authLogin,
  register,
  requestReset,
  resetPassword,
  verifyEmail,
  confirmEmailChange,
  familyInvitation,
  inventory,
  shoppingLists,
  shoppingListDetail,
};

// A route up to its first parameter: the part of the URL every address of that route starts with
export const routePrefix = path => path.split('/:')[0];

// Pages a signed-out visitor may be on: a failed request there must not bounce them to /login
export const authPaths = [
  login,
  authLogin,
  register,
  requestReset,
  resetPassword,
  verifyEmail,
  confirmEmailChange,
  familyInvitation,
].map(routePrefix);

export function shoppingListDetailPath(listId) {
  return `${shoppingLists}/${encodeURIComponent(String(listId))}`;
}

export default routes;
