import type { EntryType, PaymentMethod } from '../ledger';

export type ParsedIntent = EntryType | 'summary' | 'unknown';
export type SummaryQuery = 'daily' | 'sales' | 'profit' | 'stock' | 'udhar' | 'payments' | 'expenses';
export type QuantityUnit = 'kg' | 'gram' | 'litre' | 'ml' | 'piece' | 'packet' | 'dozen';

export interface ParsedCommand {
  intent: ParsedIntent;
  customer?: string;
  amountPaise?: number;
  item?: string;
  quantity?: string;
  unit?: QuantityUnit;
  paymentMethod?: PaymentMethod;
  note?: string;
  queryType?: SummaryQuery;
  ts: string;
  confidence: number;
  missing: string[];
  ambiguities: string[];
}

const KEYWORDS: Record<Exclude<ParsedIntent, 'summary' | 'unknown'>, string[]> = {
  sale: ['bechi', 'becha', 'beche', 'sold', 'sale', 'vikli', 'vikla', 'vikle', 'विक्री', 'बेची', 'बेचा', 'बेचे', 'विकली', 'विकला', 'विकले', 'વેચ્યું', 'વેચી', 'વેચ્યો', 'વેચ્યા', 'વેચાણ', 'ਵੇਚਿਆ', 'ਵੇਚੀ', 'ਵੇਚੇ', 'ਵਿਕਰੀ', 'بیچا', 'بیچی', 'بیچے', 'فروخت'],
  payment: ['de diye', 'de diya', 'dile', 'paid', 'payment', 'mila', 'mili', 'received', 'paise liye', 'paise mil gaye', 'paisa mila', 'दिए', 'दिये', 'दिया', 'मिले', 'मिली', 'दिले', 'पैसे मिले', 'पैसे लिए', 'पैसे मिल गए', 'पैसा मिला', 'पैसे आ गए', 'भुगतान', 'દઈ દીધા', 'આપી દીધા', 'મળ્યું', 'પૈસા મળ્યા', 'પૈસા આવ્યા', 'પેમેન્ટ', 'ચૂકવણી', 'ચૂકવણી મળી', 'ਦੇ ਦਿੱਤੇ', 'ਪੈਸੇ ਮਿਲੇ', 'ਪੈਸੇ ਲਏ', 'ਪੈਸੇ ਆਏ', 'ਭੁਗਤਾਨ', 'ਪੇਮੈਂਟ', 'ਅਦਾ ਕੀਤੇ', 'ادا کیے', 'ادائیگی', 'ادائیگی ہوئی', 'پیسے ملے', 'پیسے لیے', 'پیسے آگئے', 'موصول', 'ملے', 'دے دیے', 'دے دیئے', 'وصول'],
  purchase: ['kharidi', 'kharida', 'kharide', 'bought', 'buy', 'purchase', 'ghetla', 'ghetli', 'ghetle', 'खरीदी', 'खरीदा', 'खरीदे', 'खरेदी', 'घेतला', 'घेतली', 'घेतले', 'ખરીદ્યું', 'ખરીદી', 'ખરીદ્યું', 'ਖਰੀਦਿਆ', 'ਖਰੀਦੀ', 'ਖਰੀਦੇ', 'خریدا', 'خریدی', 'خریدے'],
  udhar: ['udhar', 'credit', 'उधार', 'उधारी', 'खाते में', 'ઉધાર', 'ਉਧਾਰ', 'ادھار'],
  expense: ['kharcha', 'kharch', 'expense', 'spent', 'खर्च', 'खर्चा', 'ખર્ચ', 'ਖਰਚ', 'خرچ'],
  adjustment: ['adjustment', 'adjust', 'stock adjust', 'समायोजन', 'એડજસ્ટમેન્ટ', 'ਐਡਜਸਟਮੈਂਟ', 'ایڈجسٹمنٹ', 'ایڈجسٹ'],
};

