import useMoneyBundles from './use-money-bundles';
import useMoneySummary from './use-money-summary';
import useBundleTypesOptions from './use-bundle-types-options';
import useFeed from './use-feed';

export { useMoneyBundles, useMoneySummary, useBundleTypesOptions, useFeed };

export const verifyQueryHookExports = () => ({
  totalHooks: 4,
  hooksAvailable: [
    'useMoneyBundles',
    'useMoneySummary',
    'useBundleTypesOptions',
    'useFeed',
  ],
});
