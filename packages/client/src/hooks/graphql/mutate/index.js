import useCreateMoneyBundle from './use-create-money-bundle';
import useDeleteMoneyBundle from './use-delete-money-bundle';
import useUpdateMoneyBundle from './use-update-money-bundle';

export { useCreateMoneyBundle, useUpdateMoneyBundle, useDeleteMoneyBundle };

export const verifyMutateHookExports = () => ({
  totalHooks: 3,
  hooksAvailable: ['useCreateMoneyBundle', 'useUpdateMoneyBundle', 'useDeleteMoneyBundle'],
});
