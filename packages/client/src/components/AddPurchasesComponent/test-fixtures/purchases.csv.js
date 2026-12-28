export const CSV_SAMPLE = ['name,quantity,unit,price,category,discount,date,note', 'Mleko,2,L,7.98,Dairy,0,2024-03-12,weekly', '"Chleb, razowy",1,pcs,"4,49",Bakery,10,2024-03-13,'].join('\n');

export const CSV_WITH_JUNK_LINES = [
  'name,quantity,unit,price,category,discount,date,note',
  'Mleko,2,L,7.98,Dairy,0,2024-03-12,weekly',
  'this line is not a purchase',
  '',
  'Ser,1,pcs,9.5,,0,not a date,',
  'Jajka,10,pcs,12',
].join('\n');