const UNITS: Array<{ unit: QuantityUnit; words: string[] }> = [
  { unit: 'kg', words: ['kilograms?', 'kilos?', 'kgs?', 'kg', 'किलोग्राम', 'किलो', 'કિલોગ્રામ', 'કિલો', 'ਕਿਲੋਗ੍ਰਾਮ', 'ਕਿਲੋ', 'کلوگرام', 'کلو'] },
  { unit: 'gram', words: ['grams?', 'g', 'ग्राम', 'ગ્રામ', 'ਗ੍ਰਾਮ', 'گرام'] },
  { unit: 'litre', words: ['litres?', 'liters?', 'लीटर', 'લિટર', 'ਲੀਟਰ', 'لیٹر'] },
  { unit: 'ml', words: ['millilit(?:er|re)s?', 'ml', 'मिलीलीटर', 'मिली लीटर', 'મિલીલીટર', 'ਮਿਲੀਲੀਟਰ', 'ملی لیٹر'] },
  { unit: 'piece', words: ['pieces?', 'pcs?', 'piece', 'पीस', 'नग', 'પીસ', 'નંગ', 'ਪੀਸ', 'ਨਗ', 'پیس'] },
  { unit: 'packet', words: ['packets?', 'packet', 'पैकेट', 'પેકેટ', 'ਪੈਕੇਟ', 'پیکٹ'] },
  { unit: 'dozen', words: ['dozens?', 'dozen', 'दर्जन', 'ડઝન', 'દરજન', 'ਦਰਜਨ', 'درجن'] },
];

const SPOKEN_NUMBERS: Record<string, number> = {
  'dedh sau': 150, 'dhedh sau': 150, 'डेढ़ सौ': 150, 'दीडशे': 150,
  'dhai sau': 250, 'ढाई सौ': 250, 'अडीचशे': 250,
  'saade teen sau': 350, 'sade teen sau': 350, 'साढ़े तीन सौ': 350, 'साडे तीनशे': 350,
  'do sau': 200, 'दो सौ': 200, 'दोनशे': 200, 'two hundred': 200,
  'teen sau': 300, 'तीन सौ': 300, 'तीनशे': 300, 'three hundred': 300,
  'ek sau': 100, 'एक सौ': 100, 'एकशे': 100, 'one hundred': 100,
  'ek hazaar': 1000, 'ek hajar': 1000, 'एक हजार': 1000, 'एक हज़ार': 1000, 'हजार': 1000, 'हज़ार': 1000, 'hazaar': 1000, 'hazar': 1000, 'thousand': 1000,
  'pachas': 50, 'पचास': 50, 'fifty': 50,
  'bees': 20, 'बीस': 20, 'twenty': 20,
  'das': 10, 'दस': 10, 'ten': 10,
  'paanch': 5, 'पांच': 5, 'पाँच': 5, 'five': 5,
  'chaar': 4, 'चार': 4, 'four': 4,
  'teen': 3, 'तीन': 3, 'three': 3,
  'do': 2, 'दो': 2, 'दोन': 2, 'two': 2,
  'ek': 1, 'एक': 1, 'one': 1,
  'દોઢસો': 150, 'ઢાઈ સો': 250, 'અઢીસો': 250, 'સાડા ત્રણસો': 350,
  'બેસો': 200, 'બે સો': 200, 'ત્રણસો': 300, 'ત્રણ સો': 300, 'એકસો': 100, 'એક હજાર': 1000, 'હજાર': 1000,
  'ડੇਢ ਸੌ': 150, 'ਡੇਢ ਸੌ': 150, 'ਢਾਈ ਸੌ': 250, 'ਸਾਢੇ ਤਿੰਨ ਸੌ': 350, 'ਦੋ ਸੌ': 200, 'ਤਿੰਨ ਸੌ': 300, 'ਇੱਕ ਸੌ': 100, 'ਇੱਕ ਹਜ਼ਾਰ': 1000, 'ਹਜ਼ਾਰ': 1000,
  'ڈیڑھ سو': 150, 'ڈھائی سو': 250, 'ساڑھے تین سو': 350, 'دو سو': 200, 'تین سو': 300, 'ایک سو': 100, 'ایک ہزار': 1000, 'ہزار': 1000,
};

