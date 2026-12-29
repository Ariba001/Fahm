/* The Names page: the 99 names of Allah, with their meanings and sound.

   The nasheed stays on YouTube and only loads when someone asks for it. One name at a time
   is read from the Quran, so only names that appear there have a Listen button. */

const NASHEED = 'A-_gmdUuB64';

// Arabic, Roman, English, Urdu, Hindi, and where the Quran has it: surah:verse:words, and its words there
export const NAMES = [
  ['ٱلرَّحْمَٰنُ', 'Ar-Rahman', 'The Most Merciful', 'بے حد مہربان', 'बेहद मेहरबान', '55:1:1', 'ٱلرَّحْمَـٰنُ'],
  ['ٱلرَّحِيمُ', 'Ar-Rahim', 'The Especially Merciful', 'نہایت رحم والا', 'निहायत रहम वाला', '59:22:13', 'ٱلرَّحِيمُ'],
  ['ٱلْمَلِكُ', 'Al-Malik', 'The King', 'بادشاہ', 'बादशाह', '59:23:8', 'ٱلْمَلِكُ'],
  ['ٱلْقُدُّوسُ', 'Al-Quddus', 'The Most Holy', 'ہر عیب سے پاک', 'हर ऐब से पाक', '59:23:9', 'ٱلْقُدُّوسُ'],
  ['ٱلسَّلَامُ', 'As-Salam', 'The Source of Peace', 'سلامتی والا', 'सलामती वाला', '59:23:10', 'ٱلسَّلَـٰمُ'],
  ['ٱلْمُؤْمِنُ', 'Al-Mu’min', 'The Giver of Security', 'امن دینے والا', 'अमन देने वाला', '59:23:11', 'ٱلْمُؤْمِنُ'],
  ['ٱلْمُهَيْمِنُ', 'Al-Muhaymin', 'The Guardian over all', 'نگہبان', 'निगहबान', '59:23:12', 'ٱلْمُهَيْمِنُ'],
  ['ٱلْعَزِيزُ', 'Al-Aziz', 'The Almighty', 'سب پر غالب', 'सब पर ग़ालिब', '59:23:13', 'ٱلْعَزِيزُ'],
  ['ٱلْجَبَّارُ', 'Al-Jabbar', 'The Compeller', 'زبردست', 'ज़बरदस्त', '59:23:14', 'ٱلْجَبَّارُ'],
  ['ٱلْمُتَكَبِّرُ', 'Al-Mutakabbir', 'The Supreme in Greatness', 'بڑائی والا', 'बड़ाई वाला', '59:23:15', 'ٱلْمُتَكَبِّرُ ۚ'],
  ['ٱلْخَالِقُ', 'Al-Khaliq', 'The Creator', 'پیدا کرنے والا', 'पैदा करने वाला', '59:24:3', 'ٱلْخَـٰلِقُ'],
  ['ٱلْبَارِئُ', 'Al-Bari', 'The Maker', 'وجود میں لانے والا', 'वजूद में लाने वाला', '59:24:4', 'ٱلْبَارِئُ'],
  ['ٱلْمُصَوِّرُ', 'Al-Musawwir', 'The Giver of Form', 'صورت بنانے والا', 'सूरत बनाने वाला', '59:24:5', 'ٱلْمُصَوِّرُ ۖ'],
  ['ٱلْغَفَّارُ', 'Al-Ghaffar', 'The Ever-Forgiving', 'بار بار بخشنے والا', 'बार-बार बख़्शने वाला', '38:66:7', 'ٱلْغَفَّـٰرُ'],
  ['ٱلْقَهَّارُ', 'Al-Qahhar', 'The Prevailing over all', 'سب کو قابو میں رکھنے والا', 'सब को क़ाबू में रखने वाला', '12:39:9', 'ٱلْقَهَّارُ'],
  ['ٱلْوَهَّابُ', 'Al-Wahhab', 'The Giver of Gifts', 'سب کچھ عطا کرنے والا', 'सब कुछ अता करने वाला', '3:8:15', 'ٱلْوَهَّابُ'],
  ['ٱلرَّزَّاقُ', 'Ar-Razzaq', 'The Provider', 'رزق دینے والا', 'रिज़्क़ देने वाला', '51:58:4', 'ٱلرَّزَّاقُ'],
  ['ٱلْفَتَّاحُ', 'Al-Fattah', 'The Opener and Judge', 'کھولنے والا، فیصلہ کرنے والا', 'खोलने वाला, फ़ैसला करने वाला', '34:26:10', 'ٱلْفَتَّاحُ'],
  ['ٱلْعَلِيمُ', 'Al-Alim', 'The All-Knowing', 'سب کچھ جاننے والا', 'सब कुछ जानने वाला', '34:26:11', 'ٱلْعَلِيمُ'],
  ['ٱلْقَابِضُ', 'Al-Qabid', 'The One who withholds', 'روزی تنگ کرنے والا', 'रोज़ी तंग करने वाला'],
  ['ٱلْبَاسِطُ', 'Al-Basit', 'The One who gives plenty', 'روزی کشادہ کرنے والا', 'रोज़ी कुशादा करने वाला'],
  ['ٱلْخَافِضُ', 'Al-Khafid', 'The One who lowers', 'پست کرنے والا', 'पस्त करने वाला'],
  ['ٱلرَّافِعُ', 'Ar-Rafi', 'The One who raises', 'بلند کرنے والا', 'बुलंद करने वाला'],
  ['ٱلْمُعِزُّ', 'Al-Mu’izz', 'The Giver of Honour', 'عزت دینے والا', 'इज़्ज़त देने वाला'],
  ['ٱلْمُذِلُّ', 'Al-Mudhill', 'The One who humbles', 'ذلت دینے والا', 'ज़िल्लत देने वाला'],
  ['ٱلسَّمِيعُ', 'As-Sami', 'The All-Hearing', 'سب کچھ سننے والا', 'सब कुछ सुनने वाला', '42:11:18', 'ٱلسَّمِيعُ'],
  ['ٱلْبَصِيرُ', 'Al-Basir', 'The All-Seeing', 'سب کچھ دیکھنے والا', 'सब कुछ देखने वाला', '42:11:19', 'ٱلْبَصِيرُ'],
  ['ٱلْحَكَمُ', 'Al-Hakam', 'The Judge', 'فیصلہ کرنے والا', 'फ़ैसला करने वाला', '6:114:4', 'حَكَمًا'],
  ['ٱلْعَدْلُ', 'Al-Adl', 'The Just', 'عدل کرنے والا', 'अद्ल (इंसाफ़) करने वाला'],
  ['ٱللَّطِيفُ', 'Al-Latif', 'The Subtle and Kind', 'باریک بین، مہربان', 'बारीक देखने वाला, मेहरबान', '6:103:8', 'ٱللَّطِيفُ'],
  ['ٱلْخَبِيرُ', 'Al-Khabir', 'The All-Aware', 'ہر چیز سے باخبر', 'हर चीज़ से बाख़बर', '6:103:9', 'ٱلْخَبِيرُ'],
  ['ٱلْحَلِيمُ', 'Al-Halim', 'The Forbearing', 'بردبار', 'बुर्दबार', '2:225:14', 'حَلِيمٌ'],
  ['ٱلْعَظِيمُ', 'Al-Azim', 'The Magnificent', 'عظمت والا', 'अज़मत वाला', '2:255:50', 'ٱلْعَظِيمُ'],
  ['ٱلْغَفُورُ', 'Al-Ghafur', 'The Most Forgiving', 'بہت بخشنے والا', 'बहुत बख़्शने वाला', '10:107:23', 'ٱلْغَفُورُ'],
  ['ٱلشَّكُورُ', 'Ash-Shakur', 'The Most Appreciative', 'بڑا قدردان', 'बड़ा क़द्रदान', '64:17:11', 'شَكُورٌ'],
  ['ٱلْعَلِيُّ', 'Al-Ali', 'The Most High', 'سب سے بلند', 'सब से बुलंद', '2:255:49', 'ٱلْعَلِىُّ'],
  ['ٱلْكَبِيرُ', 'Al-Kabir', 'The Most Great', 'سب سے بڑا', 'सब से बड़ा', '13:9:4', 'ٱلْكَبِيرُ'],
  ['ٱلْحَفِيظُ', 'Al-Hafiz', 'The Preserver', 'حفاظت کرنے والا', 'हिफ़ाज़त करने वाला', '11:57:21', 'حَفِيظٌ'],
  ['ٱلْمُقِيتُ', 'Al-Muqit', 'The Sustainer', 'سب کو روزی اور قوت دینے والا', 'सब को रोज़ी और क़ुव्वत देने वाला', '4:85:22', 'مُّقِيتًا'],
  ['ٱلْحَسِيبُ', 'Al-Hasib', 'The Reckoner', 'حساب لینے والا', 'हिसाब लेने वाला', '4:6:37', 'حَسِيبًا'],
  ['ٱلْجَلِيلُ', 'Al-Jalil', 'The Majestic', 'بزرگی والا', 'बुज़ुर्गी वाला'],
  ['ٱلْكَرِيمُ', 'Al-Karim', 'The Most Generous', 'بہت کرم کرنے والا', 'बहुत करम करने वाला', '82:6:6', 'ٱلْكَرِيمِ'],
  ['ٱلرَّقِيبُ', 'Ar-Raqib', 'The Watchful', 'ہر چیز پر نظر رکھنے والا', 'हर चीज़ पर नज़र रखने वाला', '5:117:23', 'ٱلرَّقِيبَ'],
  ['ٱلْمُجِيبُ', 'Al-Mujib', 'The One who answers', 'دعا قبول کرنے والا', 'दुआ क़बूल करने वाला', '11:61:27', 'مُّجِيبٌ'],
  ['ٱلْوَاسِعُ', 'Al-Wasi', 'The All-Encompassing', 'وسعت والا', 'वुसअत वाला', '2:247:42', 'وَٰسِعٌ'],
  ['ٱلْحَكِيمُ', 'Al-Hakim', 'The All-Wise', 'حکمت والا', 'हिकमत वाला', '59:24:17', 'ٱلْحَكِيمُ'],
  ['ٱلْوَدُودُ', 'Al-Wadud', 'The Most Loving', 'بہت محبت کرنے والا', 'बहुत मोहब्बत करने वाला', '85:14:3', 'ٱلْوَدُودُ'],
  ['ٱلْمَجِيدُ', 'Al-Majid', 'The Most Glorious', 'بڑی شان والا', 'बड़ी शान वाला', '85:15:3', 'ٱلْمَجِيدُ'],
  ['ٱلْبَاعِثُ', 'Al-Ba’ith', 'The One who raises the dead', 'مُردوں کو اٹھانے والا', 'मुर्दों को उठाने वाला'],
  ['ٱلشَّهِيدُ', 'Ash-Shahid', 'The Witness', 'ہر چیز پر گواہ', 'हर चीज़ पर गवाह', '22:17:22', 'شَهِيدٌ'],
  ['ٱلْحَقُّ', 'Al-Haqq', 'The Truth', 'سچا، برحق', 'सच्चा, बरहक़', '22:62:5', 'ٱلْحَقُّ'],
  ['ٱلْوَكِيلُ', 'Al-Wakil', 'The Trustee', 'کام بنانے والا', 'काम बनाने वाला', '3:173:17', 'ٱلْوَكِيلُ'],
  ['ٱلْقَوِيُّ', 'Al-Qawi', 'The Most Strong', 'بڑی طاقت والا', 'बड़ी ताक़त वाला', '42:19:8', 'ٱلْقَوِىُّ'],
  ['ٱلْمَتِينُ', 'Al-Matin', 'The Firm', 'مضبوط', 'मज़बूत', '51:58:7', 'ٱلْمَتِينُ'],
  ['ٱلْوَلِيُّ', 'Al-Waliyy', 'The Protecting Friend', 'دوست اور مددگار', 'दोस्त और मददगार', '42:9:8', 'ٱلْوَلِىُّ'],
  ['ٱلْحَمِيدُ', 'Al-Hamid', 'The Praiseworthy', 'تعریف کے لائق', 'तारीफ़ के लायक़', '35:15:10', 'ٱلْحَمِيدُ'],
  ['ٱلْمُحْصِي', 'Al-Muhsi', 'The One who counts all things', 'ہر چیز کو شمار میں رکھنے والا', 'हर चीज़ को शुमार में रखने वाला'],
  ['ٱلْمُبْدِئُ', 'Al-Mubdi', 'The Originator', 'پہلی بار پیدا کرنے والا', 'पहली बार पैदा करने वाला'],
  ['ٱلْمُعِيدُ', 'Al-Mu’id', 'The Restorer', 'دوبارہ پیدا کرنے والا', 'दोबारा पैदा करने वाला'],
  ['ٱلْمُحْيِي', 'Al-Muhyi', 'The Giver of Life', 'زندگی دینے والا', 'ज़िंदगी देने वाला', '30:50:13', 'لَمُحْىِ'],
  ['ٱلْمُمِيتُ', 'Al-Mumit', 'The Giver of Death', 'موت دینے والا', 'मौत देने वाला'],
  ['ٱلْحَيُّ', 'Al-Hayy', 'The Ever-Living', 'ہمیشہ زندہ رہنے والا', 'हमेशा ज़िंदा रहने वाला', '2:255:6', 'ٱلْحَىُّ'],
  ['ٱلْقَيُّومُ', 'Al-Qayyum', 'The Sustainer of all that exists', 'سب کو قائم رکھنے والا', 'सब को क़ायम रखने वाला', '2:255:7', 'ٱلْقَيُّومُ ۚ'],
  ['ٱلْوَاجِدُ', 'Al-Wajid', 'The One who lacks nothing', 'ہر چیز کو پانے والا', 'हर चीज़ को पाने वाला'],
  ['ٱلْمَاجِدُ', 'Al-Maajid', 'The Noble', 'بزرگی اور شرف والا', 'बुज़ुर्गी और शरफ़ वाला'],
  ['ٱلْوَاحِدُ', 'Al-Wahid', 'The One', 'اکیلا', 'अकेला', '13:16:44', 'ٱلْوَٰحِدُ'],
  ['ٱلْأَحَدُ', 'Al-Ahad', 'The Unique', 'یکتا', 'यकता', '112:1:4', 'أَحَدٌ'],
  ['ٱلصَّمَدُ', 'As-Samad', 'The One all depend on', 'بے نیاز، سب جس کے محتاج ہیں', 'बेनियाज़, सब जिसके मोहताज हैं', '112:2:2', 'ٱلصَّمَدُ'],
  ['ٱلْقَادِرُ', 'Al-Qadir', 'The All-Able', 'قدرت والا', 'क़ुदरत वाला', '6:65:3', 'ٱلْقَادِرُ'],
  ['ٱلْمُقْتَدِرُ', 'Al-Muqtadir', 'The Perfect in Power', 'پوری قدرت والا', 'पूरी क़ुदरत वाला', '54:55:6', 'مُّقْتَدِرٍۭ'],
  ['ٱلْمُقَدِّمُ', 'Al-Muqaddim', 'The One who brings forward', 'آگے کرنے والا', 'आगे करने वाला'],
  ['ٱلْمُؤَخِّرُ', 'Al-Mu’akhkhir', 'The One who puts back', 'پیچھے کرنے والا', 'पीछे करने वाला'],
  ['ٱلْأَوَّلُ', 'Al-Awwal', 'The First', 'سب سے پہلا', 'सब से पहला', '57:3:2', 'ٱلْأَوَّلُ'],
  ['ٱلْآخِرُ', 'Al-Akhir', 'The Last', 'سب کے بعد رہنے والا', 'सब के बाद रहने वाला', '57:3:3', 'وَٱلْـَٔاخِرُ'],
  ['ٱلظَّاهِرُ', 'Az-Zahir', 'The Manifest, above all', 'ظاہر، سب سے اوپر', 'ज़ाहिर, सब से ऊपर', '57:3:4', 'وَٱلظَّـٰهِرُ'],
  ['ٱلْبَاطِنُ', 'Al-Batin', 'The Hidden', 'پوشیدہ', 'पोशीदा (छुपा हुआ)', '57:3:5', 'وَٱلْبَاطِنُ ۖ'],
  ['ٱلْوَالِي', 'Al-Waali', 'The Governor', 'سب کا کارساز اور حاکم', 'सब का कारसाज़ और हाकिम', '13:11:35', 'وَالٍ'],
  ['ٱلْمُتَعَالِي', 'Al-Muta’ali', 'The Most Exalted', 'بہت بلند و برتر', 'बहुत बुलंद और बरतर', '13:9:5', 'ٱلْمُتَعَالِ'],
  ['ٱلْبَرُّ', 'Al-Barr', 'The Source of Goodness', 'بڑا احسان کرنے والا', 'बड़ा एहसान करने वाला', '52:28:8', 'ٱلْبَرُّ'],
  ['ٱلتَّوَّابُ', 'At-Tawwab', 'The Accepter of Repentance', 'توبہ قبول کرنے والا', 'तौबा क़बूल करने वाला', '2:37:10', 'ٱلتَّوَّابُ'],
  ['ٱلْمُنْتَقِمُ', 'Al-Muntaqim', 'The One who punishes wrongdoers', 'بدلہ لینے والا', 'बदला लेने वाला'],
  ['ٱلْعَفُوُّ', 'Al-Afuww', 'The Pardoner', 'بہت معاف کرنے والا', 'बहुत माफ़ करने वाला', '4:149:13', 'عَفُوًّا'],
  ['ٱلرَّءُوفُ', 'Ar-Ra’uf', 'The Most Kind', 'بڑی شفقت والا', 'बड़ी शफ़क़त वाला', '59:10:22', 'رَءُوفٌ'],
  ['مَالِكُ ٱلْمُلْكِ', 'Malik al-Mulk', 'The Owner of all Sovereignty', 'بادشاہی کا مالک', 'बादशाही का मालिक', '3:26:3-4', 'مَـٰلِكَ ٱلْمُلْكِ'],
  ['ذُو ٱلْجَلَالِ وَٱلْإِكْرَامِ', 'Dhul-Jalali wal-Ikram', 'The Lord of Majesty and Honour', 'عظمت اور عزت والا', 'अज़मत और इज़्ज़त वाला', '55:27:4-6', 'ذُو ٱلْجَلَـٰلِ وَٱلْإِكْرَامِ'],
  ['ٱلْمُقْسِطُ', 'Al-Muqsit', 'The Equitable', 'انصاف کرنے والا', 'इंसाफ़ करने वाला'],
  ['ٱلْجَامِعُ', 'Al-Jami', 'The Gatherer', 'سب کو جمع کرنے والا', 'सब को जमा करने वाला', '3:9:3', 'جَامِعُ'],
  ['ٱلْغَنِيُّ', 'Al-Ghani', 'The Self-Sufficient', 'بے نیاز', 'बेनियाज़', '35:15:9', 'ٱلْغَنِىُّ'],
  ['ٱلْمُغْنِي', 'Al-Mughni', 'The Enricher', 'غنی کرنے والا', 'ग़नी (मालदार) करने वाला'],
  ['ٱلْمَانِعُ', 'Al-Mani', 'The Preventer', 'روک دینے والا', 'रोक देने वाला'],
  ['ٱلضَّارُّ', 'Ad-Darr', 'The One who can bring harm', 'نقصان پہنچانے پر قادر', 'नुक़सान पहुँचाने पर क़ादिर'],
  ['ٱلنَّافِعُ', 'An-Nafi', 'The One who brings benefit', 'نفع پہنچانے والا', 'नफ़ा पहुँचाने वाला'],
  ['ٱلنُّورُ', 'An-Nur', 'The Light', 'نور', 'नूर', '24:35:2', 'نُورُ'],
  ['ٱلْهَادِي', 'Al-Hadi', 'The Guide', 'ہدایت دینے والا', 'हिदायत देने वाला', '25:31:10', 'هَادِيًا'],
  ['ٱلْبَدِيعُ', 'Al-Badi', 'The Originator without a model', 'بے مثال پیدا کرنے والا', 'बेमिसाल पैदा करने वाला', '2:117:1', 'بَدِيعُ'],
  ['ٱلْبَاقِي', 'Al-Baqi', 'The Everlasting', 'ہمیشہ باقی رہنے والا', 'हमेशा बाक़ी रहने वाला'],
  ['ٱلْوَارِثُ', 'Al-Warith', 'The Inheritor of all', 'سب کا وارث', 'सब का वारिस'],
  ['ٱلرَّشِيدُ', 'Ar-Rashid', 'The Guide to the right way', 'سیدھی راہ دکھانے والا', 'सीधी राह दिखाने वाला'],
  ['ٱلصَّبُورُ', 'As-Sabur', 'The Most Patient', 'بڑا صبر والا', 'बड़ा सब्र वाला'],
];

