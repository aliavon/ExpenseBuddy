const IncomeTypeResolver = {
  id: (incomeType) => {
    return incomeType.id || incomeType._id;
  },
};

module.exports = IncomeTypeResolver;
