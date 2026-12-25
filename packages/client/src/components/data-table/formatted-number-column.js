import React from 'react';
import { CustomColumn } from 'baseui/data-table';

// baseui NumericalColumn prints raw numbers; this column renders them through the caller's locale formatter.
const FormattedNumberColumn = ({ title, mapDataToValue, formatValue, fillWidth = false }) => {
  const Cell = ({ value }) => (
    <div style={{ width: '100%', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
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
