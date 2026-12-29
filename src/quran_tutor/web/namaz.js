/* The Namaz page: how to pray, step by step, with the meaning of everything that is recited.

   Texts in three languages are [English, Urdu, Hindi]. A recitation is a list of lines:
   [Arabic, Roman, English, Urdu, Hindi]. "quran" and "hadith" say where its Arabic was
   compared (see tests/test_namaz.py). "sources" are the hadiths that describe the movement. */

const LANGUAGES = ['en', 'ur', 'hi'];

const TAKBIR = {
  title: ['Say', 'کہیں', 'कहें'],
  lines: [['اللَّهُ أَكْبَرُ', 'Allahu Akbar', 'Allah is the Greatest.', 'اللہ سب سے بڑا ہے۔', 'अल्लाह सबसे बड़ा है।']],
};
const SAJDAH = {
  title: ['Tasbih of sajdah, usually three times', 'سجدے کی تسبیح، عموماً تین بار', 'सजदे की तस्बीह, आम तौर पर तीन बार'],
  hadith: 'muslim:772',
  lines: [['سُبْحَانَ رَبِّيَ الأَعْلَى', 'Subhana Rabbiyal-A‘la', 'Glory be to my Lord, the Most High.', 'پاک ہے میرا رب جو سب سے بلند ہے۔', 'पाक है मेरा रब जो सबसे बुलंद है।']],
};