const NUMBER_SOURCE = '(?:saade\\s+teen\\s+sau|sade\\s+teen\\s+sau|dedh\\s+sau|dhedh\\s+sau|dhai\\s+sau|do\\s+sau|teen\\s+sau|ek\\s+sau|ek\\s+hazaar|ek\\s+hajar|one\\s+hundred|two\\s+hundred|three\\s+hundred|डेढ़\\s+सौ|ढाई\\s+सौ|साढ़े\\s+तीन\\s+सौ|दो\\s+सौ|तीन\\s+सौ|एक\\s+सौ|एक\\s+हज़ार|एक\\s+हजार|साडे\\s+तीनशे|अडीचशे|दीडशे|दोनशे|तीनशे|एकशे|દોઢસો|ઢાઈ\\s+સો|અઢીસો|સાડા\\s+ત્રણસો|બેસો|બે\\s+સો|ત્રણસો|ત્રણ\\s+સો|એકસો|એક\\s+હજાર|હજાર|ਡੇਢ\\s+ਸੌ|ਢਾਈ\\s+ਸੌ|ਸਾਢੇ\\s+ਤਿੰਨ\\s+ਸੌ|ਦੋ\\s+ਸੌ|ਤਿੰਨ\\s+ਸੌ|ਇੱਕ\\s+ਸੌ|ਇੱਕ\\s+ਹਜ਼ਾਰ|ਹਜ਼ਾਰ|ڈیڑھ\\s+سو|ڈھائی\\s+سو|ساڑھے\\s+تین\\s+سو|دو\\s+سو|تین\\s+سو|ایک\\s+سو|ایک\\s+ہزار|ہزار|ek\\s+hazaar|ek\\s+hajar|one\\s+hundred|two\\s+hundred|three\\s+hundred|ہز?ار|hazaar|hazar|pachas|bees|das|paanch|chaar|teen|do|ek|fifty|twenty|ten|five|four|three|two|one|પચાસ|વીસ|દસ|પાંચ|ચાર|ત્રણ|બે|એક|ਪੰਜਾਹ|ਵੀਹ|ਦਸ|ਪੰਜ|ਚਾਰ|ਤਿੰਨ|ਦੋ|ਇੱਕ|پچاس|بیس|دس|پانچ|چار|تین|دو|ایک|पाँच|पांच|पचास|बीस|दस|चार|तीन|दोन|दो|एक|\\d[\\d,]*(?:\\.\\d{1,2})?)';
const UNIT_SOURCE = UNITS.flatMap(({ words }) => words).sort((a, b) => b.length - a.length).join('|');
const QUANTITY_REGEX = new RegExp(`(${NUMBER_SOURCE})\\s*(${UNIT_SOURCE})(?=\\s|$|[,!?।.])`, 'iu');
const MONEY_REGEX = new RegExp(`(${NUMBER_SOURCE})\\s*(?:₹|rs\\.?|rupees?|rupaye|rupaya|rupay|रुपये|रुपया|रुपए|रु\\.?|રૂપિયા|રૂપિયે|રૂ\\.?|ਰੁਪਏ|ਰੁਪਇਆ|روپے|روپیہ)`, 'giu');
const MONEY_TOKEN_REGEX = new RegExp(NUMBER_SOURCE, 'giu');