const pad = (n) => String(n).padStart(3, '0');

/* The sounds of the words of a name: '55:27:4-6' has three. */
export function soundsOf(place) {
  const [surah, verse, words] = place.split(':');
  const [first, last = first] = words.split('-').map(Number);
  return Array.from({ length: last - first + 1 }, (_, i) => `https://audio.qurancdn.com/wbw/${pad(surah)}_${pad(verse)}_${pad(first + i)}.mp3`);
}

export const nasheedButton = '<button class="primary" data-nasheed>Play the nasheed</button>';
const COLUMN = { en: 2, ur: 3, hi: 4 };

function nameHtml(name, i, lang, esc) {
  const [arabic, roman, , , , place, words] = name;
  const [surah, verse] = place?.split(':') ?? [];
  return `
    <li class="name">
      <span class="no">${i + 1}</span>
      <p class="ar" lang="ar">${esc(arabic)}</p>
      <h3>${esc(roman)}</h3>
      <p lang="${lang}">${esc(name[COLUMN[lang]])}</p>
      ${place ? `<p class="heard"><button class="plain" data-say="${soundsOf(place).join(' ')}" aria-label="Listen to ${esc(roman)}">Listen</button>
        <a href="#/${surah}/${verse}" aria-label="${esc(roman)} in verse ${surah}:${verse}"><span class="ar" lang="ar">${esc(words)}</span> ${surah}:${verse}</a></p>` : ''}
    </li>`;
}

