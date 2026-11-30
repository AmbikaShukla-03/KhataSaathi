
const NUMBER_WORDS = {
  // English
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
  fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40,
  fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100, thousand: 1000,

  // Hindi / Hinglish
  ek: 1, eka: 1, do: 2, teen: 3, tin: 3,
  char: 4, chaar: 4, panch: 5, paanch: 5,
  cheh: 6, chhe: 6, saat: 7, sat: 7,
  aath: 8, nau: 9, das: 10, gyarah: 11,
  barah: 12, terah: 13, chaudah: 14, pandrah: 15,
  solah: 16, satrah: 17, atharah: 18, unnis: 19,
  bees: 20, ikkis: 21, tees: 30, chalis: 40,
  chaalis: 40, pachaas: 50, saath: 60, sattar: 70,
  assi: 80, nabbe: 90, sau: 100, hazaar: 1000,
  hajar: 1000, hazar: 1000, dheD: 1.5, dedh: 1.5,
  dhai: 2.5,

  // Devanagari Hindi
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4,
  'पांच': 5, 'पाँच': 5, 'छह': 6, 'छह': 6,
  'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'ग्यारह': 11, 'बारह': 12, 'तेरह': 13,
  'चौदह': 14, 'पंद्रह': 15, 'सोलह': 16,
  'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19,
  'बीस': 20, 'तीस': 30, 'चालीस': 40,
  'पचास': 50, 'साठ': 60, 'सत्तर': 70,
  'अस्सी': 80, 'नब्बे': 90, 'सौ': 100,
  'हजार': 1000, 'हज़ार': 1000,
  'ढाई': 2.5, 'डेढ़': 1.5,

  // Marathi
  'दोन': 2, 'पाच': 5, 'सहा': 6, 'अकरा': 11,
  'पंधरा': 15, 'सोळा': 16, 'एकोणीस': 19,
  'वीस': 20, 'चाळीस': 40, 'पन्नास': 50,
  'ऐंशी': 80, 'नव्वद': 90, 'शंभर': 100,
  'एकशे': 100, 'दोनशे': 200, 'तीनशे': 300,
  'चारशे': 400, 'पाचशे': 500, 'सहाशे': 600,
  'सातशे': 700, 'आठशे': 800, 'नऊशे': 900,
  'हजार': 1000, 'शून्य': 0
};

function normalize(value) {
  return String(value || '')
    .toLocaleLowerCase('hi-IN')
    .replace(/[.,!?।]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function numberFromWords(text) {
  const tokens = text.match(/[\p{L}\p{M}]+/gu) || [];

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

export function extractVoiceAmount(text) {
  const normalized = normalize(text);

  const digitMatch = normalized.match(
    /(?:₹\s*)?(\d+(?:[.,]\d{1,2})?)/
  );

  if (digitMatch) {
    return Number(digitMatch[1].replace(',', '.'));
  }

  return numberFromWords(normalized);
}

export function parseVoiceCommand(rawText, customers) {
  const normalized = normalize(rawText);

  const sortedCustomers = [...customers].sort(
    (a, b) => b.name.length - a.name.length
  );

  const customer = sortedCustomers.find(
    item => normalized.includes(normalize(item.name))
  );

  const isBalanceQuery =
    /(balance|outstanding|kitna baki|kitna baaki|कितना बाकी|कितना बकाया|बाकी कितनी|बाकी कितना|शिल्लक|बाकी किती|किती बाकी|khata dikhao|खाता दिखाओ|खाता बताओ|खाते का हिसाब)/iu
      .test(normalized);

  if (isBalanceQuery) {
    if (!customer) {
      return {
        error: 'customer',
        message: "I couldn't identify the customer. Please say the customer's saved name clearly."
      };
    }

    return { intent: 'balance', customer };
  }

  const amount = extractVoiceAmount(normalized);

  const creditPattern =
    /(udhaar|उधार|खाते में|खात्यात|likho|लिखो|लिहा|credit|जोड़ो|जोडा|उधारी)/iu;

  const paymentPattern =
    /(\\b(?:payment|paid|pay|received|receive)\\b|jama|जमा|भुगतान|पैसे मिले|पैसे जमा|भरले|दिए|दिया|दीये|दे दिए|दे दिये|दिये|दिया है|दिए हैं|रुपये दिए|रुपए दिए|पैसे दिए|मिला|मिले|मिली|प्राप्त हुए)/iu;

  let type = '';

  if (creditPattern.test(normalized)) {
    type = 'credit';
  } else if (paymentPattern.test(normalized)) {
    type = 'payment';
  }

  if (!customer) {
    return {
      error: 'customer',
      message: "I couldn't identify the customer. Please say the customer's saved name clearly."
    };
  }

  if (!Number.isFinite(amount) || amount <= 0 ||
      !Number.isSafeInteger(Math.round(amount * 100))) {
    return {
      error: 'amount',
      message: "I couldn't identify a valid amount. Please say the amount in rupees."
    };
  }

  if (!type) {
    return {
      error: 'type',
      message: 'Please tell me whether this is udhaar or a payment.'
    };
  }

  return {
    action: {
      customer,
      amount,
      type,
      note: 'Added by voice assistant'
    }
  };
}
