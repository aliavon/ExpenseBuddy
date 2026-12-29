import { useCreateMoneyBundle, useUpdateMoneyBundle, useDeleteMoneyBundle, verifyMutateHookExports } from '../index';

describe('GraphQL Mutate Hooks Index', () => {
  it('should have verifyMutateHookExports function that returns hook metadata', () => {
    const hookMetadata = verifyMutateHookExports();
    expect(hookMetadata).toEqual({
      totalHooks: 3,
      hooksAvailable: [
        'useCreateMoneyBundle',
        'useUpdateMoneyBundle', 
        'useDeleteMoneyBundle'
      ]
    });
  });
  it('should export all mutation hooks', () => {
    expect(useCreateMoneyBundle).toBeDefined();
    expect(useUpdateMoneyBundle).toBeDefined();
    expect(useDeleteMoneyBundle).toBeDefined();
    
    expect(typeof useCreateMoneyBundle).toBe('function');
    expect(typeof useUpdateMoneyBundle).toBe('function');
    expect(typeof useDeleteMoneyBundle).toBe('function');
  });

  it('should export useCreateMoneyBundle', () => {
    expect(useCreateMoneyBundle).toBeDefined();
    expect(typeof useCreateMoneyBundle).toBe('function');
  });

  it('should export useUpdateMoneyBundle', () => {
    expect(useUpdateMoneyBundle).toBeDefined();
    expect(typeof useUpdateMoneyBundle).toBe('function');
  });

  it('should export useDeleteMoneyBundle', () => {
    expect(useDeleteMoneyBundle).toBeDefined();
    expect(typeof useDeleteMoneyBundle).toBe('function');
  });

  it('should import individual hooks without errors', () => {
    expect(() => require('../use-create-money-bundle')).not.toThrow();
    expect(() => require('../use-delete-money-bundle')).not.toThrow();
    expect(() => require('../use-update-money-bundle')).not.toThrow();
  });
}); 