export const PARTS = [
  {
    title: ['The first rakat', 'پہلی رکعت', 'पहली रकअत'],
    steps: [
      {
        name: ['Takbir', 'تکبیرِ تحریمہ', 'तकबीर-ए-तहरीमा'], pose: 'takbir',
        how: ['Stand facing the qibla, with the prayer you are about to offer in your heart. Raise both hands to your shoulders or ears and say Allahu Akbar. The namaz has now begun, so do not talk or look around.',
          'قبلہ رخ کھڑے ہوں اور دل میں اس نماز کی نیت رکھیں جو پڑھنی ہے۔ دونوں ہاتھ کندھوں یا کانوں تک اٹھائیں اور اللہ اکبر کہیں۔ اب نماز شروع ہو گئی، اس لیے بات نہ کریں اور اِدھر اُدھر نہ دیکھیں۔',
          'क़िबले की तरफ़ रुख़ करके खड़े हों और दिल में उस नमाज़ की नीयत रखें जो पढ़नी है। दोनों हाथ कंधों या कानों तक उठाएँ और अल्लाहु अकबर कहें। अब नमाज़ शुरू हो गई, इसलिए बात न करें और इधर-उधर न देखें।'],
        sources: ['bukhari:735', 'muslim:401'], recite: [TAKBIR],
      },
      {
        name: ['Qiyam and Sana', 'قیام اور ثنا', 'क़ियाम और सना'], pose: 'qiyam',
        how: ['Place your right hand over your left and look at the place of sajdah. Recite the Sana quietly, then ask Allah for protection from Shaytan. This is only for the first rakat.',
          'دایاں ہاتھ بائیں ہاتھ پر رکھیں اور نظر سجدے کی جگہ پر رکھیں۔ آہستہ ثنا پڑھیں، پھر شیطان سے اللہ کی پناہ مانگیں۔ یہ صرف پہلی رکعت میں ہے۔',
          'दायाँ हाथ बाएँ हाथ पर रखें और नज़र सजदे की जगह पर रखें। आहिस्ता सना पढ़ें, फिर शैतान से अल्लाह की पनाह माँगें। यह सिर्फ़ पहली रकअत में है।'],
        sources: ['bukhari:740'],
        recite: [
          {
            title: ['Sana', 'ثنا', 'सना'], hadith: 'muslim:399c',
            lines: [
              ['سُبْحَانَكَ اللَّهُمَّ وَبِحَمْدِكَ', 'Subhanakallahumma wa bihamdika', 'Glory be to You, O Allah, and praise be to You.', 'اے اللہ! تو پاک ہے اور تیری ہی تعریف ہے۔', 'ऐ अल्लाह! तू पाक है और तेरी ही तारीफ़ है।'],
              ['تَبَارَكَ اسْمُكَ وَتَعَالَى جَدُّكَ', 'tabarakasmuka wa ta‘ala jadduka', 'Blessed is Your name and exalted is Your majesty.', 'تیرا نام برکت والا ہے اور تیری شان بلند ہے۔', 'तेरा नाम बरकत वाला है और तेरी शान बुलंद है।'],
              ['وَلاَ إِلَهَ غَيْرُكَ', 'wa la ilaha ghayruk', 'There is no god but You.', 'اور تیرے سوا کوئی معبود نہیں۔', 'और तेरे सिवा कोई माबूद नहीं।'],
            ],
          },
          {
            title: ['Ta‘awwuz', 'تعوذ', 'तअव्वुज़'],
            lines: [['أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ', 'A‘udhu billahi minash-shaytanir-rajim', 'I seek refuge in Allah from Shaytan, the rejected.', 'میں اللہ کی پناہ مانگتا ہوں شیطان مردود سے۔', 'मैं अल्लाह की पनाह माँगता हूँ शैतान मरदूद से।']],
          },
        ],
      },
      {
        name: ['Surah Al-Fatihah', 'سورۃ الفاتحہ', 'सूरह फ़ातिहा'], pose: 'qiyam',
        how: ['Still standing, recite Al-Fatihah slowly, stopping after each verse. It is recited in every rakat. Say Amin at the end.',
          'کھڑے کھڑے سورۃ الفاتحہ ٹھہر ٹھہر کر پڑھیں اور ہر آیت پر رکیں۔ یہ ہر رکعت میں پڑھی جاتی ہے۔ آخر میں آمین کہیں۔',
          'खड़े-खड़े सूरह फ़ातिहा ठहर-ठहर कर पढ़ें और हर आयत पर रुकें। यह हर रकअत में पढ़ी जाती है। आख़िर में आमीन कहें।'],
        sources: ['bukhari:756'],
        recite: [
          {
            title: ['Al-Fatihah', 'الفاتحہ', 'अल-फ़ातिहा'], quran: 1,
            lines: [
              ['بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ', 'Bismillahir-Rahmanir-Rahim', 'In the name of Allah, the Most Merciful, the Especially Merciful.', 'اللہ کے نام سے جو بے حد مہربان، نہایت رحم والا ہے۔', 'अल्लाह के नाम से जो बेहद मेहरबान, निहायत रहम वाला है।'],
              ['ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ', 'Al-hamdu lillahi Rabbil-‘alamin', 'All praise is for Allah, Lord of all the worlds,', 'سب تعریف اللہ کے لیے ہے جو تمام جہانوں کا رب ہے،', 'सारी तारीफ़ अल्लाह के लिए है जो तमाम जहानों का रब है,'],
              ['ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ', 'Ar-Rahmanir-Rahim', 'the Most Merciful, the Especially Merciful,', 'بے حد مہربان، نہایت رحم والا،', 'बेहद मेहरबान, निहायत रहम वाला,'],
              ['مَـٰلِكِ يَوْمِ ٱلدِّينِ', 'Maliki yawmid-din', 'Master of the Day of Judgement.', 'بدلے کے دن کا مالک ہے۔', 'बदले के दिन का मालिक है।'],
              ['إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ', 'Iyyaka na‘budu wa iyyaka nasta‘in', 'You alone we worship, and You alone we ask for help.', 'ہم تیری ہی عبادت کرتے ہیں اور تجھ ہی سے مدد مانگتے ہیں۔', 'हम तेरी ही इबादत करते हैं और तुझी से मदद माँगते हैं।'],
              ['ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ', 'Ihdinas-siratal-mustaqim', 'Guide us along the straight path,', 'ہمیں سیدھے راستے پر چلا،', 'हमें सीधे रास्ते पर चला,'],
              ['صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ', 'Siratal-ladhina an‘amta ‘alayhim, ghayril-maghdubi ‘alayhim wa lad-dallin', 'the path of those You have blessed, not of those who earned Your anger, nor of those who went astray.', 'ان لوگوں کے راستے پر جن پر تو نے انعام کیا، نہ ان کے جن پر غضب ہوا اور نہ ان کے جو بھٹک گئے۔', 'उन लोगों के रास्ते पर जिन पर तूने इनाम किया, न उनके जिन पर ग़ज़ब हुआ और न उनके जो भटक गए।'],
            ],
          },
          {
            title: ['Then', 'پھر', 'फिर'], hadith: 'bukhari:780',
            lines: [['آمِينَ', 'Amin', 'O Allah, accept it.', 'اے اللہ! قبول فرما۔', 'ऐ अल्लाह! क़बूल फ़रमा।']],
          },
        ],
      },
      {
        name: ['Another surah', 'کوئی اور سورت', 'कोई और सूरत'], pose: 'qiyam',
        how: ['In the first two rakats, recite another surah or some verses after Al-Fatihah. Any part of the Quran you know will do. Al-Ikhlas is a short one to begin with.',
          'پہلی دو رکعتوں میں الفاتحہ کے بعد کوئی اور سورت یا کچھ آیتیں پڑھیں۔ قرآن کا جو حصہ یاد ہو وہ پڑھ سکتے ہیں۔ شروع کرنے کے لیے الاخلاص ایک چھوٹی سورت ہے۔',
          'पहली दो रकअतों में फ़ातिहा के बाद कोई और सूरत या कुछ आयतें पढ़ें। क़ुरआन का जो हिस्सा याद हो वह पढ़ सकते हैं। शुरू करने के लिए अल-इख़लास एक छोटी सूरत है।'],
        sources: ['bukhari:776'],
        recite: [{
          title: ['Al-Ikhlas', 'الاخلاص', 'अल-इख़लास'], quran: 112,
          lines: [
            ['قُلْ هُوَ ٱللَّهُ أَحَدٌ', 'Qul huwallahu ahad', 'Say: He is Allah, the One.', 'کہہ دو: وہ اللہ ایک ہے۔', 'कह दो: वह अल्लाह एक है।'],
            ['ٱللَّهُ ٱلصَّمَدُ', 'Allahus-samad', 'Allah needs no one, and all need Him.', 'اللہ بے نیاز ہے، سب اس کے محتاج ہیں۔', 'अल्लाह बेनियाज़ है, सब उसके मोहताज हैं।'],
            ['لَمْ يَلِدْ وَلَمْ يُولَدْ', 'Lam yalid wa lam yulad', 'He has no child, and He was not born.', 'نہ اس کی کوئی اولاد ہے اور نہ وہ کسی کی اولاد ہے۔', 'न उसकी कोई औलाद है और न वह किसी की औलाद है।'],
            ['وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ', 'Wa lam yakul-lahu kufuwan ahad', 'And there is no one equal to Him.', 'اور کوئی اس کے برابر نہیں۔', 'और कोई उसके बराबर नहीं।'],
          ],
        }],
      },
      {
        name: ['Ruku', 'رکوع', 'रुकू'], pose: 'ruku',
        how: ['Say Allahu Akbar and bow. Hold your knees, keep your back straight, and keep your head level with it. Stay until your body is still.',
          'اللہ اکبر کہہ کر رکوع کریں۔ ہاتھوں سے گھٹنے پکڑیں، کمر سیدھی رکھیں اور سر کمر کے برابر ہو۔ اتنا ٹھہریں کہ جسم ساکن ہو جائے۔',
          'अल्लाहु अकबर कहकर रुकू करें। हाथों से घुटने पकड़ें, कमर सीधी रखें और सर कमर के बराबर हो। इतना ठहरें कि जिस्म साकिन हो जाए।'],
        sources: ['bukhari:828', 'muslim:498', 'bukhari:757'],
        recite: [{
          title: ['Tasbih of ruku, usually three times', 'رکوع کی تسبیح، عموماً تین بار', 'रुकू की तस्बीह, आम तौर पर तीन बार'], hadith: 'muslim:772',
          lines: [['سُبْحَانَ رَبِّيَ الْعَظِيمِ', 'Subhana Rabbiyal-‘Azim', 'Glory be to my Lord, the Magnificent.', 'پاک ہے میرا رب جو عظمت والا ہے۔', 'पाक है मेरा रब जो अज़मत वाला है।']],
        }],
      },
      {
        name: ['Qawmah', 'قومہ', 'क़ौमा'], pose: 'qawmah',
        how: ['Rise from ruku and stand fully straight before going down. Say the first line while rising and the second when upright. Behind an imam, the imam says the first line aloud.',
          'رکوع سے اٹھیں اور سجدے میں جانے سے پہلے بالکل سیدھے کھڑے ہوں۔ پہلا جملہ اٹھتے ہوئے اور دوسرا سیدھے کھڑے ہو کر کہیں۔ جماعت میں پہلا جملہ امام بلند آواز سے کہتا ہے۔',
          'रुकू से उठें और सजदे में जाने से पहले बिल्कुल सीधे खड़े हों। पहला जुमला उठते हुए और दूसरा सीधे खड़े होकर कहें। जमाअत में पहला जुमला इमाम बुलंद आवाज़ से कहता है।'],
        sources: ['bukhari:828', 'bukhari:757'],
        recite: [{
          title: ['Say', 'کہیں', 'कहें'], hadith: 'bukhari:735',
          lines: [
            ['سَمِعَ اللَّهُ لِمَنْ حَمِدَهُ', 'Sami‘allahu liman hamidah', 'Allah hears the one who praises Him.', 'اللہ نے اس کی سن لی جس نے اس کی تعریف کی۔', 'अल्लाह ने उसकी सुन ली जिसने उसकी तारीफ़ की।'],
            ['رَبَّنَا وَلَكَ الْحَمْدُ', 'Rabbana wa lakal-hamd', 'Our Lord, all praise is Yours.', 'اے ہمارے رب! تعریف تیرے ہی لیے ہے۔', 'ऐ हमारे रब! तारीफ़ तेरे ही लिए है।'],
          ],
        }],
      },
      {
        name: ['Sajdah', 'سجدہ', 'सजदा'], pose: 'sajdah',
        how: ['Say Allahu Akbar and go down. Seven parts touch the ground: the forehead with the nose, both hands, both knees and the toes of both feet. Keep your forearms off the ground and point your toes to the qibla.',
          'اللہ اکبر کہہ کر سجدے میں جائیں۔ سات اعضا زمین پر لگیں: ناک سمیت پیشانی، دونوں ہاتھ، دونوں گھٹنے اور دونوں پاؤں کی انگلیاں۔ کلائیاں زمین سے اٹھی رہیں اور پاؤں کی انگلیاں قبلے کی طرف ہوں۔',
          'अल्लाहु अकबर कहकर सजदे में जाएँ। सात हिस्से ज़मीन पर लगें: नाक समेत पेशानी, दोनों हाथ, दोनों घुटने और दोनों पाँव की उँगलियाँ। कलाइयाँ ज़मीन से उठी रहें और पाँव की उँगलियाँ क़िबले की तरफ़ हों।'],
        sources: ['bukhari:812', 'bukhari:822', 'bukhari:828'], recite: [SAJDAH],
      },
      {
        name: ['Jalsah', 'جلسہ', 'जलसा'], pose: 'sitting',
        how: ['Say Allahu Akbar and sit up. Sit on your left foot with the right foot upright, hands near your knees, and be still for a moment.',
          'اللہ اکبر کہہ کر بیٹھ جائیں۔ بایاں پاؤں بچھا کر اس پر بیٹھیں، دایاں پاؤں کھڑا رکھیں، ہاتھ گھٹنوں کے پاس ہوں، اور ذرا دیر سکون سے بیٹھیں۔',
          'अल्लाहु अकबर कहकर बैठ जाएँ। बायाँ पाँव बिछाकर उस पर बैठें, दायाँ पाँव खड़ा रखें, हाथ घुटनों के पास हों, और ज़रा देर सुकून से बैठें।'],
        sources: ['muslim:498', 'bukhari:757'],
        recite: [{
          title: ['Between the two sajdahs', 'دو سجدوں کے درمیان', 'दो सजदों के दरमियान'], unchecked: 'Abu Dawud 874, Ibn Majah 897',
          lines: [['رَبِّ اغْفِرْ لِي', 'Rabbighfir li', 'My Lord, forgive me.', 'اے میرے رب! مجھے بخش دے۔', 'ऐ मेरे रब! मुझे बख़्श दे।']],
        }],
      },
      {
        name: ['Second sajdah', 'دوسرا سجدہ', 'दूसरा सजदा'], pose: 'sajdah',
        how: ['Say Allahu Akbar and make a second sajdah just like the first. One rakat is now complete. Say Allahu Akbar and stand up for the second, which starts from Al-Fatihah.',
          'اللہ اکبر کہہ کر پہلے کی طرح دوسرا سجدہ کریں۔ اب ایک رکعت پوری ہو گئی۔ اللہ اکبر کہہ کر دوسری رکعت کے لیے کھڑے ہوں، جو الفاتحہ سے شروع ہوتی ہے۔',
          'अल्लाहु अकबर कहकर पहले की तरह दूसरा सजदा करें। अब एक रकअत पूरी हो गई। अल्लाहु अकबर कहकर दूसरी रकअत के लिए खड़े हों, जो फ़ातिहा से शुरू होती है।'],
        sources: ['bukhari:757'], recite: [SAJDAH],
      },
    ],
  },
  {
    title: ['Sitting and finishing', 'قعدہ اور اختتام', 'क़ादा और इख़्तिताम'],
    steps: [
      {
        name: ['Tashahhud', 'تشہد (التحیات)', 'तशह्हुद (अत्तहिय्यात)'], pose: 'finger',
        how: ['After the second rakat, sit as in jalsah and recite the Tashahhud. The right index finger is raised for the testimony. In a prayer of three or four rakats, stand up again after it.',
          'دوسری رکعت کے بعد جلسے کی طرح بیٹھیں اور التحیات پڑھیں۔ شہادت پر دائیں ہاتھ کی شہادت کی انگلی اٹھائی جاتی ہے۔ تین یا چار رکعت کی نماز میں اس کے بعد پھر کھڑے ہو جائیں۔',
          'दूसरी रकअत के बाद जलसे की तरह बैठें और अत्तहिय्यात पढ़ें। शहादत पर दाएँ हाथ की शहादत की उँगली उठाई जाती है। तीन या चार रकअत की नमाज़ में इसके बाद फिर खड़े हो जाएँ।'],
        sources: ['muslim:580a', 'muslim:498'],
        recite: [{
          title: ['Tashahhud', 'التحیات', 'अत्तहिय्यात'], hadith: 'bukhari:831',
          lines: [
            ['التَّحِيَّاتُ لِلَّهِ وَالصَّلَوَاتُ وَالطَّيِّبَاتُ', 'At-tahiyyatu lillahi was-salawatu wat-tayyibat', 'All greetings, prayers and good things are for Allah.', 'تمام قولی، بدنی اور مالی عبادتیں اللہ کے لیے ہیں۔', 'तमाम क़ौली, बदनी और माली इबादतें अल्लाह के लिए हैं।'],
            ['السَّلاَمُ عَلَيْكَ أَيُّهَا النَّبِيُّ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ', 'As-salamu ‘alayka ayyuhan-Nabiyyu wa rahmatullahi wa barakatuh', 'Peace be upon you, O Prophet, and the mercy of Allah and His blessings.', 'اے نبی! آپ پر سلام ہو اور اللہ کی رحمت اور اس کی برکتیں۔', 'ऐ नबी! आप पर सलाम हो और अल्लाह की रहमत और उसकी बरकतें।'],
            ['السَّلاَمُ عَلَيْنَا وَعَلَى عِبَادِ اللَّهِ الصَّالِحِينَ', 'As-salamu ‘alayna wa ‘ala ‘ibadillahis-salihin', 'Peace be upon us and upon the righteous servants of Allah.', 'سلام ہو ہم پر اور اللہ کے نیک بندوں پر۔', 'सलाम हो हम पर और अल्लाह के नेक बंदों पर।'],
            ['أَشْهَدُ أَنْ لاَ إِلَهَ إِلاَّ اللَّهُ', 'Ash-hadu alla ilaha illallah', 'I bear witness that there is no god but Allah,', 'میں گواہی دیتا ہوں کہ اللہ کے سوا کوئی معبود نہیں،', 'मैं गवाही देता हूँ कि अल्लाह के सिवा कोई माबूद नहीं,'],
            ['وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ', 'wa ash-hadu anna Muhammadan ‘abduhu wa rasuluh', 'and I bear witness that Muhammad is His servant and messenger.', 'اور گواہی دیتا ہوں کہ محمد ﷺ اس کے بندے اور رسول ہیں۔', 'और गवाही देता हूँ कि मुहम्मद ﷺ उसके बंदे और रसूल हैं।'],
          ],
        }],
      },
      {
        name: ['Durood and dua', 'درود اور دعا', 'दुरूद और दुआ'], pose: 'sitting',
        how: ['In the last sitting, stay seated after the Tashahhud. Send blessings on the Prophet ﷺ, then make a dua. This is the one he taught Abu Bakr (RA) for the prayer.',
          'آخری قعدے میں التحیات کے بعد بیٹھے رہیں۔ نبی ﷺ پر درود پڑھیں، پھر دعا کریں۔ یہ وہ دعا ہے جو آپ ﷺ نے ابوبکرؓ کو نماز کے لیے سکھائی۔',
          'आख़िरी क़ादे में अत्तहिय्यात के बाद बैठे रहें। नबी ﷺ पर दुरूद पढ़ें, फिर दुआ करें। यह वह दुआ है जो आप ﷺ ने अबू बक्र (रज़ि.) को नमाज़ के लिए सिखाई।'],
        sources: ['muslim:402a'],
        recite: [
          {
            title: ['Durood Ibrahim', 'درودِ ابراہیمی', 'दुरूद-ए-इब्राहीमी'], hadith: 'bukhari:3370',
            lines: [
              ['اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ', 'Allahumma salli ‘ala Muhammadin wa ‘ala ali Muhammad', 'O Allah, send Your mercy on Muhammad and on the family of Muhammad,', 'اے اللہ! رحمت بھیج محمد ﷺ پر اور ان کی آل پر،', 'ऐ अल्लाह! रहमत भेज मुहम्मद ﷺ पर और उनकी आल पर,'],
              ['كَمَا صَلَّيْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ', 'kama sallayta ‘ala Ibrahima wa ‘ala ali Ibrahim, innaka Hamidum-Majid', 'as You sent it on Ibrahim and on the family of Ibrahim. You are worthy of all praise, full of glory.', 'جیسے تو نے ابراہیمؑ پر اور ان کی آل پر رحمت بھیجی۔ بے شک تو تعریف والا، بزرگی والا ہے۔', 'जैसे तूने इब्राहीम (अलै.) पर और उनकी आल पर रहमत भेजी। बेशक तू तारीफ़ वाला, बुज़ुर्गी वाला है।'],
              ['اللَّهُمَّ بَارِكْ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ', 'Allahumma barik ‘ala Muhammadin wa ‘ala ali Muhammad', 'O Allah, bless Muhammad and the family of Muhammad,', 'اے اللہ! برکت نازل فرما محمد ﷺ پر اور ان کی آل پر،', 'ऐ अल्लाह! बरकत नाज़िल फ़रमा मुहम्मद ﷺ पर और उनकी आल पर,'],
              ['كَمَا بَارَكْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ', 'kama barakta ‘ala Ibrahima wa ‘ala ali Ibrahim, innaka Hamidum-Majid', 'as You blessed Ibrahim and the family of Ibrahim. You are worthy of all praise, full of glory.', 'جیسے تو نے ابراہیمؑ پر اور ان کی آل پر برکت نازل فرمائی۔ بے شک تو تعریف والا، بزرگی والا ہے۔', 'जैसे तूने इब्राहीम (अलै.) पर और उनकी आल पर बरकत नाज़िल फ़रमाई। बेशक तू तारीफ़ वाला, बुज़ुर्गी वाला है।'],
            ],
          },
          {
            title: ['Dua before salam', 'سلام سے پہلے کی دعا', 'सलाम से पहले की दुआ'], hadith: 'bukhari:6326',
            lines: [
              ['اللَّهُمَّ إِنِّي ظَلَمْتُ نَفْسِي ظُلْمًا كَثِيرًا', 'Allahumma inni zalamtu nafsi zulman kathira', 'O Allah, I have wronged myself greatly,', 'اے اللہ! میں نے اپنی جان پر بہت ظلم کیا،', 'ऐ अल्लाह! मैंने अपनी जान पर बहुत ज़ुल्म किया,'],
              ['وَلاَ يَغْفِرُ الذُّنُوبَ إِلاَّ أَنْتَ', 'wa la yaghfirudh-dhunuba illa Anta', 'and no one forgives sins but You.', 'اور تیرے سوا کوئی گناہوں کو نہیں بخشتا۔', 'और तेरे सिवा कोई गुनाहों को नहीं बख़्शता।'],
              ['فَاغْفِرْ لِي مَغْفِرَةً مِنْ عِنْدِكَ وَارْحَمْنِي', 'faghfir li maghfiratan min ‘indika warhamni', 'So forgive me with forgiveness from You, and have mercy on me.', 'پس اپنی طرف سے مجھے بخش دے اور مجھ پر رحم فرما۔', 'तो अपनी तरफ़ से मुझे बख़्श दे और मुझ पर रहम फ़रमा।'],
              ['إِنَّكَ أَنْتَ الْغَفُورُ الرَّحِيمُ', 'innaka Antal-Ghafurur-Rahim', 'You are the Forgiving, the Merciful.', 'بے شک تو ہی بخشنے والا، رحم کرنے والا ہے۔', 'बेशक तू ही बख़्शने वाला, रहम करने वाला है।'],
            ],
          },
        ],
      },
      {
        name: ['Salam', 'سلام', 'सलाम'], pose: 'salam',
        how: ['Turn your face to the right and say the salam, then turn to the left and say it again. The namaz is complete.',
          'چہرہ دائیں طرف پھیر کر سلام کہیں، پھر بائیں طرف پھیر کر دوبارہ کہیں۔ نماز مکمل ہو گئی۔',
          'चेहरा दाईं तरफ़ फेरकर सलाम कहें, फिर बाईं तरफ़ फेरकर दोबारा कहें। नमाज़ मुकम्मल हो गई।'],
        sources: ['muslim:582'],
        recite: [{
          title: ['To the right, then to the left', 'دائیں طرف، پھر بائیں طرف', 'दाईं तरफ़, फिर बाईं तरफ़'], hadith: 'muslim:431a',
          lines: [['السَّلاَمُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ', 'As-salamu ‘alaykum wa rahmatullah', 'Peace be upon you, and the mercy of Allah.', 'تم پر سلامتی ہو اور اللہ کی رحمت۔', 'तुम पर सलामती हो और अल्लाह की रहमत।']],
        }],
      },
      {
        name: ['After the salam', 'سلام کے بعد', 'सलाम के बाद'], pose: 'sitting',
        how: ['Say Astaghfirullah (I ask Allah to forgive me) three times, then this dua. Then say SubhanAllah, Alhamdulillah and Allahu Akbar 33 times each.',
          'تین بار استغفر اللہ (میں اللہ سے بخشش مانگتا ہوں) کہیں، پھر یہ دعا پڑھیں۔ اس کے بعد سبحان اللہ، الحمد للہ اور اللہ اکبر 33، 33 بار کہیں۔',
          'तीन बार अस्तग़फ़िरुल्लाह (मैं अल्लाह से बख़्शिश माँगता हूँ) कहें, फिर यह दुआ पढ़ें। इसके बाद सुब्हानल्लाह, अलहम्दुलिल्लाह और अल्लाहु अकबर 33-33 बार कहें।'],
        sources: ['muslim:597a'],
        recite: [{
          title: ['Dua after namaz', 'نماز کے بعد کی دعا', 'नमाज़ के बाद की दुआ'], hadith: 'muslim:591',
          lines: [
            ['اللَّهُمَّ أَنْتَ السَّلاَمُ وَمِنْكَ السَّلاَمُ', 'Allahumma Antas-Salamu wa minkas-salam', 'O Allah, You are Peace, and peace comes from You.', 'اے اللہ! تو سلامتی والا ہے اور تجھ ہی سے سلامتی ہے۔', 'ऐ अल्लाह! तू सलामती वाला है और तुझी से सलामती है।'],
            ['تَبَارَكْتَ ذَا الْجَلاَلِ وَالإِكْرَامِ', 'tabarakta Dhal-Jalali wal-Ikram', 'Blessed are You, Lord of majesty and honour.', 'تو برکت والا ہے، اے بزرگی اور عزت والے۔', 'तू बरकत वाला है, ऐ बुज़ुर्गी और इज़्ज़त वाले।'],
          ],
        }],
      },
    ],
  },
];