const DAILY_SUMMARY_PHRASES = [
  'aaj ka hisaab', 'aaj ka hisab', 'aajcha hishob', 'today summary', "today's summary",
  'आज का हिसाब', 'आज का हिसाब बताओ', 'આજનો હિસાબ', 'આજનો હિસાબ જણાવો',
  'ਅੱਜ ਦਾ ਹਿਸਾਬ', 'ਅੱਜ ਦਾ ਹਿਸਾਬ ਦੱਸੋ', 'آج کا حساب', 'آج کا حساب بتائیں',
];
const STOCK_QUESTION_PHRASES = [
  'stock left', 'stock remaining', 'stock information', 'stock info', 'stock of', 'stock status', 'show stock', 'how much stock', 'how many stock',
  'inventory left', 'inventory information', 'kitna stock', 'kitni stock', 'stock kitna', 'stock bacha',
  'kitna maal bacha', 'कितना स्टॉक', 'कितना माल बचा', 'स्टॉक कितना', 'સ્ટોક કેટલો', 'કેટલો સ્ટોક',
  'કેટલું સ્ટોક', 'કેટલો માલ બાકી', 'ਸਟਾਕ ਕਿੰਨਾ', 'ਕਿੰਨਾ ਸਟਾਕ', 'ਕਿੰਨਾ ਮਾਲ ਬਚਿਆ',
  'کتنا اسٹاک', 'اسٹاک کتنا', 'کتنا مال باقی',
];
const PROFIT_QUESTION_PHRASES = [
  'profit today', "today's profit", 'how much profit', 'profit hua', 'kitna profit', 'kitna munafa',
  'आज कितना मुनाफा', 'आज कितना लाभ', 'કેટલો નફો', 'કેટલો પ્રોફિટ', 'ਅੱਜ ਕਿੰਨਾ ਮੁਨਾਫਾ',
  'کتنا منافع', 'آج کتنا فائدہ',
];
const SALES_QUESTION_PHRASES = [
  'today sales', "today's sales", 'sales today', 'how much sales today', 'aaj ki bikri', 'aaj kitni bikri',
  'आज की बिक्री', 'आज कितनी बिक्री', 'આજે કેટલું વેચાણ', 'આજનું વેચાણ', 'ਅੱਜ ਕਿੰਨੀ ਵਿਕਰੀ',
  'ਅੱਜ ਦੀ ਵਿਕਰੀ', 'آج کتنی فروخت', 'آج کی فروخت',
];
const PAYMENT_QUESTION_PHRASES = ['payments received today', 'payment aaya', 'payment aayi', 'kitna payment', 'आज कितनी पेमेंट', 'કેટલી ચુકવણી', 'ਕਿੰਨੀ ਪੇਮੈਂਟ', 'کتنی ادائیگی'];
const UDHAR_QUESTION_PHRASES = ['udhar diya today', 'kitna udhar diya', 'आज कितना उधार दिया', 'કેટલું ઉધાર આપ્યું', 'ਕਿੰਨਾ ਉਧਾਰ ਦਿੱਤਾ', 'کتنا ادھار دیا'];
const EXPENSE_QUESTION_PHRASES = ['expenses today', 'today expenses', 'aaj ka kharcha', 'आज का खर्च', 'આજનો ખર્ચ', 'ਅੱਜ ਦਾ ਖਰਚ', 'آج کا خرچ'];

const SALE_VERBS = KEYWORDS.sale;
const CASH_WORDS = ['cash', 'nagad', 'rokh', 'नकद', 'रोख', 'રોકડ', 'ਨਕਦ', 'نقد'];
const CREDIT_WORDS = ['udhar', 'credit', 'उधार', 'उधारी', 'ઉધાર', 'ਉਧਾਰ', 'ادھار'];
const UPI_WORDS = ['upi', 'यूपीआई', 'યુપીઆઈ', 'ਯੂਪੀਆਈ'];

