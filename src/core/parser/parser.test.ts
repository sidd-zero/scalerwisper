import { describe, expect, it } from 'vitest';
import { parseCommand, type ParsedIntent } from './index';

const phrases: Array<[string, ParsedIntent]> = [
  ['Siddharth ke naam 200 rupaye udhar likho', 'udhar'],
  ['Ravi ne 150 rupaye de diye', 'payment'],
  ['2 kilo chini 90 rupaye cash mein bechi', 'sale'],
  ['2 kilo chini 90 rupaye udhar Siddharth ko bechi', 'sale'],
  ['10 kilo chini kharidi', 'purchase'],
  ['dukan ka 120 rupaye kharcha hua', 'expense'],
  ['stock adjustment 2 kilo', 'adjustment'],
  ['Siddharth ko 50 rupaye payment mila', 'payment'],
  ['3 packet chawal 300 rupaye UPI mein becha', 'sale'],
  ['aaj kitna profit hua', 'summary'],
  ['सिद्धार्थ के नाम 200 रुपये उधार लिखो', 'udhar'],
  ['रवि ने 150 रुपये दे दिए', 'payment'],
  ['2 किलो चीनी 90 रुपये नकद में बेची', 'sale'],
  ['2 किलो चीनी 90 रुपये उधार सिद्धार्थ को बेची', 'sale'],
  ['10 किलो चीनी खरीदी', 'purchase'],
  ['दुकान का 120 रुपये खर्च हुआ', 'expense'],
  ['स्टॉक समायोजन 2 किलो', 'adjustment'],
  ['सिद्धार्थ को 50 रुपये भुगतान मिला', 'payment'],
  ['3 पैकेट चावल 300 रुपये UPI में बेचा', 'sale'],
  ['आज का हिसाब बताओ', 'summary'],
  ['Siddharth chya naave 200 rupaye udhar liha', 'udhar'],
  ['Ravi ne 150 rupaye dile', 'payment'],
  ['2 kilo sakhar 90 rupaye rokh vikli', 'sale'],
  ['2 kilo sakhar 90 rupaye udhar Siddharth la vikli', 'sale'],
  ['10 kilo sakhar ghetli', 'purchase'],
  ['dukana cha 120 rupaye kharch zala', 'expense'],
  ['stock adjustment 2 kilo', 'adjustment'],
  ['Siddharth la 50 rupaye payment milale', 'payment'],
  ['3 packet tandul 300 rupaye UPI madhye vikle', 'sale'],
  ['aajcha hishob sanga', 'summary'],
  ['Write 200 rupees credit for Siddharth', 'udhar'],
  ['Siddharth paid 150 rupees', 'payment'],
  ['Sold 2 kg sugar for 90 rupees cash', 'sale'],
  ['Sold 2 kg sugar to Siddharth for 90 rupees on credit', 'sale'],
  ['Bought 10 kg sugar', 'purchase'],
  ['Shop expense 120 rupees', 'expense'],
  ['Adjust stock by 2 kg', 'adjustment'],
  ['Received 50 rupees from Siddharth', 'payment'],
  ['Sold 3 packets of rice for 300 rupees via UPI', 'sale'],
  ["today's summary", 'summary'],
  ['સિદ્ધાર્થના નામે 200 રૂપિયા ઉધાર લખો', 'udhar'],
  ['રવિએ 150 રૂપિયા આપી દીધા', 'payment'],
  ['2 કિલો ખાંડ 90 રૂપિયા રોકડમાં વેચી', 'sale'],
  ['2 કિલો ખાંડ 90 રૂપિયા ઉધાર સિદ્ધાર્થને વેચી', 'sale'],
  ['10 કિલો ખાંડ ખરીદી', 'purchase'],
  ['દુકાનનો 120 રૂપિયા ખર્ચ થયો', 'expense'],
  ['સ્ટોક એડજસ્ટમેન્ટ 2 કિલો', 'adjustment'],
  ['સિદ્ધાર્થને 50 રૂપિયા પેમેન્ટ મળ્યું', 'payment'],
  ['3 પેકેટ ચોખા 300 રૂપિયા UPIમાં વેચ્યા', 'sale'],
  ['આજનો હિસાબ જણાવો', 'summary'],
  ['સਿਧਾਰਥ ਦੇ ਨਾਮ 200 ਰੁਪਏ ਉਧਾਰ ਲਿਖੋ', 'udhar'],
  ['ਰਵੀ ਨੇ 150 ਰੁਪਏ ਦੇ ਦਿੱਤੇ', 'payment'],
  ['2 ਕਿਲੋ ਖੰਡ 90 ਰੁਪਏ ਨਕਦ ਵੇਚੀ', 'sale'],
  ['2 ਕਿਲੋ ਖੰਡ 90 ਰੁਪਏ ਉਧਾਰ ਸਿਧਾਰਥ ਨੂੰ ਵੇਚੀ', 'sale'],
  ['10 ਕਿਲੋ ਖੰਡ ਖਰੀਦੀ', 'purchase'],
  ['ਦੁਕਾਨ ਦਾ 120 ਰੁਪਏ ਖਰਚ ਹੋਇਆ', 'expense'],
  ['ਸਟਾਕ ਐਡਜਸਟਮੈਂਟ 2 ਕਿਲੋ', 'adjustment'],
  ['ਸਿਧਾਰਥ ਨੂੰ 50 ਰੁਪਏ ਪੇਮੈਂਟ ਮਿਲੀ', 'payment'],
  ['3 ਪੈਕੇਟ ਚਾਵਲ 300 ਰੁਪਏ UPI ਵਿੱਚ ਵੇਚੇ', 'sale'],
  ['ਅੱਜ ਦਾ ਹਿਸਾਬ ਦੱਸੋ', 'summary'],
  ['سدھارتھ کے نام 200 روپے ادھار لکھیں', 'udhar'],
  ['راوی نے 150 روپے ادا کیے', 'payment'],
  ['2 کلو چینی 90 روپے نقد بیچی', 'sale'],
  ['2 کلو چینی 90 روپے ادھار سدھارتھ کو بیچی', 'sale'],
  ['10 کلو چینی خریدی', 'purchase'],
  ['دکان کا 120 روپے خرچ ہوا', 'expense'],
  ['اسٹاک ایڈجسٹمنٹ 2 کلو', 'adjustment'],
  ['سدھارتھ کو 50 روپے ادائیگی موصول ہوئی', 'payment'],
  ['3 پیکٹ چاول 300 روپے UPI میں بیچے', 'sale'],
  ['آج کا حساب بتائیں', 'summary'],
];

