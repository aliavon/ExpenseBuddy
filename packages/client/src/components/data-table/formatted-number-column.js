import React from 'react';
import { CustomColumn } from 'baseui/data-table';

// baseui Numerical and Datetime columns print raw values in a monospace font; this column renders a
// numeric value (a number or an epoch timestamp) through the caller's locale formatter and sorts it numerically.
const FormattedNumberColumn = ({ title, mapDataToValue, formatValue, fillWidth = false, align = 'right' }) => {
  const Cell = ({ value }) => (
    <div style={{ width: '100%', textAlign: align, fontVariantNumeric: 'tabular-nums' }}>
      {formatValue(value)}
    </div>
  );

  return CustomColumn({
    title,
    fillWidth,
    sortable: true,
    filterable: false,
    mapDataToValue,
    renderCell: Cell,
    sortFn: (a, b) => a - b,
  });
};

export default FormattedNumberColumn;
