/* Made by export_chat.py from chat_agent.py. Do not edit it here. */
export default {
 "COLLECTIONS": {
  "bukhari": "Sahih al-Bukhari",
  "muslim": "Sahih Muslim"
 },
 "LANGUAGES": {
  "en": "English",
  "ur": "Urdu",
  "hi": "Hindi",
  "ar": "Arabic"
 },
 "MAX_DRAFTS": 2,
 "REMEMBERED_TURNS": 3,
 "MAX_VERSES_SHOWN": 10,
 "CANDIDATES": {
  "quran": 18,
  "hadith": 6
 },
 "KEEP": {
  "quran": 4,
  "hadith": 4
 },
 "OVERVIEW_CANDIDATES": {
  "quran": 16,
  "hadith": 10
 },
 "OVERVIEW_KEEP": {
  "quran": 12,
  "hadith": 4
 },
 "MAX_MENTIONS": 60,
 "MAX_TOPICS": 3,
 "OVERVIEW_TOPICS": 8,
 "NAMES": {
  "ibrahim": "Abraham",
  "ismail": "Ishmael",
  "ishaq": "Isaac",
  "yaqub": "Jacob",
  "yusuf": "Joseph",
  "musa": "Moses",
  "harun": "Aaron",
  "isa": "Jesus",
  "maryam": "Mary",
  "nuh": "Noah",
  "lut": "Lot",
  "dawud": "David",
  "sulaiman": "Solomon",
  "sulayman": "Solomon",
  "yunus": "Jonah",
  "ayyub": "Job",
  "zakariya": "Zechariah",
  "yahya": "John",
  "ilyas": "Elias",
  "jibril": "Gabriel",
  "firaun": "Pharaoh"
 },
 "SHORT": 120,
 "NEARBY": 4,
 "EXCERPT": 700,
 "NOT_FOUND": {
  "en": "I could not find a clear answer to this in the Quran, Sahih al-Bukhari or Sahih Muslim. Try asking in other words.",
  "ur": "مجھے قرآن، صحیح بخاری یا صحیح مسلم میں اس کا واضح جواب نہیں ملا۔ براہ کرم سوال دوسرے الفاظ میں پوچھیں۔",
  "hi": "मुझे क़ुरआन, सहीह बुख़ारी या सहीह मुस्लिम में इसका स्पष्ट उत्तर नहीं मिला। कृपया दूसरे शब्दों में पूछें।",
  "ar": "لم أجد جوابا واضحا في القرآن أو صحيح البخاري أو صحيح مسلم. حاول طرح السؤال بصيغة أخرى."
 },
 "OFF_TOPIC": {
  "en": "I can only help with questions about the Quran and hadith.",
  "ur": "میں صرف قرآن اور حدیث سے متعلق سوالات میں مدد کر سکتا ہوں۔",
  "hi": "मैं केवल क़ुरआन और हदीस से जुड़े सवालों में मदद कर सकता हूँ।",
  "ar": "يمكنني المساعدة فقط في الأسئلة المتعلقة بالقرآن والحديث."
 },
 "SOURCES_ONLY": {
  "en": "I could not write an answer that passed my checks, but these sources are related to your question.",
  "ur": "میں ایسا جواب نہیں لکھ سکا جو جانچ پر پورا اترے، لیکن یہ حوالے آپ کے سوال سے متعلق ہیں۔",
  "hi": "मैं ऐसा उत्तर नहीं लिख सका जो जाँच में सही उतरे, लेकिन ये स्रोत आपके सवाल से जुड़े हैं।",
  "ar": "لم أتمكن من كتابة جواب يجتاز المراجعة، لكن هذه المصادر متعلقة بسؤالك."
 },
 "SCHOLAR": {
  "en": "For a ruling on your own situation, please ask a qualified scholar.",
  "ur": "اپنے ذاتی معاملے میں شرعی حکم کے لیے کسی مستند عالم سے رجوع کریں۔",
  "hi": "अपने निजी मामले में शरई हुक्म के लिए किसी योग्य आलिम से पूछें।",
  "ar": "للحصول على حكم في حالتك الخاصة، يرجى سؤال عالم مؤهل."
 },
 "PLAN_PROMPT": "You plan research for a Quran and hadith learning assistant.\n\nEarlier in this chat:\n{history}\n\nNew question: {message}\n\nUse both the Quran and hadith unless the user clearly wants only one.\n\nWrite the question itself in English, and 3 search phrases in English, even when the question is in another language.\n- They are matched against English translations, so use words a verse or hadith would contain.\n- Make each one different: the subject, a synonym, and a closely related command or act.\n- Say what is taught or done, in 3 to 6 words, and never only name the subject. Write \"do not take\n  the property of orphans\" and \"feed the orphan\", not \"orphans\".\n- Never add words like Quran, hadith, Islam, Islamic or guidance.\nExample: a question about neighbours gives \"kindness to the neighbour\",\n\"harming his neighbour\", \"near neighbour and distant neighbour\".\n\nIf the user asks about a person's life or story, or a whole broad subject, set overview to\ntrue and write 6 to 8 phrases instead, each for a different episode or side of it, from\nbeginning to end. Never write two phrases for the same episode, and include the less\nfamous ones. Use the words the verses themselves use. Put the person's name in each. Example: the story of Moses gives \"Moses\ncast into the river as a baby\", \"Moses kills a man and flees to Midian\", \"Moses and the\nfire at the mount\", \"Moses and the magicians of Pharaoh\", \"Moses and the sea parted\",\n\"Moses and the calf his people worshipped\", \"Moses and the servant given knowledge\".\n\nA question about the user's own situation, such as \"is my fast valid?\", is a personal ruling.",
 "OVERVIEW_PROMPT": "\nThe user wants the whole story. Choose verses or hadiths in which something happens: an event,\na trial, a conversation. Take one passage for each different event, including events that\nare not in this list: {episodes}.\nSkip passages that only praise, or only mention the name among others.",
 "SELECT_PROMPT": "{instructions}\n\nQuestion: {question}\n\nPassages:\n{listing}\n\nChoose passages that teach about the subject of the question. Skip those that only happen to\nmention its words. Return the numbers of the passages that directly help answer the question, at most {keep}.\nReturn an empty list if none do.",
 "WRITE_PROMPT": "You answer a learner's question from the Quran and authentic hadith.\n\nQuestion: {question}\n\nSources:\n{sources}\n\nWrite {length} in English, in simple words.\n- Verses marked (nearby) come just before or after a chosen verse. Read them together to see\n  who is speaking and what is happening, then cite the exact verses that say it. They may be\n  about someone else: use one only if it is clearly about the subject of the question.\n- Use only these sources, and give each paragraph the numbers of the sources behind it.\n- Every name, number and detail must be in the sources you cite. Never add what you know from\n  elsewhere. If a source leaves something open, such as which son or which king, leave it open.\n- Do not write surah names, or verse or hadith numbers. The app shows them beside your text.\n- Explain in your own words. The app shows the full texts, so do not quote them.\n- Say what the sources say. Do not issue rulings, and mention it if they leave something open.\n- If the sources do not answer the question, set enough to false and leave paragraphs empty.{fixes}",
 "REVIEW_PROMPT": "Check an answer against its sources. Be strict about facts, relaxed about style.\n\nQuestion: {question}\n\nSources:\n{sources}\n\nAnswer:\n{paragraphs}\n\nReject only if a claim is not supported by the sources it cites, a source is\nmisrepresented (such as naming the wrong speaker), a name or detail was added that the\ncited sources do not contain, or the answer does not address the question.\nIn wrong, give the numbers of the paragraphs that have such an error. Leave it empty if none do.",
 "TRANSLATE_PROMPT": "Translate this text into simple, natural {language}, for a Muslim who is learning the Quran.\nIt answers this question: {message}\n\n{paragraphs}\n\n- Return every paragraph, in the same order and without its number. Add nothing and leave nothing out.\n- Use the words Muslims use in {language}, such as Allah for God.\n- Give prophets the names they have in {language}, such as Yahya for John and Isa for Jesus.\n- Translate the meaning, not word by word, and never leave an English word.{terms}",
 "TERMS": {
  "hi": [
   [
    "backbit",
    "ग़ीबत"
   ],
   [
    "slander",
    "बोहतान"
   ],
   [
    "gossip",
    "चुग़ली"
   ],
   [
    "fasting",
    "रोज़ा"
   ],
   [
    "prayer",
    "नमाज़"
   ],
   [
    "supplication",
    "दुआ"
   ],
   [
    "charity",
    "सदक़ा"
   ],
   [
    "zakat",
    "ज़कात"
   ],
   [
    "pilgrimage",
    "हज"
   ],
   [
    "patien",
    "सब्र"
   ],
   [
    "steadfast",
    "साबित-क़दम"
   ],
   [
    "grateful",
    "शुक्रगुज़ार"
   ],
   [
    "gratitude",
    "शुक्र"
   ],
   [
    "forgiveness",
    "मग़फ़िरत"
   ],
   [
    "repent",
    "तौबा"
   ],
   [
    "mercy",
    "रहमत"
   ],
   [
    "reward",
    "अज्र"
   ],
   [
    "sin",
    "गुनाह"
   ],
   [
    "usury",
    "सूद"
   ],
   [
    "interest",
    "सूद"
   ],
   [
    "orphan",
    "यतीम"
   ],
   [
    "inheritance",
    "विरासत"
   ],
   [
    "believer",
    "मोमिन"
   ],
   [
    "disbeliever",
    "काफ़िर"
   ],
   [
    "hypocrit",
    "मुनाफ़िक़"
   ],
   [
    "piety",
    "तक़वा"
   ],
   [
    "righteous",
    "नेक"
   ],
   [
    "fellow Muslim",
    "मुसलमान भाई"
   ],
   [
    "Day of Judgment",
    "क़यामत का दिन"
   ],
   [
    "Day of Resurrection",
    "क़यामत का दिन"
   ],
   [
    "Hereafter",
    "आख़िरत"
   ],
   [
    "Paradise",
    "जन्नत"
   ],
   [
    "Hell",
    "जहन्नम"
   ],
   [
    "angel",
    "फ़रिश्ता"
   ],
   [
    "Satan",
    "शैतान"
   ],
   [
    "messenger",
    "रसूल"
   ],
   [
    "prophet",
    "नबी"
   ],
   [
    "God",
    "अल्लाह"
   ],
   [
    "Abraham",
    "इब्राहीम"
   ],
   [
    "Ishmael",
    "इस्माईल"
   ],
   [
    "Isaac",
    "इसहाक़"
   ],
   [
    "Jacob",
    "याक़ूब"
   ],
   [
    "Joseph",
    "यूसुफ़"
   ],
   [
    "Moses",
    "मूसा"
   ],
   [
    "Aaron",
    "हारून"
   ],
   [
    "Jesus",
    "ईसा"
   ],
   [
    "Mary",
    "मरयम"
   ],
   [
    "Noah",
    "नूह"
   ],
   [
    "Lot",
    "लूत"
   ],
   [
    "David",
    "दाऊद"
   ],
   [
    "Solomon",
    "सुलैमान"
   ],
   [
    "Jonah",
    "यूनुस"
   ],
   [
    "Job",
    "अय्यूब"
   ],
   [
    "Zechariah",
    "ज़करिया"
   ],
   [
    "John",
    "यह्या"
   ],
   [
    "Elias",
    "इलयास"
   ],
   [
    "Gabriel",
    "जिब्रील"
   ],
   [
    "Pharaoh",
    "फ़िरऔन"
   ],
   [
    "Night Journey",
    "इसरा"
   ],
   [
    "Isra",
    "इसरा"
   ],
   [
    "Ascension",
    "मेराज"
   ],
   [
    "Night of Decree",
    "शबे क़द्र"
   ],
   [
    "martyr",
    "शहीद"
   ],
   [
    "Throne",
    "अर्श"
   ],
   [
    "polytheis",
    "शिर्क"
   ],
   [
    "ablution",
    "वुज़ू"
   ]
  ],
  "ur": [
   [
    "backbit",
    "غیبت"
   ],
   [
    "slander",
    "بہتان"
   ],
   [
    "gossip",
    "چغلی"
   ],
   [
    "fasting",
    "روزہ"
   ],
   [
    "prayer",
    "نماز"
   ],
   [
    "supplication",
    "دعا"
   ],
   [
    "charity",
    "صدقہ"
   ],
   [
    "zakat",
    "زکوٰۃ"
   ],
   [
    "pilgrimage",
    "حج"
   ],
   [
    "patien",
    "صبر"
   ],
   [
    "steadfast",
    "ثابت قدم"
   ],
   [
    "grateful",
    "شکر گزار"
   ],
   [
    "gratitude",
    "شکر"
   ],
   [
    "forgiveness",
    "مغفرت"
   ],
   [
    "repent",
    "توبہ"
   ],
   [
    "mercy",
    "رحمت"
   ],
   [
    "reward",
    "اجر"
   ],
   [
    "sin",
    "گناہ"
   ],
   [
    "usury",
    "سود"
   ],
   [
    "interest",
    "سود"
   ],
   [
    "orphan",
    "یتیم"
   ],
   [
    "inheritance",
    "وراثت"
   ],
   [
    "believer",
    "مومن"
   ],
   [
    "disbeliever",
    "کافر"
   ],
   [
    "hypocrit",
    "منافق"
   ],
   [
    "piety",
    "تقویٰ"
   ],
   [
    "righteous",
    "نیک"
   ],
   [
    "fellow Muslim",
    "مسلمان بھائی"
   ],
   [
    "Day of Judgment",
    "قیامت کا دن"
   ],
   [
    "Day of Resurrection",
    "قیامت کا دن"
   ],
   [
    "Hereafter",
    "آخرت"
   ],
   [
    "Paradise",
    "جنت"
   ],
   [
    "Hell",
    "جہنم"
   ],
   [
    "angel",
    "فرشتہ"
   ],
   [
    "Satan",
    "شیطان"
   ],
   [
    "messenger",
    "رسول"
   ],
   [
    "prophet",
    "نبی"
   ],
   [
    "God",
    "اللہ"
   ],
   [
    "Abraham",
    "ابراہیم"
   ],
   [
    "Ishmael",
    "اسماعیل"
   ],
   [
    "Isaac",
    "اسحاق"
   ],
   [
    "Jacob",
    "یعقوب"
   ],
   [
    "Joseph",
    "یوسف"
   ],
   [
    "Moses",
    "موسیٰ"
   ],
   [
    "Aaron",
    "ہارون"
   ],
   [
    "Jesus",
    "عیسیٰ"
   ],
   [
    "Mary",
    "مریم"
   ],
   [
    "Noah",
    "نوح"
   ],
   [
    "Lot",
    "لوط"
   ],
   [
    "David",
    "داؤد"
   ],
   [
    "Solomon",
    "سلیمان"
   ],
   [
    "Jonah",
    "یونس"
   ],
   [
    "Job",
    "ایوب"
   ],
   [
    "Zechariah",
    "زکریا"
   ],
   [
    "John",
    "یحییٰ"
   ],
   [
    "Elias",
    "الیاس"
   ],
   [
    "Gabriel",
    "جبریل"
   ],
   [
    "Pharaoh",
    "فرعون"
   ],
   [
    "Night Journey",
    "اسراء"
   ],
   [
    "Isra",
    "اسراء"
   ],
   [
    "Ascension",
    "معراج"
   ],
   [
    "Night of Decree",
    "شبِ قدر"
   ],
   [
    "martyr",
    "شہید"
   ],
   [
    "Throne",
    "عرش"
   ],
   [
    "polytheis",
    "شرک"
   ],
   [
    "ablution",
    "وضو"
   ]
  ]
 },
 "ENOUGH_PARAGRAPHS": 2,
 "RESEARCH": {
  "quran": "You select Quran verses. Prefer verses that are clear without extra context.",
  "hadith": "You select hadiths. Prefer one good narration over several that repeat it."
 },
 "LENGTHS": {
  "answer": "1 to 4 short paragraphs",
  "overview": "6 to 10 short paragraphs, one for each different episode the sources tell, in order,"
 },
 "SURAHS": [
  "Al-Fatihah",
  "Al-Baqarah",
  "Ali 'Imran",
  "An-Nisa",
  "Al-Ma'idah",
  "Al-An'am",
  "Al-A'raf",
  "Al-Anfal",
  "At-Tawbah",
  "Yunus",
  "Hud",
  "Yusuf",
  "Ar-Ra'd",
  "Ibrahim",
  "Al-Hijr",
  "An-Nahl",
  "Al-Isra",
  "Al-Kahf",
  "Maryam",
  "Taha",
  "Al-Anbya",
  "Al-Hajj",
  "Al-Mu'minun",
  "An-Nur",
  "Al-Furqan",
  "Ash-Shu'ara",
  "An-Naml",
  "Al-Qasas",
  "Al-'Ankabut",
  "Ar-Rum",
  "Luqman",
  "As-Sajdah",
  "Al-Ahzab",
  "Saba",
  "Fatir",
  "Ya-Sin",
  "As-Saffat",
  "Sad",
  "Az-Zumar",
  "Ghafir",
  "Fussilat",
  "Ash-Shuraa",
  "Az-Zukhruf",
  "Ad-Dukhan",
  "Al-Jathiyah",
  "Al-Ahqaf",
  "Muhammad",
  "Al-Fath",
  "Al-Hujurat",
  "Qaf",
  "Adh-Dhariyat",
  "At-Tur",
  "An-Najm",
  "Al-Qamar",
  "Ar-Rahman",
  "Al-Waqi'ah",
  "Al-Hadid",
  "Al-Mujadila",
  "Al-Hashr",
  "Al-Mumtahanah",
  "As-Saf",
  "Al-Jumu'ah",
  "Al-Munafiqun",
  "At-Taghabun",
  "At-Talaq",
  "At-Tahrim",
  "Al-Mulk",
  "Al-Qalam",
  "Al-Haqqah",
  "Al-Ma'arij",
  "Nuh",
  "Al-Jinn",
  "Al-Muzzammil",
  "Al-Muddaththir",
  "Al-Qiyamah",
  "Al-Insan",
  "Al-Mursalat",
  "An-Naba",
  "An-Nazi'at",
  "'Abasa",
  "At-Takwir",
  "Al-Infitar",
  "Al-Mutaffifin",
  "Al-Inshiqaq",
  "Al-Buruj",
  "At-Tariq",
  "Al-A'la",
  "Al-Ghashiyah",
  "Al-Fajr",
  "Al-Balad",
  "Ash-Shams",
  "Al-Layl",
  "Ad-Duhaa",
  "Ash-Sharh",
  "At-Tin",
  "Al-'Alaq",
  "Al-Qadr",
  "Al-Bayyinah",
  "Az-Zalzalah",
  "Al-'Adiyat",
  "Al-Qari'ah",
  "At-Takathur",
  "Al-'Asr",
  "Al-Humazah",
  "Al-Fil",
  "Quraysh",
  "Al-Ma'un",
  "Al-Kawthar",
  "Al-Kafirun",
  "An-Nasr",
  "Al-Masad",
  "Al-Ikhlas",
  "Al-Falaq",
  "An-Nas"
 ],
 "SCHEMAS": {
  "Plan": {
   "name": "Plan",
   "strict": true,
   "schema": {
    "properties": {
     "language": {
      "description": "Language of the question",
      "enum": [
       "en",
       "ur",
       "hi",
       "ar"
      ],
      "type": "string"
     },
     "question": {
      "description": "The question in English, complete without the chat history",
      "type": "string"
     },
     "about_islam": {
      "description": "False if unrelated to Islam, the Quran or hadith",
      "type": "boolean"
     },
     "overview": {
      "description": "True if the user wants a whole life, story or broad subject, not one point",
      "type": "boolean"
     },
     "person": {
      "description": "English name of the prophet or person the question is about, such as Moses. Empty if none",
      "type": "string"
     },
     "topics": {
      "description": "Short search phrases, always in English: 3, or 6 to 8 for an overview",
      "items": {
       "type": "string"
      },
      "type": "array"
     },
     "use_quran": {
      "type": "boolean"
     },
     "use_hadith": {
      "type": "boolean"
     },
     "personal_ruling": {
      "description": "True if the user asks what is allowed or required in their own case",
      "type": "boolean"
     }
    },
    "required": [
     "language",
     "question",
     "about_islam",
     "overview",
     "person",
     "topics",
     "use_quran",
     "use_hadith",
     "personal_ruling"
    ],
    "type": "object",
    "additionalProperties": false
   }
  },
  "Selection": {
   "name": "Selection",
   "strict": true,
   "schema": {
    "properties": {
     "relevant": {
      "description": "Numbers of the useful passages, best first",
      "items": {
       "type": "integer"
      },
      "type": "array"
     }
    },
    "required": [
     "relevant"
    ],
    "type": "object",
    "additionalProperties": false
   }
  },
  "Answer": {
   "name": "Answer",
   "strict": true,
   "schema": {
    "properties": {
     "enough": {
      "description": "False if the sources do not answer the question",
      "type": "boolean"
     },
     "paragraphs": {
      "items": {
       "properties": {
        "text": {
         "type": "string"
        },
        "sources": {
         "description": "Numbers of the sources that support this paragraph",
         "items": {
          "type": "integer"
         },
         "type": "array"
        }
       },
       "required": [
        "text",
        "sources"
       ],
       "type": "object",
       "additionalProperties": false
      },
      "type": "array"
     }
    },
    "required": [
     "enough",
     "paragraphs"
    ],
    "type": "object",
    "additionalProperties": false
   }
  },
  "AnswerReview": {
   "name": "AnswerReview",
   "strict": true,
   "schema": {
    "properties": {
     "approved": {
      "type": "boolean"
     },
     "problems": {
      "description": "Specific errors to fix. Empty if approved",
      "items": {
       "type": "string"
      },
      "type": "array"
     },
     "wrong": {
      "description": "Numbers of the paragraphs with an error",
      "items": {
       "type": "integer"
      },
      "type": "array"
     }
    },
    "required": [
     "approved",
     "problems",
     "wrong"
    ],
    "type": "object",
    "additionalProperties": false
   }
  },
  "Translated": {
   "name": "Translated",
   "strict": true,
   "schema": {
    "properties": {
     "paragraphs": {
      "items": {
       "type": "string"
      },
      "type": "array"
     }
    },
    "required": [
     "paragraphs"
    ],
    "type": "object",
    "additionalProperties": false
   }
  }
 }
};