const TEXT = {
  title: ['Namaz', 'نماز', 'नमाज़'],
  about: ['How to pray, step by step, with the meaning of everything you recite.', 'نماز کا طریقہ، قدم بہ قدم، اور جو کچھ پڑھا جاتا ہے اس کا ترجمہ۔', 'नमाज़ का तरीक़ा, क़दम-ब-क़दम, और जो कुछ पढ़ा जाता है उसका तर्जुमा।'],
  before: ['Before you pray', 'نماز سے پہلے', 'नमाज़ से पहले'],
  wudu: ['Wudu, in order', 'وضو کی ترتیب', 'वुज़ू की तरतीब'],
  times: ['The five prayers', 'پانچ نمازیں', 'पाँच नमाज़ें'],
  rakats: ['Praying two, three or four rakats', 'دو، تین یا چار رکعت کیسے پڑھیں', 'दो, तीन या चार रकअत कैसे पढ़ें'],
  notes: ['Please read', 'ضروری باتیں', 'ज़रूरी बातें'],
  unchecked: ['not checked', 'جانچا نہیں گیا', 'जाँचा नहीं गया'],
  quran: ['Open in reader', 'ریڈر میں کھولیں', 'रीडर में खोलें'],
};

const BEFORE = [
  ['Make wudu. Your body, clothes and place of prayer should be clean.', 'وضو کریں۔ جسم، کپڑے اور نماز کی جگہ پاک ہو۔', 'वुज़ू करें। जिस्म, कपड़े और नमाज़ की जगह पाक हो।'],
  ['Check that the time of the prayer has begun, dress modestly, and face the qibla, the direction of the Kaaba.', 'دیکھ لیں کہ نماز کا وقت ہو گیا ہے، ستر ڈھانپیں، اور قبلے یعنی کعبے کی طرف رخ کریں۔', 'देख लें कि नमाज़ का वक़्त हो गया है, सतर ढाँपें, और क़िबले यानी काबे की तरफ़ रुख़ करें।'],
  ['Know in your heart which prayer you are offering. That is the niyyah.', 'دل میں ارادہ ہو کہ کون سی نماز پڑھ رہے ہیں۔ یہی نیت ہے۔', 'दिल में इरादा हो कि कौन सी नमाज़ पढ़ रहे हैं। यही नीयत है।'],
  ['If you cannot stand, pray sitting, and if you cannot sit, pray lying on your side.', 'اگر کھڑے نہ ہو سکیں تو بیٹھ کر پڑھیں، اور بیٹھ بھی نہ سکیں تو کروٹ پر لیٹ کر۔', 'अगर खड़े न हो सकें तो बैठकर पढ़ें, और बैठ भी न सकें तो करवट पर लेटकर।'],
];
const WUDU = [
  ['Say Bismillah and wash both hands three times.', 'بسم اللہ کہہ کر دونوں ہاتھ تین بار دھوئیں۔', 'बिस्मिल्लाह कहकर दोनों हाथ तीन बार धोएँ।'],
  ['Rinse the mouth and clean the nose with water, three times.', 'تین بار کلی کریں اور ناک میں پانی ڈال کر صاف کریں۔', 'तीन बार कुल्ली करें और नाक में पानी डालकर साफ़ करें।'],
  ['Wash the whole face three times.', 'پورا چہرہ تین بار دھوئیں۔', 'पूरा चेहरा तीन बार धोएँ।'],
  ['Wash the right arm up to and including the elbow three times, then the left.', 'دایاں بازو کہنی سمیت تین بار دھوئیں، پھر بایاں۔', 'दायाँ बाज़ू कोहनी समेत तीन बार धोएँ, फिर बायाँ।'],
  ['Wipe the head with wet hands.', 'گیلے ہاتھوں سے سر کا مسح کریں۔', 'गीले हाथों से सर का मसह करें।'],
  ['Wash the right foot up to and including the ankle three times, then the left.', 'دایاں پاؤں ٹخنے سمیت تین بار دھوئیں، پھر بایاں۔', 'दायाँ पाँव टख़ने समेत तीन बार धोएँ, फिर बायाँ।'],
];
const HEAD = [['Prayer', 'نماز', 'नमाज़'], ['Time', 'وقت', 'वक़्त'], ['Fard', 'فرض', 'फ़र्ज़'], ['Sunnah', 'سنت', 'सुन्नत']];
const NONE = ['–', '–', '–'];
const TIMES = [
  [['Fajr', 'فجر', 'फ़ज्र'], ['Dawn until sunrise', 'صبح صادق سے سورج نکلنے تک', 'सुबह सादिक़ से सूरज निकलने तक'], 2, ['2 before', '2 پہلے', '2 पहले']],
  [['Zuhr', 'ظہر', 'ज़ुहर'], ['After midday until Asr', 'سورج ڈھلنے سے عصر تک', 'सूरज ढलने से अस्र तक'], 4, ['4 before, 2 after', '4 پہلے، 2 بعد', '4 पहले, 2 बाद']],
  [['Asr', 'عصر', 'अस्र'], ['Late afternoon, before the sun turns pale', 'سہ پہر سے سورج زرد ہونے تک', 'सह-पहर से सूरज ज़र्द होने तक'], 4, NONE],
  [['Maghrib', 'مغرب', 'मग़रिब'], ['Sunset until twilight ends', 'سورج ڈوبنے سے شفق غائب ہونے تک', 'सूरज डूबने से शफ़क़ ग़ायब होने तक'], 3, ['2 after', '2 بعد', '2 बाद']],
  [['Isha', 'عشاء', 'इशा'], ['After twilight, best before midnight', 'شفق کے بعد سے، آدھی رات سے پہلے بہتر', 'शफ़क़ के बाद से, आधी रात से पहले बेहतर'], 4, ['2 after, then Witr', '2 بعد، پھر وتر', '2 बाद, फिर वित्र']],
];
const RAKATS = [
  ['Two (Fajr): pray steps 1 to 9, repeat steps 3 to 9 for the second rakat, then sit for steps 10 to 12.', 'دو رکعت (فجر): قدم 1 سے 9 پڑھیں، دوسری رکعت کے لیے 3 سے 9 دہرائیں، پھر بیٹھ کر 10 سے 12 پورے کریں۔', 'दो रकअत (फ़ज्र): क़दम 1 से 9 पढ़ें, दूसरी रकअत के लिए 3 से 9 दोहराएँ, फिर बैठकर 10 से 12 पूरे करें।'],
  ['Three (Maghrib): after two rakats, sit for step 10 only and stand up. Pray the third with Al-Fatihah alone, then sit for steps 10 to 12.', 'تین رکعت (مغرب): دو رکعت کے بعد صرف قدم 10 کے لیے بیٹھیں اور کھڑے ہو جائیں۔ تیسری رکعت صرف الفاتحہ کے ساتھ پڑھیں، پھر بیٹھ کر 10 سے 12 پورے کریں۔', 'तीन रकअत (मग़रिब): दो रकअत के बाद सिर्फ़ क़दम 10 के लिए बैठें और खड़े हो जाएँ। तीसरी रकअत सिर्फ़ फ़ातिहा के साथ पढ़ें, फिर बैठकर 10 से 12 पूरे करें।'],
  ['Four (Zuhr, Asr, Isha): the same, but pray a third and a fourth rakat with Al-Fatihah alone before the last sitting.', 'چار رکعت (ظہر، عصر، عشاء): اسی طرح، مگر آخری قعدے سے پہلے تیسری اور چوتھی رکعت صرف الفاتحہ کے ساتھ پڑھیں۔', 'चार रकअत (ज़ुहर, अस्र, इशा): इसी तरह, मगर आख़िरी क़ादे से पहले तीसरी और चौथी रकअत सिर्फ़ फ़ातिहा के साथ पढ़ें।'],
];
const NOTES = [
  ['The schools of law differ in some details: where to place the hands, raising them at ruku, reciting behind an imam, saying Amin aloud, how to sit, and the posture taught to women. Follow what you learned from your school.', 'فقہی مسالک میں کچھ باتوں میں فرق ہے: ہاتھ کہاں باندھیں، رکوع پر ہاتھ اٹھانا، امام کے پیچھے پڑھنا، بلند آواز سے آمین، بیٹھنے کا طریقہ، اور عورتوں کو سکھایا جانے والا طریقہ۔ اپنے مسلک کے مطابق عمل کریں۔', 'फ़िक़्ही मसलकों में कुछ बातों में फ़र्क़ है: हाथ कहाँ बाँधें, रुकू पर हाथ उठाना, इमाम के पीछे पढ़ना, बुलंद आवाज़ से आमीन, बैठने का तरीक़ा, और औरतों को सिखाया जाने वाला तरीक़ा। अपने मसलक के मुताबिक़ अमल करें।'],
  ['The Arabic with a Bukhari, Muslim or Quran link was compared with that text. The meanings and steps were written for this app, and no scholar has reviewed them yet. Learn the prayer with a teacher as well.', 'جس عربی کے ساتھ بخاری، مسلم یا قرآن کا لنک ہے اس کا اصل متن سے موازنہ کیا گیا ہے۔ ترجمہ اور طریقہ اس ایپ کے لیے لکھا گیا ہے اور ابھی کسی عالم نے اسے نہیں دیکھا۔ نماز کسی استاد سے بھی سیکھیں۔', 'जिस अरबी के साथ बुख़ारी, मुस्लिम या क़ुरआन का लिंक है उसका असल मतन से मिलान किया गया है। तर्जुमा और तरीक़ा इस ऐप के लिए लिखा गया है और अभी किसी आलिम ने इसे नहीं देखा। नमाज़ किसी उस्ताद से भी सीखें।'],
  ['The number of sunnah rakats also differs a little between the schools. On Friday, the Jumu‘ah prayer of two rakats with the imam takes the place of Zuhr.', 'سنتوں کی تعداد میں بھی مسالک میں تھوڑا فرق ہے۔ جمعے کے دن امام کے ساتھ جمعے کی دو رکعتیں ظہر کی جگہ لیتی ہیں۔', 'सुन्नतों की तादाद में भी मसलकों में थोड़ा फ़र्क़ है। जुमे के दिन इमाम के साथ जुमे की दो रकअतें ज़ुहर की जगह लेती हैं।'],
];

