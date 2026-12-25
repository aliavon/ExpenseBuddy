import React from 'react';
import { Skeleton } from 'baseui/skeleton';
import { Button } from 'baseui/button';
import { useTranslation } from 'react-i18next';

const commonProps = {
  height: '32px',
  width: 'auto',
  animation: true,
  overrides: { Root: { style: { borderRadius: '4px' } } },
};

const Preloader = ({ rows = 1 }) => {
  const { t } = useTranslation();

  return (
    <>
      {Array(rows).fill(null)
        .map((_, i) => (
          <React.Fragment key={i}>
            {' '}
            <Button
              isLoading
              disabled
              size="compact"
            >
              {t('purchases.add.copy')}
            </Button>
            <Skeleton {...commonProps} />
            <Skeleton {...commonProps} />
            <Skeleton {...commonProps} />
            <Skeleton {...commonProps} />
            <Skeleton {...commonProps} />
            <Skeleton {...commonProps} />
            <Skeleton {...commonProps} />
            <Skeleton {...commonProps} />
            <Button
              isLoading
              disabled
              size="mini"
              shape="circle"
            >
              X
            </Button>
          </React.Fragment>
        ))}

    </>
  );
};

export default Preloader;
