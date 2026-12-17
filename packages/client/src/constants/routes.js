const root = '/';
const capital = '/capital';
const investmentCalculator = '/investment-calculator';
const expenses = '/expenses';
const income = '/income';
const login = '/login';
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
  inventory,
  shoppingLists,
  shoppingListDetail,
};

export function shoppingListDetailPath(listId) {
  return `${shoppingLists}/${encodeURIComponent(String(listId))}`;
}

export default routes;
