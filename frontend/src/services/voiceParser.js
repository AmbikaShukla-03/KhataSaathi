const NUMBER_WORDS = {
  // Hindi
  zero: 0, shunya: 0, ek: 1, eka: 1, one: 1, do: 2, two: 2, teen: 3, tin: 3,
  char: 4, chaar: 4, panch: 5, paanch: 5, cheh: 6, chhe: 6, saat: 7, sat: 7,
  aath: 8, aat: 8, nau: 9, nav: 9, das: 10, gyarah: 11, barah: 12, terah: 13,
  chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19,
  bees: 20, ikkis: 21, tees: 30, chalis: 40, chaalis: 40, pachaas: 50,
  saath: 60, sattar: 70, assi: 80, nabbe: 90, sau: 100, hazaar: 1000,
  // Marathi / Devanagari forms commonly returned by speech recognition
  'एक': 1, 'दोन': 2, 'तीन': 3, 'चार': 4, 'पाच': 5, 'सहा': 6, 'सात': 7,
  'आठ': 8, 'नऊ': 9, 'दहा': 10, 'अकरा': 11, 'बारा': 12, 'तेरा': 13,
  'चौदा': 14, 'पंधरा': 15, 'सोळा': 16, 'सतरा': 17, 'अठरा': 18, 'एकोणीस': 19,
  'वीस': 20, 'तीस': 30, 'चाळीस': 40, 'पन्नास': 50, 'साठ': 60,
  'सत्तर': 70, 'ऐंशी': 80, 'नव्वद': 90, 'शंभर': 100, 'हजार': 1000,
  'शून्य': 0, 'एकशे': 100, 'दोनशे': 200, 'तीनशे': 300, 'चारशे': 400,
  'पाचशे': 500, 'सहाशे': 600, 'सातशे': 700, 'आठशे': 800, 'नऊशे': 900,
  // Hindi words (excluding entries already listed above)
  'दो': 2, 'पाँच': 5, 'पांच': 5, 'छह': 6, 'नौ': 9, 'दस': 10,
  'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15,
  'सोलह': 16, 'सत्रह': 17, 'उन्नीस': 19, 'चालीस': 40, 'पचास': 50,
  'अस्सी': 80, 'नब्बे': 90, 'सौ': 100, 'हज़ार': 1000
};

function numberFromWords(text) {
  const tokens = text.toLocaleLowerCase('hi-IN').split(/[\s,]+/).filter(Boolean);
  let total = 0;
  let current = 0;
  let found = false;
  for (const token of tokens) {
    const value = NUMBER_WORDS[token];
    if (value === undefined) continue;
    found = true;
    if (value === 100) {
      current = Math.max(current, 1) * 100;
    } else if (value === 1000) {
      total += Math.max(current, 1) * 1000;
      current = 0;
    } else {
      current += value;
    }
  }
  return found ? total + current : 0;
}

function normalize(value) {
  return String(value || '').toLocaleLowerCase('hi-IN')
    .replace(/[.,!?।,]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function extractVoiceAmount(text) {
  const digitMatch = text.match(/(?:₹\s*)?(\d+(?:[.,]\d{1,2})?)/);
  if (digitMatch) return Number(digitMatch[1].replace(',', '.'));
  const words = text.match(/[\p{L}\p{M}\s]+/gu) || [];
  return Math.max(0, ...words.map(numberFromWords));
}

export function parseVoiceCommand(rawText, customers) {
  const normalized = normalize(rawText);
  const sortedCustomers = [...customers].sort((a, b) => b.name.length - a.name.length);
  const customer = sortedCustomers.find((item) => normalized.includes(normalize(item.name)));
  const isBalanceQuery = /(balance|outstanding|kitna baki|kitna baaki|कितना बाकी|कितना बकाया|बाकी कितनी|बाकी कितना|शिल्लक|बाकी किती|किती बाकी)/iu.test(normalized);
  if (isBalanceQuery) {
    if (!customer) return { error: 'customer', message: "I couldn't identify the customer. Please say the customer's saved name clearly." };
    return { intent: 'balance', customer };
  }

  const amount = extractVoiceAmount(normalized);
  const type = /(jama|जमा|payment|paid|received|भुगतान|पैसे मिले|पैसे जमा|भरले)/iu.test(normalized)
    ? 'payment'
    : /(udhaar|उधार|खाते में|खात्यात|likho|लिखो|लिहा|credit|जोड़ो|जोडा)/iu.test(normalized)
      ? 'credit' : '';

  if (!customer) return { error: 'customer', message: "I couldn't identify the customer. Please say the customer's saved name clearly." };
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(Math.round(amount * 100))) {
    return { error: 'amount', message: "I couldn't identify a valid amount. Please say the amount in rupees." };
  }
  if (!type) return { error: 'type', message: 'Please say whether this is udhaar or a payment.' };
  return { action: { customer, amount, type, note: 'Added by voice assistant' } };
}