// Side views without faces, 120 by 110. The body first, then the arm in gold.
const STANDING = '<circle cx="60" cy="16" r="9"/><path d="M60 35v32M60 67v33h7"/>';
const SEATED = '<circle cx="44" cy="33" r="9"/><path d="M42 53l-3 32 31 6M32 100h36"/>';
const POSES = {
  takbir: [STANDING, 'M60 38l13 10-3-24'],
  qiyam: [STANDING, 'M60 38l1 17 14-4'],
  qawmah: [STANDING, 'M60 38l2 29'],
  ruku: ['<circle cx="97" cy="47" r="9"/><path d="M78 50l-33 1v49h7"/>', 'M76 52L50 76'],
  sajdah: ['<circle cx="93" cy="95" r="9"/><path d="M74 83L42 68l6 32H20"/>', 'M73 84l3 10 6 8'],
  sitting: [SEATED, 'M42 55l7 20 17 9'],
  finger: [SEATED, 'M42 55l7 20 17 9 5-7'],
  salam: [SEATED, 'M42 55l7 20 17 9M29 17Q44 5 59 17M59 9v8h-8M29 9v8h8'],
};
const poseHtml = ([body, arm]) => `<svg class="pose" viewBox="0 0 120 110" aria-hidden="true"><path class="mat" d="M8 107h104"/><g class="body">${body}</g><path class="arm" d="${arm}"/></svg>`;