describe('voice command parser', () => {
  it.each(phrases)('recognizes the intent for "%s"', (phrase, intent) => {
    expect(parseCommand(phrase).intent).toBe(intent);
  });

  it('parses an udhar name and amount without saving anything', () => {
    const result = parseCommand('Siddharth Dwivedi ke naam do sau rupaye udhar likho');
    expect(result).toMatchObject({
      intent: 'udhar',
      customer: 'Siddharth Dwivedi',
      amountPaise: 20000,
      missing: [],
    });
  });

  it('parses the product example customer and payment commands', () => {
    expect(parseCommand('Siddharth Dwivedi ke naam 200 rupaye udhar likho')).toMatchObject({
      intent: 'udhar',
      customer: 'Siddharth Dwivedi',
      amountPaise: 20000,
      missing: [],
    });
    expect(parseCommand('Siddharth ne 150 rupaye de diye')).toMatchObject({
      intent: 'payment',
      customer: 'Siddharth',
      amountPaise: 15000,
      missing: [],
    });
    expect(parseCommand('150 rupaye paise liye')).toMatchObject({
      intent: 'payment',
      amountPaise: 15000,
      missing: ['customer name'],
    });
  });

  it('extracts names and amounts from Gujarati, Punjabi, and Urdu commands', () => {
    expect(parseCommand('સિદ્ધાર્થના નામે 200 રૂપિયા ઉધાર લખો')).toMatchObject({
      intent: 'udhar',
      customer: 'સિદ્ધાર્થ',
      amountPaise: 20000,
      missing: [],
    });
    expect(parseCommand('ਰਵੀ ਨੇ 150 ਰੁਪਏ ਦੇ ਦਿੱਤੇ')).toMatchObject({
      intent: 'payment',
      customer: 'ਰਵੀ',
      amountPaise: 15000,
      missing: [],
    });
    expect(parseCommand('سدھارتھ کے نام 200 روپے ادھار لکھیں')).toMatchObject({
      intent: 'udhar',
      customer: 'سدھارتھ',
      amountPaise: 20000,
      missing: [],
    });
  });

  it('parses item, quantity, price, and payment method across the added languages', () => {
    const gujarati = parseCommand('2 કિલો ખાંડ 90 રૂપિયા રોકડમાં વેચી');
    expect(gujarati).toMatchObject({
      intent: 'sale',
      item: 'ખાંડ',
      quantity: '2',
      unit: 'kg',
      amountPaise: 9000,
      paymentMethod: 'cash',
      missing: [],
    });

    const punjabi = parseCommand('2 ਕਿਲੋ ਖੰਡ 90 ਰੁਪਏ ਨਕਦ ਵੇਚੀ');
    expect(punjabi).toMatchObject({
      intent: 'sale',
      item: 'ਖੰਡ',
      quantity: '2',
      unit: 'kg',
      amountPaise: 9000,
      paymentMethod: 'cash',
      missing: [],
    });

    const urdu = parseCommand('2 کلو چینی 90 روپے نقد بیچی');
    expect(urdu).toMatchObject({
      intent: 'sale',
      item: 'چینی',
      quantity: '2',
      unit: 'kg',
      amountPaise: 9000,
      paymentMethod: 'cash',
      missing: [],
    });
  });

  it('parses the sale fields and spoken amount', () => {
    const result = parseCommand('2 kilo chini dedh sau rupaye cash mein bechi');
    expect(result).toMatchObject({
      intent: 'sale',
      item: 'chini',
      quantity: '2',
      unit: 'kg',
      amountPaise: 15000,
      paymentMethod: 'cash',
      missing: [],
    });
  });

  it('keeps decimal quantities as strings and parses a credit sale', () => {
    expect(parseCommand('2.50 kilo chini 90 rupaye udhar Siddharth ko bechi')).toMatchObject({
      intent: 'sale',
      customer: 'Siddharth',
      item: 'chini',
      quantity: '2.5',
      unit: 'kg',
      amountPaise: 9000,
      paymentMethod: 'credit',
      missing: [],
    });
  });

  it('asks for clarification instead of guessing an omitted customer or payment method', () => {
    const creditSale = parseCommand('2 kilo chini 90 rupaye bechi');
    expect(creditSale.missing).toContain('payment method (cash, credit, or UPI)');

    const udhar = parseCommand('200 rupaye udhar likho');
    expect(udhar.missing).toContain('customer name');
  });

  it('marks competing money amounts as ambiguous', () => {
    const result = parseCommand('2 kilo chini 90 rupaye aur 100 rupaye cash mein bechi');
    expect(result.ambiguities).toHaveLength(1);
    expect(result.amountPaise).toBeUndefined();
  });

  it('classifies sales, profit, and stock questions and extracts a requested item', () => {
    expect(parseCommand("What are today's sales?")).toMatchObject({ intent: 'summary', queryType: 'sales' });
    expect(parseCommand('Aaj kitna profit hua')).toMatchObject({ intent: 'summary', queryType: 'profit' });
    expect(parseCommand('how much stock left for chini')).toMatchObject({
      intent: 'summary',
      queryType: 'stock',
      item: 'chini',
    });
    expect(parseCommand('chini stock kitna hai')).toMatchObject({
      intent: 'summary',
      queryType: 'stock',
      item: 'chini',
    });
    expect(parseCommand("what's the stock of sugar?")).toMatchObject({
      intent: 'summary',
      queryType: 'stock',
      item: 'sugar',
    });
    expect(parseCommand('show stock for sugar')).toMatchObject({
      intent: 'summary',
      queryType: 'stock',
      item: 'sugar',
    });
    expect(parseCommand('آج کتنا منافع ہوا')).toMatchObject({ intent: 'summary', queryType: 'profit' });
  });
});