export function parseCommand(input: string, now: Date = new Date()): ParsedCommand {
  const command = normalizeDigits(input).replace(/\s+/g, ' ').trim();
  const normalized = command.toLocaleLowerCase();
  const ambiguities: string[] = [];
  const queryType = classifySummaryQuery(normalized);
  const intent = queryType ? 'summary' : identifyIntent(normalized);
  const quantityMatch = QUANTITY_REGEX.exec(command);
  const unit = quantityMatch ? findUnit(quantityMatch[2]) : undefined;
  const quantity = quantityMatch ? parseSpokenNumber(quantityMatch[1]) : undefined;
  const moneyMatches = [...command.matchAll(MONEY_REGEX)];
  let amountPaise: number | undefined;

  if (moneyMatches.length === 1) {
    amountPaise = moneyToPaise(moneyMatches[0][1]);
  } else if (moneyMatches.length > 1) {
    ambiguities.push('More than one money amount was spoken. Please say which amount to record.');
  } else {
    const candidates = [...command.matchAll(MONEY_TOKEN_REGEX)]
      .filter((match) => quantityMatch?.index === undefined
        || match.index === undefined
        || match.index < quantityMatch.index
        || match.index >= quantityMatch.index + quantityMatch[0].length);
    if (candidates.length === 1) amountPaise = moneyToPaise(candidates[0][0]);
    else if (candidates.length > 1 && intent !== 'purchase') {
      ambiguities.push('I heard more than one number. Please include the amount in rupees clearly.');
    }
  }

  const customer = extractCustomer(command, intent);
  const paymentMethod = intent === 'sale' ? detectPaymentMethod(command) : undefined;
  const item = quantityMatch
    ? extractItem(command, quantityMatch, moneyMatches[0])
    : queryType === 'stock' ? extractStockItem(command) : undefined;
  const missing = getMissing(intent, { amountPaise, customer, item, quantity, unit, paymentMethod });
  const confidence = intent === 'unknown' ? 0 : Math.max(0.35, 1 - missing.length * 0.12 - ambiguities.length * 0.25);

  return {
    intent,
    ...(customer ? { customer } : {}),
    ...(amountPaise !== undefined ? { amountPaise } : {}),
    ...(item ? { item } : {}),
    ...(quantity ? { quantity } : {}),
    ...(unit ? { unit } : {}),
    ...(paymentMethod ? { paymentMethod } : {}),
    ...(queryType ? { queryType } : {}),
    ts: now.toISOString(),
    confidence,
    missing,
    ambiguities,
  };
}

function classifySummaryQuery(command: string): SummaryQuery | undefined {
  if (matchesAny(command, STOCK_QUESTION_PHRASES) || /\b(?:left|remaining)\b.*\b(?:stock|inventory)\b/iu.test(command)) return 'stock';
  if (matchesAny(command, PROFIT_QUESTION_PHRASES)) return 'profit';
  if (matchesAny(command, SALES_QUESTION_PHRASES)) return 'sales';
  if (matchesAny(command, PAYMENT_QUESTION_PHRASES)) return 'payments';
  if (matchesAny(command, UDHAR_QUESTION_PHRASES)) return 'udhar';
  if (matchesAny(command, EXPENSE_QUESTION_PHRASES)) return 'expenses';
  if (matchesAny(command, DAILY_SUMMARY_PHRASES)) return 'daily';
  return undefined;
}