export function namesHtml(lang, esc) {
  return `
    <h1>Names of Allah <span class="ar" lang="ar">ٱلْأَسْمَاءُ ٱلْحُسْنَىٰ</span></h1>
    <p class="note">The Prophet ﷺ said that Allah has ninety-nine names, and whoever memorizes them will enter Paradise. <a href="https://sunnah.com/bukhari:7392" target="_blank" rel="noopener">Sahih al-Bukhari 7392</a></p>
    <section class="nasheed">
      <h2>Listen to all the names</h2>
      <p class="note">Sung by the Mohammed ur Rasoolullah Group, on the YouTube channel of the Imam Hasan Centre. 3 minutes 34 seconds.</p>
      <div id="nasheed">${nasheedButton}</div>
      <p class="note">It plays from YouTube, which can then see your internet address. <a href="https://www.youtube.com/watch?v=${NASHEED}" target="_blank" rel="noopener">Open it on YouTube</a></p>
    </section>
    <h2>The names and their meanings</h2>
    <p class="note">Listen plays the name as it is read in the Quran. The word beside it shows the form it has in that verse.</p>
    <ol class="names">${NAMES.map((name, i) => nameHtml(name, i, lang, esc)).join('')}</ol>
    <h2>About this list</h2>
    <ul class="about-sources">
      <li>The hadith in Bukhari and Muslim gives the number, not the names. This well-known list comes from a narration in Jami at-Tirmidhi (3507). Many scholars say the list in it was collected by a narrator and is not the Prophet’s ﷺ own words, so other lists differ a little. The nasheed may differ too.</li>
      <li>Names without a Listen button are not in the Quran in that form as a name of Allah. Many of them come from what the Quran or hadith says Allah does.</li>
      <li>The meanings are short and were written for this app. No scholar has reviewed them yet, so ask a teacher to explain a name fully.</li>
    </ul>`;
}

export const nasheedHtml = `<iframe src="https://www.youtube-nocookie.com/embed/${NASHEED}?autoplay=1&rel=0&playsinline=1" title="99 names of Allah, Mohammed ur Rasoolullah Group" allow="autoplay; encrypted-media; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
