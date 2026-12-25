import React from 'react';
import { Block } from 'baseui/block';

import useFormat from '../../hooks/use-format';

const colorMapper = {
  USD: 'positive500',
  EUR: 'accent500',
  PLN: 'warning500',
  default: 'grey',
};

// Without `amount` it renders the currency code as before; with `amount` it renders the
// amount formatted for the active language in the currency given by `value`.
const Currency = ({ value, amount }) => {
  const { formatMoney } = useFormat();

  return (
    <Block color={colorMapper[value] || colorMapper.default}>
      {amount === undefined ? value : formatMoney(amount, value)}
    </Block>
  );
};

export default Currency;
