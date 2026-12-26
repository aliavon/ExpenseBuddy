// In-memory stand-in for the slice of the mongodb driver the backup package uses.
// `hooks.beforeDelete(name)` runs before each deleteMany; `failInsertOn` makes
// insertMany throw for one collection.
function createFakeMongo({ data = {}, failInsertOn, hooks = {} } = {}) {
  const store = new Map(Object.entries(data).map(([name, docs]) => [name, [...docs]]));
  const calls = [];

  class FakeClient {
    async connect() {}
    async close() {}
    db() {
      return {
        listCollections: () => ({
          toArray: async () => [...store.keys()].map((name) => ({ name })),
        }),
        collection: (name) => ({
          find: () => ({ toArray: async () => [...(store.get(name) || [])] }),
          deleteMany: async () => {
            if (hooks.beforeDelete) hooks.beforeDelete(name);
            calls.push(['deleteMany', name]);
            if (store.has(name)) store.set(name, []);
          },
          insertMany: async (docs) => {
            if (failInsertOn === name) throw new Error('insert failed');
            calls.push(['insertMany', name, docs.length]);
            store.set(name, [...(store.get(name) || []), ...docs]);
          },
        }),
      };
    }
  }

  return {
    MongoClientImpl: FakeClient,
    calls,
    snapshot: () => Object.fromEntries([...store.entries()].map(([k, v]) => [k, [...v]])),
    deleteCalls: () => calls.filter(([kind]) => kind === 'deleteMany'),
  };
}

module.exports = { createFakeMongo };
