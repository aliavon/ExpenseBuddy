import React, { useState } from 'react';
import { Input, SIZE as INPUT_SIZE } from 'baseui/input';
import { Select } from 'baseui/select';
import { Button, SIZE, SHAPE } from 'baseui/button';
import { FileUploader } from 'baseui/file-uploader';
import { Block } from 'baseui/block';
import { LabelMedium, LabelLarge, ParagraphSmall } from 'baseui/typography';
import { Checkbox } from 'baseui/checkbox';
import { toaster } from 'baseui/toast';
import { useTranslation } from 'react-i18next';

import useFormat from '../../hooks/use-format';
import useBreakpoint from '../../hooks/use-breakpoint';
import { BREAKPOINT, MIN_TOUCH_TARGET } from '../../constants/breakpoints';

import CategorySelect from '../form/category-select';
import NameSelect from '../form/name-select';
import Preloader from './preloader';
import { lidlParser, biedronkaParser, csvParser, auchanParser } from './utils';
import { getEmptyPurchase, fileUploadOptions, FILE_UPLOAD_TYPE, FILE_TYPES_TO_UPLOAD } from './constants';
import { useSavePurchases } from './use-save-purchases';
import { usePopulateCategories } from './use-populate-categories';

const AddPurchasesComponent = () => {
  const { t } = useTranslation();
  const { formatMoney } = useFormat();
  const breakpoint = useBreakpoint();
  const isDesktop = breakpoint === BREAKPOINT.DESKTOP;
  const isMobile = breakpoint === BREAKPOINT.MOBILE;
  const [purchases, setPurchases] = useState([getEmptyPurchase()]);
  const [csvType, setCsvType] = useState([fileUploadOptions[0]]);
  const [isFileParsing, setIsFileParsing] = useState(false);
  const [savePurchases, { loading }] = useSavePurchases();
  const [populateCategories, { loading: guessing }] = usePopulateCategories();

  const getHandleAddRow = (rowData = getEmptyPurchase(), index) => () => {
    if (typeof index === 'number') {
      setPurchases(prev => {
        let newData = [...prev];
        newData.splice(index + 1, 0, rowData);
        return newData;
      });
    } else {
      setPurchases(prev => [...prev, rowData]);
    }
  };

  const getHandleRemoveRow = index => () => {
    setPurchases(prev => {
      let newArr = [...prev];
      newArr.splice(index, 1);
      return newArr;
    });
  };

  const handleInputChange = (field, value, index) => {
    setPurchases(prev => {
      let newItem = { ...prev[index] };
      newItem[field] = value;
      let newArr = [...prev];
      newArr[index] = newItem;
      return newArr;
    });
  };

  const handleFileUpload = async file => {
    let beforeLoadTime = new Date().getTime();
    const csvAlgo = csvType[0]?.id;
    const reader = new FileReader();
    reader.readAsText(file);
    reader.onload = async () => {
      setIsFileParsing(true);
      let parsedPurchases = [getEmptyPurchase()];
      try {
        if (csvAlgo === FILE_UPLOAD_TYPE.BIEDRONKA) {
          parsedPurchases = await biedronkaParser(file);
        } else if (csvAlgo === FILE_UPLOAD_TYPE.LIDL) {
          parsedPurchases = await lidlParser(file);
        } else if (csvAlgo === FILE_UPLOAD_TYPE.AUCHAN) {
          parsedPurchases = await auchanParser(file);
        } else {
          parsedPurchases = csvParser(reader.result);
        }
        setPurchases(parsedPurchases);
        toaster.positive(t('purchases.add.parsed', { seconds: (new Date().getTime() - beforeLoadTime) / 1000 }));
      } catch (error) {
        toaster.negative(error.message);
      }
      setIsFileParsing(false);
    };
    // the uploader destructures the resolved value; parsing errors are reported by the toaster
    return {};
  };

  const handleSave = async () => {
    // the rows are cleared only after a save that went through
    const saved = await savePurchases({ purchases });
    if (saved) {
      setPurchases([getEmptyPurchase()]);
    }
  };

  const handlePopulateCategories = async () => {
    populateCategories({
      purchases,
      setPurchases,
    });
  };
  const totalSpending = purchases?.reduce((sum, purchase) => sum + purchase.price, 0) || 0;
  const isSomeCategoryEmpty = !!purchases.find(({ category }) => !category);

  return (
    <Block
      width="100%"
      display="flex"
      flexDirection="column"
      alignItems="stretch"
    >
      <LabelLarge>{t('purchases.add.title')}</LabelLarge>
      <ParagraphSmall>{t('purchases.add.intro')}</ParagraphSmall>
      <Block
        marginTop="16px"
        display="flex"
        flexDirection={isDesktop ? 'row' : 'column'}
        justifyContent="space-between"
        gridRowGap="16px"
      >
        <Block
          display="flex"
          flexDirection={isMobile ? 'column' : 'row'}
          gridColumnGap="14px"
          gridRowGap="12px"
          alignItems={isMobile ? 'stretch' : 'flex-start'}
        >
          <Block>
            <LabelMedium
              marginBottom="4px"
              marginTop="2px"
            >
              {t('purchases.add.fileType')}
            </LabelMedium>
            <Select
              disabled={isFileParsing}
              options={fileUploadOptions}
              value={csvType}
              placeholder={t('purchases.add.fileTypePlaceholder')}
              onChange={params => setCsvType(params.value)}
              clearable={false}
            />
          </Block>
          <FileUploader
            disabled={isFileParsing}
            fileRows={[]}
            maxFiles={1}
            processFileOnDrop={handleFileUpload}
            accept={FILE_TYPES_TO_UPLOAD[csvType[0]?.id] || FILE_TYPES_TO_UPLOAD.DEFAULT}
          />
        </Block>

        <Block
          display="flex"
          flexDirection={isMobile ? 'column' : 'row'}
          gridColumnGap="10px"
          gridRowGap="10px"
        >
          <Button
            disabled={!isSomeCategoryEmpty || guessing}
            onClick={handlePopulateCategories}
            isLoading={guessing}
            kind="secondary"
            size='large'
          >
            {t('purchases.add.guessCategories')}
          </Button>

          <Button
            onClick={handleSave}
            disabled={!totalSpending || isFileParsing || loading}
            isLoading={loading}
            size='large'
          >
            {t('purchases.add.save')}
            {` ${formatMoney(totalSpending)} ${t('common.currencySymbol')}`}
          </Button>
        </Block>
      </Block>

      {isDesktop ? (
        <Block
          display="grid"
          gridTemplateColumns="0.3fr 1fr 1.5fr 0.5fr 0.5fr 0.7fr 0.7fr 1fr 1fr 0.55fr auto"
          gridColumnGap="4px"
          gridRowGap="2px"
          marginTop="10px"
          marginBottom="10px"
          alignItems="center"
        >
          <div />
          <LabelMedium>{t('purchases.add.columns.category')}</LabelMedium>
          <LabelMedium>{t('purchases.add.columns.name')}</LabelMedium>
          <LabelMedium>{t('purchases.add.columns.quantity')}</LabelMedium>
          <LabelMedium>{t('purchases.add.columns.unit')}</LabelMedium>
          <LabelMedium>{t('purchases.add.columns.price')}</LabelMedium>
          <LabelMedium>{t('purchases.add.columns.discount')}</LabelMedium>
          <LabelMedium>{t('purchases.add.columns.date')}</LabelMedium>
          <LabelMedium>{t('purchases.add.columns.note')}</LabelMedium>
          <LabelMedium>{t('purchases.add.columns.stock')}</LabelMedium>
          <div />

          {!isFileParsing && purchases.map((p, index) => (
            <React.Fragment key={index}>
              <Button
                onClick={getHandleAddRow(p, index)}
                size={SIZE.compact}
              >
                {t('purchases.add.copy')}
              </Button>
              <CategorySelect
                size={INPUT_SIZE.mini}
                placeholder=""
                value={p.category}
                onChange={value => handleInputChange('category', value, index)}
              />
              <NameSelect
                size={INPUT_SIZE.mini}
                placeholder=""
                value={p.name}
                category={p.category}
                onChange={value => handleInputChange('name', value, index)}
              />
              <Input
                size={INPUT_SIZE.mini}
                value={p.quantity}
                onChange={e => handleInputChange('quantity', parseFloat(e.target.value), index)}
                type="number"
              />
              <Input
                size={INPUT_SIZE.mini}
                value={p.unit}
                onChange={e => handleInputChange('unit', e.target.value, index)}
              />
              <Input
                size={INPUT_SIZE.mini}
                value={p.price}
                onChange={e => handleInputChange('price', parseFloat(e.target.value), index)}
                type="number"
              />
              <Input
                size={INPUT_SIZE.mini}
                value={p.discount}
                onChange={e => handleInputChange('discount', parseFloat(e.target.value), index)}
                type="number"
              />
              <Input
                size={INPUT_SIZE.mini}
                value={p.date}
                onChange={e => handleInputChange('date', e.target.value, index)}
                type="date"
              />
              <Input
                size={INPUT_SIZE.mini}
                value={p.note}
                onChange={e => handleInputChange('note', e.target.value, index)}
              />
              <Checkbox
                checked={Boolean(p.applyToInventory)}
                onChange={e => handleInputChange('applyToInventory', e.target.checked, index)}
              >
                {t('purchases.add.addToInventory')}
              </Checkbox>
              <Button
                onClick={getHandleRemoveRow(index)}
                size={SIZE.mini}
                shape={SHAPE.circle}
              >
                X
              </Button>
            </React.Fragment>
          )
          ) || null}
          {isFileParsing && <Preloader rows={10} /> || null}
          <Button
            disabled={isFileParsing}
            onClick={getHandleAddRow()}
            size={SIZE.compact}
          >
            {t('purchases.add.add')}
          </Button>
        </Block>
      ) : (
        <Block
          marginTop="10px" marginBottom="10px"
          testid="purchases-compact">
          {isFileParsing ? <Preloader rows={10} /> : purchases.map((p, index) => (
            <Block
              key={index}
              testid="purchase-form-card"
              padding="scale500"
              marginBottom="scale500"
              backgroundColor="primary50"
              display="grid"
              gridTemplateColumns={isMobile ? '1fr' : '1fr 1fr'}
              gridColumnGap="12px"
              gridRowGap="8px"
              overrides={{ Block: { style: { borderRadius: '8px', boxSizing: 'border-box', minWidth: 0 } } }}
            >
              <Block>
                <LabelMedium>{t('purchases.add.columns.category')}</LabelMedium>
                <CategorySelect
                  placeholder=""
                  value={p.category}
                  onChange={value => handleInputChange('category', value, index)}
                />
              </Block>
              <Block>
                <LabelMedium>{t('purchases.add.columns.name')}</LabelMedium>
                <NameSelect
                  placeholder=""
                  value={p.name}
                  category={p.category}
                  onChange={value => handleInputChange('name', value, index)}
                />
              </Block>
              <Block>
                <LabelMedium>{t('purchases.add.columns.quantity')}</LabelMedium>
                <Input
                  value={p.quantity}
                  onChange={e => handleInputChange('quantity', parseFloat(e.target.value), index)}
                  type="number"
                />
              </Block>
              <Block>
                <LabelMedium>{t('purchases.add.columns.unit')}</LabelMedium>
                <Input
                  value={p.unit}
                  onChange={e => handleInputChange('unit', e.target.value, index)}
                />
              </Block>
              <Block>
                <LabelMedium>{t('purchases.add.columns.price')}</LabelMedium>
                <Input
                  value={p.price}
                  onChange={e => handleInputChange('price', parseFloat(e.target.value), index)}
                  type="number"
                />
              </Block>
              <Block>
                <LabelMedium>{t('purchases.add.columns.discount')}</LabelMedium>
                <Input
                  value={p.discount}
                  onChange={e => handleInputChange('discount', parseFloat(e.target.value), index)}
                  type="number"
                />
              </Block>
              <Block>
                <LabelMedium>{t('purchases.add.columns.date')}</LabelMedium>
                <Input
                  value={p.date}
                  onChange={e => handleInputChange('date', e.target.value, index)}
                  type="date"
                />
              </Block>
              <Block>
                <LabelMedium>{t('purchases.add.columns.note')}</LabelMedium>
                <Input
                  value={p.note}
                  onChange={e => handleInputChange('note', e.target.value, index)}
                />
              </Block>
              <Checkbox
                checked={Boolean(p.applyToInventory)}
                onChange={e => handleInputChange('applyToInventory', e.target.checked, index)}
              >
                {t('purchases.add.addToInventory')}
              </Checkbox>
              <Block
                display="flex" gridColumnGap="10px"
                alignItems="center">
                <Button
                  onClick={getHandleAddRow(p, index)}
                  overrides={{ BaseButton: { style: { minHeight: `${MIN_TOUCH_TARGET}px` } } }}
                >
                  {t('purchases.add.copy')}
                </Button>
                <Button
                  onClick={getHandleRemoveRow(index)}
                  kind="secondary"
                  aria-label={t('purchases.add.remove')}
                  overrides={{ BaseButton: { style: { minHeight: `${MIN_TOUCH_TARGET}px`, minWidth: `${MIN_TOUCH_TARGET}px` } } }}
                >
                  X
                </Button>
              </Block>
            </Block>
          ))}
          <Button
            disabled={isFileParsing}
            onClick={getHandleAddRow()}
            overrides={{ BaseButton: { style: { minHeight: `${MIN_TOUCH_TARGET}px`, width: '100%' } } }}
          >
            {t('purchases.add.add')}
          </Button>
        </Block>
      )}
      <ParagraphSmall marginTop="scale300" color="contentSecondary">
        {t('purchases.add.inventoryHint')}
      </ParagraphSmall>
    </Block>
  );
};

export default AddPurchasesComponent;
