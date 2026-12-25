import routes from '../../constants/routes';

// titleKey is translated where the navigation is rendered; itemId is the route
export const navItems = [
  { titleKey: 'nav.addPurchases', itemId: '/add' },
  { titleKey: 'nav.viewPurchases', itemId: '/view' },
  { titleKey: 'nav.inventory', itemId: routes.inventory },
  { titleKey: 'nav.shoppingLists', itemId: routes.shoppingLists },
  { titleKey: 'nav.familyIncome', itemId: '/income' },
  { titleKey: 'nav.familyDashboard', itemId: '/family' },
];
