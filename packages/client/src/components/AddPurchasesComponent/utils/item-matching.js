// An item is a name within a category. Keyed by the pair, so two rows with one name in different
// categories find their own items instead of the last one listed.
export const itemKey = (name, category) => JSON.stringify([name, category]);

export const indexItems = items =>
  (items || []).reduce((map, item) => {
    map.set(itemKey(item.name, item.category), item);
    return map;
  }, new Map());

// The distinct name+category pairs of the rows that have no item yet
export const missingItems = (purchases, itemsByKey) => {
  const missing = new Map();
  purchases.forEach(({ name, category }) => {
    const key = itemKey(name, category);
    if (!itemsByKey.has(key) && !missing.has(key)) {
      missing.set(key, { name, category });
    }
  });
  return [...missing.values()];
};

export class ItemNotFoundError extends Error {
  constructor(name, category) {
    super(`Item not found: ${name} (${category})`);
    this.name = 'ItemNotFoundError';
    this.itemName = name;
    this.category = category;
  }
}

// Rows with the id of their item instead of name and category. Throws ItemNotFoundError when a
// row has no item, so nothing is sent for it.
export const withItemIds = (purchases, itemsByKey) =>
  purchases.map(({ name, category, ...rest }) => {
    const item = itemsByKey.get(itemKey(name, category));
    if (!item) {
      throw new ItemNotFoundError(name, category);
    }
    return { ...rest, itemId: item.id };
  });