function extractStockItem(command: string): string | undefined {
  const queryWords = [
    'how much', 'how many', 'stock information', 'stock info', 'stock left', 'stock remaining', 'inventory information',
    'inventory left', 'inventory', 'stock of', 'stock status', 'show stock', 'stock', 'left', 'remaining', 'available', 'in stock', 'is there', 'what is', "what's",
    'what', 'show', 'status', 'tell', 'me', 'list', 'today', 'my', 'the', 'of', 'for', 'kitna', 'kitni', 'bacha', 'bachi', 'bache', 'hai', 'aaj',
    'ka', 'ki', 'maal', 'kya', 'कितना', 'कितनी', 'कितने', 'बचा', 'बची', 'बचे', 'है', 'आज', 'का', 'की', 'स्टॉक', 'माल', 'क्या',
    'કેટલો', 'કેટલી', 'કેટલું', 'સ્ટોક', 'બાકી', 'છે', 'આજે', 'માલ', 'કેટલા',
    'ਕਿੰਨਾ', 'ਕਿੰਨੀ', 'ਕਿੰਨੇ', 'ਸਟਾਕ', 'ਬਚਿਆ', 'ਬਚੀ', 'ਬਚੇ', 'ਹੈ', 'ਅੱਜ', 'ਦਾ', 'ਦੀ', 'ਮਾਲ',
    'کتنا', 'کتنی', 'اسٹاک', 'باقی', 'ہے', 'آج', 'کا', 'کی', 'مال', 'موجود',
  ].sort((a, b) => b.length - a.length);
  let item = command;
  for (const word of queryWords) {
    item = item.replace(new RegExp(`(^|\\s)${escapeRegExp(word)}(?=\\s|$)`, 'giu'), ' ');
  }
  item = item.replace(/[?!,.।]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return item || undefined;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function identifyIntent(command: string): ParsedIntent {
  if (matchesAny(command, KEYWORDS.sale)) return 'sale';
  if (matchesAny(command, KEYWORDS.payment)) return 'payment';
  if (matchesAny(command, KEYWORDS.purchase)) return 'purchase';
  if (matchesAny(command, KEYWORDS.expense)) return 'expense';
  if (matchesAny(command, KEYWORDS.adjustment)) return 'adjustment';
  if (matchesAny(command, KEYWORDS.udhar)) return 'udhar';
  return 'unknown';
}

function getMissing(
  intent: ParsedIntent,
  fields: {
    amountPaise?: number;
    customer?: string;
    item?: string;
    quantity?: string;
    unit?: QuantityUnit;
    paymentMethod?: PaymentMethod;
  },
): string[] {
  if (intent === 'summary') return [];
  if (intent === 'unknown') return ['transaction type'];
  const missing: string[] = [];

  if (fields.amountPaise === undefined) missing.push('amount in rupees');
  if (intent === 'udhar' || intent === 'payment' || (intent === 'sale' && fields.paymentMethod === 'credit')) {
    if (!fields.customer) missing.push('customer name');
  }
  if (intent === 'sale' || intent === 'purchase') {
    if (!fields.item) missing.push('item name');
    if (!fields.quantity) missing.push('quantity');
    if (!fields.unit) missing.push('unit');
  }
  if (intent === 'sale' && !fields.paymentMethod) missing.push('payment method (cash, credit, or UPI)');
  return missing;
}

function matchesAny(command: string, keywords: string[]): boolean {
  const normalized = command.toLocaleLowerCase();
  return keywords.some((keyword) => normalized.includes(keyword));
}

function detectPaymentMethod(command: string): PaymentMethod | undefined {
  if (matchesAny(command, CASH_WORDS)) return 'cash';
  if (matchesAny(command, UPI_WORDS)) return 'upi';
  if (matchesAny(command, CREDIT_WORDS)) return 'credit';
  if (/\bother\b/.test(command)) return 'other';
  return undefined;
}

function extractCustomer(command: string, intent: ParsedIntent): string | undefined {
  const name = String.raw`([\p{L}][\p{L}\p{M}.'’-]*(?:\s+[\p{L}][\p{L}\p{M}.'’-]*){0,3})`;
  const creditWords = 'udhar|उधार|ઉધાર|ਉਧਾਰ|ادھار';
  const saleCustomerParticles = String.raw`(?:\s+(?:ko|la|कडे|को|ને|ਨੂੰ|کو)|(?:ને|ਨੂੰ|کو))`;
  const patterns = [
    new RegExp(`^${name}(?:\\s+(?:ke naam|chya naave|च्या नावाने|के नाम|ના નામે|ਦੇ ਨਾਮ|کے نام)|ના\\s+નામે)`, 'iu'),
    new RegExp(`^([\\p{L}][\\p{L}\\p{M}.'’-]*?)(?:એ|ને)\\s+(?=\\d)`, 'iu'),
    new RegExp(`(?:^|\\s)${name}\\s+(?:ne|se|ने|से|ને|થી|ਨੇ|ਤੋਂ|نے|سے|એ)\\s+`, 'iu'),
    new RegExp(`(?:${creditWords})\\s+${name}${saleCustomerParticles}`, 'iu'),
    new RegExp(`(?:^|\\s)${name}${saleCustomerParticles}\\s+(?:${SALE_VERBS.join('|')})`, 'iu'),
    new RegExp(`\\b(?:to|for)\\s+${name}(?=\\s+(?:for\\s+)?\\d|\\s+on\\s+credit|\\s+udhar|$)`, 'iu'),
    new RegExp(`\\bfrom\\s+${name}(?=\\s|$)`, 'iu'),
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(command);
    if (match?.[1]) {
      const candidate = match[1].trim().replace(/^(?:udhar|उधार)\s+/iu, '').trim();
      if (candidate && !/^(?:mein|me|cash|credit|upi|रुपये)$/iu.test(candidate)) return candidate;
    }
  }
  if (intent === 'payment') {
    const leading = new RegExp(`^${name}\\s+(?:paid|दिए|दिये|दिया|dile)`, 'iu').exec(command);
    if (leading?.[1]) return leading[1].trim();
  }
  return undefined;
}

function extractItem(
  command: string,
  quantityMatch: RegExpExecArray,
  moneyMatch?: RegExpMatchArray,
): string | undefined {
  const start = (quantityMatch.index ?? 0) + quantityMatch[0].length;
  const end = moneyMatch?.index ?? command.length;
  let candidate = command.slice(start, end);
  candidate = candidate
    .replace(/\b(?:for|of|the|mein|me|cash|nagad|rokh|on|credit|upi|via)\b/giu, ' ')
    .replace(/(?:में|मे|नकद|रोख|उधार|खाते में)/gu, ' ')
    .replace(new RegExp(`\\b(?:${SALE_VERBS.join('|')}|${KEYWORDS.purchase.join('|')})\\b`, 'giu'), ' ')
    .replace(/[,.!?।]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return candidate || undefined;
}

function findUnit(rawUnit: string): QuantityUnit | undefined {
  const normalized = rawUnit.toLocaleLowerCase();
  return UNITS.find(({ words }) => words.some((word) => new RegExp(`^(?:${word})$`, 'iu').test(normalized)))?.unit;
}

function parseSpokenNumber(rawValue: string): string | undefined {
  const value = rawValue.toLocaleLowerCase().replace(/\s+/g, ' ').trim();
  const spoken = SPOKEN_NUMBERS[value];
  if (spoken !== undefined) return String(spoken);
  const digits = value.replace(/,/g, '');
  if (!/^\d+(?:\.\d+)?$/.test(digits)) return undefined;
  const [whole, fraction] = digits.split('.');
  const normalizedWhole = whole.replace(/^0+(?=\d)/, '');
  if (/^0+$/.test(normalizedWhole) && (!fraction || /^0+$/.test(fraction))) return undefined;
  const normalizedFraction = fraction?.replace(/0+$/, '');
  return normalizedFraction ? `${normalizedWhole}.${normalizedFraction}` : normalizedWhole;
}

function moneyToPaise(rawValue: string): number | undefined {
  const spokenValue = parseSpokenNumber(rawValue);
  if (!spokenValue) return undefined;
  if (/^\d+(?:\.\d{1,2})?$/.test(spokenValue)) {
    const [rupees, fraction = ''] = spokenValue.split('.');
    const paise = Number(rupees) * 100 + Number(fraction.padEnd(2, '0'));
    return Number.isSafeInteger(paise) && paise > 0 ? paise : undefined;
  }
  const rupees = Number(spokenValue);
  return Number.isSafeInteger(rupees * 100) && rupees > 0 ? rupees * 100 : undefined;
}

function normalizeDigits(value: string): string {
  return value.replace(/[०-९]/g, (digit) => String('०१२३४५६७८९'.indexOf(digit)));
}