const BOOKS = { bukhari: 'Bukhari', muslim: 'Muslim' };
const source = (id) => {
  const [book, number] = id.split(':');
  return `<a href="https://sunnah.com/${id}" target="_blank" rel="noopener">${BOOKS[book]} ${number}</a>`;
};

/** The steps as groups for the beads. Nastaliq is too tall for them, so with Urdu they are in Roman letters. */
export function namazGroups(lang) {
  const at = lang === 'hi' ? 2 : 0;
  let number = 0;
  return PARTS.map((part) => ({ title: part.title[at], duas: part.steps.map((step) => ({ number: ++number, title: step.name[at] })) }));
}

export function namazHtml(lang, beads) {
  const at = LANGUAGES.indexOf(lang);
  const p = (texts) => `<p lang="${lang}">${texts[at]}</p>`;
  const h2 = (texts) => `<h2 lang="${lang}">${texts[at]}</h2>`;
  const list = (tag, items) => `<${tag} class="plain-list" lang="${lang}">${items.map((texts) => `<li>${texts[at]}</li>`).join('')}</${tag}>`;
  const recitation = ({ title, lines, quran, hadith, unchecked }) => `
    <section class="recite-this"><h4 lang="${lang}">${title[at]}</h4>
      ${lines.map((line) => `<div class="line"><p class="ar verse-text" lang="ar">${line[0]}</p><p class="roman">${line[1]}</p>${p(line.slice(2))}</div>`).join('')}
      ${quran ? `<p class="note"><a href="#/${quran}"><span lang="${lang}">${TEXT.quran[at]}</span></a></p>` : ''}
      ${hadith ? `<p class="note">${source(hadith)}</p>` : ''}
      ${unchecked ? `<p class="note">${unchecked} (<span lang="${lang}">${TEXT.unchecked[at]}</span>)</p>` : ''}</section>`;
  let number = 0;
  const step = ({ name, pose, how, sources, recite }) => `
    <article class="dua" tabindex="-1">
      <header><span class="star">${++number}</span><h3 lang="${lang}">${name[at]}</h3></header>
      <div class="how">${poseHtml(POSES[pose])}<div>${p(how)}<p class="note">${sources.map(source).join(' ')}</p></div></div>
      ${recite.map(recitation).join('')}</article>`;
  return `
    <h1 lang="${lang}">${TEXT.title[at]}</h1>
    <p class="note" lang="${lang}">${TEXT.about[at]}</p>
    ${beads}
    ${h2(TEXT.before)}${list('ul', BEFORE)}
    <p class="note">${['bukhari:1', 'bukhari:1117'].map(source).join(' ')}</p>
    <details><summary lang="${lang}">${TEXT.wudu[at]}</summary>${list('ol', WUDU)}
      <p class="note"><a href="#/5/6">Quran 5:6</a> ${source('bukhari:159')} ${source('muslim:226a')}</p></details>
    <details><summary lang="${lang}">${TEXT.times[at]}</summary>
      <div class="times-table"><table lang="${lang}"><thead><tr>${HEAD.map((h) => `<th scope="col">${h[at]}</th>`).join('')}</tr></thead>
        <tbody>${TIMES.map(([name, time, fard, sunnah]) => `<tr><th scope="row">${name[at]}</th><td>${time[at]}</td><td>${fard}</td><td>${sunnah[at]}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">${source('muslim:612d')}</p></details>
    ${PARTS.map((part) => h2(part.title) + part.steps.map(step).join('')).join('')}
    ${h2(TEXT.rakats)}${list('ul', RAKATS)}
    ${h2(TEXT.notes)}${list('ul', NOTES)}`;
}
