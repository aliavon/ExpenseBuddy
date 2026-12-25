// Installs a matchMedia that evaluates max-width queries against a settable width and notifies listeners
export const installViewport = initialWidth => {
  let width = initialWidth;
  const registry = [];
  const matches = query => {
    const m = /max-width:\s*(\d+)px/.exec(query);
    return m ? width <= Number(m[1]) : false;
  };
  window.matchMedia = query => {
    const list = {
      media: query,
      get matches() {
        return matches(query);
      },
      addEventListener: (_, cb) => registry.push(cb),
      removeEventListener: (_, cb) => {
        const i = registry.indexOf(cb);
        if (i >= 0) {
          registry.splice(i, 1);
        }
      },
    };
    return list;
  };
  return {
    setWidth: w => {
      width = w;
      registry.slice().forEach(cb => cb());
    },
    remove: () => {
      delete window.matchMedia;
    },
  };
};

export default installViewport;
