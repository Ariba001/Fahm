/* The Learn page: level check, daily lesson and progress. */

import { letterName, letterTip, mountReciter, onCarrier } from './recite.js';
import { calendar, streaks } from './streak.js';

const GOALS = [10, 20, 40]; // questions a day

const TEXT = {
  en: {
    stepBack: 'Go back', changeAnswer: 'Change my answer', finishNow: 'Finish lesson', early: 'You finished early. The rest will come in another lesson.',
    loading: 'Loading…', previous: 'Previous question', goBack: 'Back', levelSet: 'Your level is set', readsYes: 'You can read Arabic, so lessons show only the Arabic words, without their pronunciation in English letters.', readsNo: 'Lessons will show how each word is pronounced, in English letters.', paceIs: (n) => `About ${n} new words in each lesson. This changes with your results.`,
    levelTitle: 'Level and reset', levelAgain: 'Find my level again', levelKeeps: 'Finding your level again keeps your words and your streak. An unfinished lesson starts again.', reset: 'Reset my progress', resetSure: 'Delete all your progress: words, verses, streak and calendar? This cannot be undone.',
    streak: (n) => `${n}-day streak`, noStreak: 'Start your streak today', keepStreak: 'Study today to keep your streak.', startStreak: 'One answered question is enough to begin.', counted: 'Today is counted. Come back tomorrow.', best: 'Longest streak', dayCount: (n) => (n === 1 ? '1 day' : `${n} days`),
    goal: 'Daily goal', questions: 'questions', answeredToday: (n, goal) => `${n} of ${goal} questions today`, goalMet: (n) => `Goal reached: ${n} questions today`, lastWeeks: 'Your last five weeks', less: 'Less', more: 'More', studiedDay: 'studied', restDay: 'not studied',
    shared: 'Everything you learn counts everywhere. You can switch at any time and carry on where you stopped.', byCourse: 'Course', byJuz: 'By juz', byDua: 'By dua', chooseJuz: 'Choose a juz', chooseDua: 'Choose a dua', startedTag: 'started', learnedTag: 'learned', finishedJuz: 'You have learned every verse of this juz. Choose another one.', finishedDua: 'You have learned every dua here. Choose any of them to practise it again.', listenDua: 'Read the words slowly', wordsDua: 'Words in this dua', skipVerseDua: 'Skip this dua', tarjumaDua: 'Say the meaning of this dua in your own words', startedList: 'More of these next time', now: 'Learning now', from: 'from', juz: 'Juz',
    title: 'Learn the Quran with its meaning',
    intro: 'Short daily lessons. You start with Al-Fatihah and the last ten surahs, learn each word, then build the meaning of the verse yourself.',
    check: 'Find my level', checkNote: 'About 3 minutes. If you are not sure, say so.', beginner: 'I am a complete beginner',
    start: 'Start today’s lesson', resume: 'Continue your lesson', another: 'Take another lesson', review: 'Review words',
    known: 'words known', coverage: 'of the Quran’s text is made of these words', days: 'days studied', due: 'words to review today',
    next: 'Next verse', nextReview: 'Next review', finished: 'You have finished every verse in this course. Your words will keep coming back for review.',
    nothing: 'Nothing to review right now. Come back on the next review day.',
    surahs: 'Your surahs', weak: 'Words to work on', recite: 'Now recite this verse', sounds: 'Sounds to work on', heardAs: 'heard as', mixed: 'Words you mix up', of: 'of',
    letter: 'Which letter is this?', read: 'How is this word read?', word: 'What does this word mean?',
    meaning: 'What does this word mean?', recall: 'Which word means this?', gap: 'Which word is missing?',
    order: 'Put the meanings in the order of the Arabic words', listen: 'Listen, and follow the words', words: 'Words in this verse', seen: 'Seen before', skip: 'Skip', skipVerse: 'Skip this verse', skipped: 'Skipped verses', learnIt: 'Study it next',
    common: 'Well-known verses', write: 'Write the meaning here', checkIt: 'Check my meaning', checking: 'Checking…', good: 'You have the meaning of this verse', notYet: 'Not quite the meaning yet', missing: 'You left out', different: 'This means something else', checkNote2: 'An AI service (Groq) compares your words with the translation. It can be wrong.', checkFailed: 'This could not be checked now. Compare it with the translation yourself.',
    local: 'Your progress is saved only in this browser. Clearing the browser’s data deletes it.', backup: 'Save my progress to a file', restore: 'Open a progress file', replace: 'This replaces the progress in this browser. Continue?', badFile: 'This is not a progress file from this site.', unreviewed: 'A teacher has not reviewed the word meanings yet.',
    tarjuma: 'Say the meaning of this verse in your own words', reveal: 'Show the translation', understood: 'I had the meaning', unsure: 'Not yet, show me again later',
    dontKnow: 'I don’t know', go: 'Continue', right: 'Correct', wrong: 'Not quite', answer: 'The answer', yours: 'You chose', again: 'Once more',
    hear: 'Hear it', clear: 'Clear', submit: 'Check', uses: (n) => `Used ${n} times in the Quran`, stop: 'Stop for now', saved: 'Your place is saved.',
    done: 'Lesson complete', score: (r, a) => `${r} of ${a} right the first time`, learned: 'Verses understood', repeat: 'We will study these again', missed: 'These words will come back tomorrow',
    back: 'See my progress', failed: 'This could not be loaded. Check that the server is running.', retry: 'Try again', credit: 'Translation',
  },
  ur: {
    stepBack: 'واپس جائیں', changeAnswer: 'میرا جواب بدلیں', finishNow: 'سبق ختم کریں', early: 'آپ نے سبق جلدی ختم کر دیا۔ باقی کسی اگلے سبق میں آئے گا۔',
    loading: 'لوڈ ہو رہا ہے…', previous: 'پچھلا سوال', goBack: 'واپس', levelSet: 'آپ کی سطح طے ہو گئی', readsYes: 'آپ عربی پڑھ سکتے ہیں، اس لیے سبق میں صرف عربی الفاظ ہوں گے، انگریزی حروف میں تلفظ نہیں ہوگا۔', readsNo: 'سبق میں ہر لفظ کا تلفظ انگریزی حروف میں بھی دکھایا جائے گا۔', paceIs: (n) => `ہر سبق میں تقریباً ${n} نئے الفاظ۔ یہ آپ کے نتائج کے ساتھ بدلتا رہے گا۔`,
    levelTitle: 'سطح اور ری سیٹ', levelAgain: 'میری سطح دوبارہ معلوم کریں', levelKeeps: 'سطح دوبارہ معلوم کرنے سے آپ کے الفاظ اور سلسلہ محفوظ رہتے ہیں۔ نامکمل سبق دوبارہ شروع ہوگا۔', reset: 'میری پیش رفت ری سیٹ کریں', resetSure: 'کیا آپ کی ساری پیش رفت مٹا دی جائے: الفاظ، آیات، سلسلہ اور کیلنڈر؟ یہ واپس نہیں آ سکتی۔',
    streak: (n) => `لگاتار ${n} دن`, noStreak: 'آج سے اپنا سلسلہ شروع کریں', keepStreak: 'سلسلہ برقرار رکھنے کے لیے آج پڑھیں۔', startStreak: 'شروع کرنے کے لیے ایک سوال کا جواب کافی ہے۔', counted: 'آج کا دن شمار ہو گیا۔ کل پھر آئیں۔', best: 'سب سے لمبا سلسلہ', dayCount: (n) => `${n} دن`,
    goal: 'روزانہ کا ہدف', questions: 'سوالات', answeredToday: (n, goal) => `آج ${goal} میں سے ${n} سوالات`, goalMet: (n) => `ہدف پورا ہوا: آج ${n} سوالات`, lastWeeks: 'آپ کے پچھلے پانچ ہفتے', less: 'کم', more: 'زیادہ', studiedDay: 'پڑھائی کی', restDay: 'پڑھائی نہیں کی',
    shared: 'آپ جو کچھ سیکھتے ہیں وہ ہر جگہ شمار ہوتا ہے۔ جب چاہیں بدلیں اور وہیں سے جاری رکھیں جہاں رکے تھے۔', byCourse: 'کورس', byJuz: 'پارے سے', byDua: 'دعا سے', chooseJuz: 'پارہ چنیں', chooseDua: 'دعا چنیں', startedTag: 'جاری', learnedTag: 'یاد ہے', finishedJuz: 'آپ نے اس پارے کی تمام آیات سیکھ لی ہیں۔ کوئی اور پارہ چنیں۔', finishedDua: 'آپ نے یہاں کی تمام دعائیں سیکھ لی ہیں۔ دوبارہ مشق کے لیے کوئی بھی چنیں۔', listenDua: 'الفاظ آہستہ آہستہ پڑھیں', wordsDua: 'اس دعا کے الفاظ', skipVerseDua: 'یہ دعا چھوڑیں', tarjumaDua: 'اس دعا کا مطلب اپنے الفاظ میں بیان کریں', startedList: 'ان کا باقی حصہ اگلی بار', now: 'ابھی سیکھ رہے ہیں', from: 'شروع', juz: 'پارہ',
    title: 'قرآن ترجمے کے ساتھ سیکھیں',
    intro: 'روزانہ کے چھوٹے سبق۔ آپ سورۃ الفاتحہ اور آخری دس سورتوں سے شروع کریں گے، ہر لفظ سیکھیں گے، پھر آیت کا مطلب خود بنائیں گے۔',
    check: 'میری سطح معلوم کریں', checkNote: 'تقریباً 3 منٹ۔ اگر یقین نہ ہو تو بتا دیں۔', beginner: 'میں بالکل شروع سے سیکھنا چاہتا/چاہتی ہوں',
    start: 'آج کا سبق شروع کریں', resume: 'اپنا سبق جاری رکھیں', another: 'ایک اور سبق لیں', review: 'الفاظ دہرائیں',
    known: 'الفاظ یاد ہیں', coverage: 'قرآن کا متن انہی الفاظ سے بنا ہے', days: 'دن پڑھائی کی', due: 'الفاظ آج دہرانے ہیں',
    next: 'اگلی آیت', nextReview: 'اگلی دہرائی', finished: 'آپ نے اس کورس کی تمام آیات مکمل کر لی ہیں۔ الفاظ دہرائی کے لیے آتے رہیں گے۔',
    nothing: 'ابھی دہرانے کے لیے کچھ نہیں۔ اگلی دہرائی کے دن واپس آئیں۔',
    surahs: 'آپ کی سورتیں', weak: 'ان الفاظ پر محنت کریں', recite: 'اب یہ آیت پڑھیں', sounds: 'ان آوازوں پر محنت کریں', heardAs: 'سنائی دی', mixed: 'جن الفاظ میں آپ الجھتے ہیں', of: 'از',
    letter: 'یہ کون سا حرف ہے؟', read: 'یہ لفظ کیسے پڑھا جائے گا؟', word: 'اس لفظ کا کیا مطلب ہے؟',
    meaning: 'اس لفظ کا کیا مطلب ہے؟', recall: 'کس لفظ کا یہ مطلب ہے؟', gap: 'کون سا لفظ غائب ہے؟',
    order: 'معانی کو عربی الفاظ کی ترتیب میں لگائیں', listen: 'سنیں اور الفاظ پر نظر رکھیں', words: 'اس آیت کے الفاظ', seen: 'پہلے دیکھا ہے', skip: 'چھوڑیں', skipVerse: 'یہ آیت چھوڑیں', skipped: 'چھوڑی ہوئی آیات', learnIt: 'اگلے سبق میں پڑھیں',
    common: 'مشہور آیات', write: 'مطلب یہاں لکھیں', checkIt: 'میرا مطلب جانچیں', checking: 'جانچا جا رہا ہے…', good: 'آپ نے آیت کا مطلب سمجھ لیا', notYet: 'ابھی مطلب پورا درست نہیں', missing: 'یہ رہ گیا', different: 'اس کا مطلب کچھ اور ہے', checkNote2: 'ایک اے آئی سروس (Groq) آپ کے الفاظ کا ترجمے سے موازنہ کرتی ہے۔ اس سے غلطی ہو سکتی ہے۔', checkFailed: 'ابھی جانچ نہیں ہو سکی۔ خود ترجمے سے موازنہ کریں۔',
    local: 'آپ کی پیش رفت صرف اسی براؤزر میں محفوظ ہے۔ براؤزر کا ڈیٹا صاف کرنے سے یہ مٹ جائے گی۔', backup: 'میری پیش رفت فائل میں محفوظ کریں', restore: 'پیش رفت کی فائل کھولیں', replace: 'اس سے اس براؤزر کی موجودہ پیش رفت بدل جائے گی۔ جاری رکھیں؟', badFile: 'یہ اس سائٹ کی پیش رفت فائل نہیں ہے۔', unreviewed: 'الفاظ کے معانی ابھی کسی استاد نے نہیں جانچے۔',
    tarjuma: 'اس آیت کا مطلب اپنے الفاظ میں بیان کریں', reveal: 'ترجمہ دکھائیں', understood: 'مجھے مطلب آ گیا', unsure: 'ابھی نہیں، بعد میں دوبارہ دکھائیں',
    dontKnow: 'مجھے نہیں معلوم', go: 'آگے بڑھیں', right: 'درست', wrong: 'درست نہیں', answer: 'صحیح جواب', yours: 'آپ کا جواب', again: 'ایک بار پھر',
    hear: 'سنیں', clear: 'صاف کریں', submit: 'جانچیں', uses: (n) => `قرآن میں ${n} بار آیا ہے`, stop: 'ابھی رکیں', saved: 'آپ کی جگہ محفوظ ہے۔',
    done: 'سبق مکمل ہوا', score: (r, a) => `${a} میں سے ${r} پہلی بار میں درست`, learned: 'سمجھی گئی آیات', repeat: 'یہ آیات دوبارہ پڑھیں گے', missed: 'یہ الفاظ کل دوبارہ آئیں گے',
    back: 'میری پیش رفت دیکھیں', failed: 'یہ لوڈ نہیں ہو سکا۔ دیکھیں کہ سرور چل رہا ہے۔', retry: 'دوبارہ کوشش کریں', credit: 'ترجمہ',
  },
  hi: {
    stepBack: 'पीछे जाएँ', changeAnswer: 'मेरा जवाब बदलें', finishNow: 'सबक़ ख़त्म करें', early: 'आपने सबक़ जल्दी ख़त्म कर दिया। बाक़ी किसी अगले सबक़ में आएगा।',
    loading: 'लोड हो रहा है…', previous: 'पिछला सवाल', goBack: 'वापस', levelSet: 'आपका स्तर तय हो गया', readsYes: 'आप अरबी पढ़ सकते हैं, इसलिए सबक़ में सिर्फ़ अरबी शब्द होंगे, अंग्रेज़ी अक्षरों में उच्चारण नहीं होगा।', readsNo: 'सबक़ में हर शब्द का उच्चारण अंग्रेज़ी अक्षरों में भी दिखाया जाएगा।', paceIs: (n) => `हर सबक़ में क़रीब ${n} नए शब्द। यह आपके नतीजों के साथ बदलता रहेगा।`,
    levelTitle: 'स्तर और रीसेट', levelAgain: 'मेरा स्तर फिर से जाँचें', levelKeeps: 'स्तर फिर से जाँचने पर आपके शब्द और सिलसिला सुरक्षित रहते हैं। अधूरा सबक़ फिर से शुरू होगा।', reset: 'मेरी प्रगति रीसेट करें', resetSure: 'क्या आपकी सारी प्रगति मिटा दी जाए: शब्द, आयतें, सिलसिला और कैलेंडर? यह वापस नहीं आ सकती।',
    streak: (n) => `लगातार ${n} दिन`, noStreak: 'आज से अपना सिलसिला शुरू करें', keepStreak: 'सिलसिला बनाए रखने के लिए आज पढ़ें।', startStreak: 'शुरू करने के लिए एक सवाल का जवाब काफ़ी है।', counted: 'आज का दिन गिन लिया गया। कल फिर आएँ।', best: 'सबसे लंबा सिलसिला', dayCount: (n) => `${n} दिन`,
    goal: 'रोज़ का लक्ष्य', questions: 'सवाल', answeredToday: (n, goal) => `आज ${goal} में से ${n} सवाल`, goalMet: (n) => `लक्ष्य पूरा हुआ: आज ${n} सवाल`, lastWeeks: 'आपके पिछले पाँच हफ़्ते', less: 'कम', more: 'ज़्यादा', studiedDay: 'पढ़ाई की', restDay: 'पढ़ाई नहीं की',
    shared: 'आप जो कुछ सीखते हैं वह हर जगह गिना जाता है। जब चाहें बदलें और वहीं से जारी रखें जहाँ रुके थे।', byCourse: 'कोर्स', byJuz: 'पारे से', byDua: 'दुआ से', chooseJuz: 'पारा चुनें', chooseDua: 'दुआ चुनें', startedTag: 'जारी', learnedTag: 'याद है', finishedJuz: 'आपने इस पारे की सभी आयतें सीख ली हैं। कोई और पारा चुनें।', finishedDua: 'आपने यहाँ की सभी दुआएँ सीख ली हैं। दोबारा अभ्यास के लिए कोई भी चुनें।', listenDua: 'शब्द धीरे-धीरे पढ़ें', wordsDua: 'इस दुआ के शब्द', skipVerseDua: 'यह दुआ छोड़ें', tarjumaDua: 'इस दुआ का मतलब अपने शब्दों में बताएँ', startedList: 'इनका बाक़ी हिस्सा अगली बार', now: 'अभी सीख रहे हैं', from: 'शुरू', juz: 'पारा',
    title: 'क़ुरआन तर्जुमे के साथ सीखें',
    intro: 'रोज़ के छोटे सबक़। आप सूरह अल-फ़ातिहा और आख़िरी दस सूरतों से शुरू करेंगे, हर शब्द सीखेंगे, फिर आयत का मतलब ख़ुद बनाएँगे।',
    check: 'मेरा स्तर जाँचें', checkNote: 'क़रीब 3 मिनट। अगर यक़ीन न हो तो बता दें।', beginner: 'मैं बिल्कुल शुरू से सीखना चाहता/चाहती हूँ',
    start: 'आज का सबक़ शुरू करें', resume: 'अपना सबक़ जारी रखें', another: 'एक और सबक़ लें', review: 'शब्द दोहराएँ',
    known: 'शब्द याद हैं', coverage: 'क़ुरआन का पाठ इन्हीं शब्दों से बना है', days: 'दिन पढ़ाई की', due: 'शब्द आज दोहराने हैं',
    next: 'अगली आयत', nextReview: 'अगला दोहराव', finished: 'आपने इस कोर्स की सभी आयतें पूरी कर ली हैं। शब्द दोहराने के लिए आते रहेंगे।',
    nothing: 'अभी दोहराने के लिए कुछ नहीं है। अगले दोहराव के दिन वापस आएँ।',
    surahs: 'आपकी सूरतें', weak: 'इन शब्दों पर मेहनत करें', recite: 'अब यह आयत पढ़ें', sounds: 'इन आवाज़ों पर मेहनत करें', heardAs: 'सुनाई दी', mixed: 'जिन शब्दों में आप उलझते हैं', of: 'में से',
    letter: 'यह कौन सा अक्षर है?', read: 'यह शब्द कैसे पढ़ा जाएगा?', word: 'इस शब्द का क्या मतलब है?',
    meaning: 'इस शब्द का क्या मतलब है?', recall: 'किस शब्द का यह मतलब है?', gap: 'कौन सा शब्द ग़ायब है?',
    order: 'मतलब को अरबी शब्दों के क्रम में लगाएँ', listen: 'सुनें और शब्दों पर नज़र रखें', words: 'इस आयत के शब्द', seen: 'पहले देखा है', skip: 'छोड़ें', skipVerse: 'यह आयत छोड़ें', skipped: 'छोड़ी हुई आयतें', learnIt: 'अगले सबक़ में पढ़ें',
    common: 'मशहूर आयतें', write: 'मतलब यहाँ लिखें', checkIt: 'मेरा मतलब जाँचें', checking: 'जाँच हो रही है…', good: 'आपने आयत का मतलब समझ लिया', notYet: 'अभी मतलब पूरा सही नहीं', missing: 'यह रह गया', different: 'इसका मतलब कुछ और है', checkNote2: 'एक एआई सेवा (Groq) आपके शब्दों की तर्जुमे से तुलना करती है। इससे ग़लती हो सकती है।', checkFailed: 'अभी जाँच नहीं हो सकी। ख़ुद तर्जुमे से तुलना करें।',
    local: 'आपकी प्रगति सिर्फ़ इसी ब्राउज़र में सेव है। ब्राउज़र का डेटा साफ़ करने से यह मिट जाएगी।', backup: 'मेरी प्रगति फ़ाइल में सेव करें', restore: 'प्रगति की फ़ाइल खोलें', replace: 'इससे इस ब्राउज़र की मौजूदा प्रगति बदल जाएगी। जारी रखें?', badFile: 'यह इस साइट की प्रगति फ़ाइल नहीं है।', unreviewed: 'शब्दों के मतलब अभी किसी उस्ताद ने नहीं जाँचे।',
    tarjuma: 'इस आयत का मतलब अपने शब्दों में बताएँ', reveal: 'तर्जुमा दिखाएँ', understood: 'मुझे मतलब आ गया', unsure: 'अभी नहीं, बाद में फिर दिखाएँ',
    dontKnow: 'मुझे नहीं पता', go: 'आगे बढ़ें', right: 'सही', wrong: 'सही नहीं', answer: 'सही जवाब', yours: 'आपका जवाब', again: 'एक बार फिर',
    hear: 'सुनें', clear: 'साफ़ करें', submit: 'जाँचें', uses: (n) => `क़ुरआन में ${n} बार आया है`, stop: 'अभी रुकें', saved: 'आपकी जगह सुरक्षित है।',
    done: 'सबक़ पूरा हुआ', score: (r, a) => `${a} में से ${r} पहली बार में सही`, learned: 'समझी गई आयतें', repeat: 'ये आयतें दोबारा पढ़ेंगे', missed: 'ये शब्द कल फिर आएँगे',
    back: 'मेरी प्रगति देखें', failed: 'यह लोड नहीं हो सका। देखें कि सर्वर चल रहा है।', retry: 'फिर कोशिश करें', credit: 'तर्जुमा',
  },
};

export function createTutor({ page, get, esc, arabic, settings, save }) {
  const $ = (selector) => page.querySelector(selector);
  const sound = new Audio();
  let view = null; // the open lesson step, as the server sent it
  let check = null; // { questions, answers }
  let built = []; // positions picked in an ordering question
  let busy = false;
  let asked = 0; // goes up when the page moves on, so that a late level check is not shown
  let unmount = null; // the open recorder
  const t = () => TEXT[settings.lang];
  const ar = (parts, size = '') => `<span class="ar ${size}" lang="ar">${arabic(parts)}</span>`;
  const own = (text, tag = 'span', cls = '') => `<${tag} lang="${settings.lang}" class="${cls}">${esc(text)}</${tag}>`;
  const hear = (url) => (url ? `<button class="plain" data-hear="${esc(url)}">${esc(t().hear)}</button>` : '');
  const showsSay = () => !home?.learner?.reads;
  let home = null;
  let tab = null; // the list that is open: course, juz or dua

  async function send(path, body) {
    const response = await fetch(`${path}?lang=${settings.lang}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}),
    });
    if (!response.ok) throw Object.assign(new Error(path), { status: response.status });
    return response.json();
  }

  function paint(html) {
    unmount?.();
    unmount = null;
    page.innerHTML = `<div class="learn" lang="${settings.lang}">${html}</div>`;
    scrollTo(0, 0);
  }

  function failed() {
    paint(`<p>${esc(t().failed)}</p><button class="primary" data-do="home">${esc(t().retry)}</button>`);
  }

  /* Only one request at a time, so a double click cannot skip a step. */
  async function attempt(work) {
    if (busy) return;
    busy = true;
    const waiting = setTimeout(() => page.insertAdjacentHTML('beforeend', `<p class="waiting" role="status" lang="${settings.lang}">${esc(t().loading)}</p>`), 250);
    try { await work(); } catch (error) {
      if (error.status === 409) await openLesson().catch(failed); // answered in another tab
      else failed();
    } finally {
      busy = false;
      clearTimeout(waiting);
      $('.waiting')?.remove();
    }
  }

  /* ---------- Progress ---------- */

  async function showHome() {
    asked += 1;
    sound.pause();
    view = check = null;
    home = await get(`/api/tutor?lang=${settings.lang}`);
    paintHome();
  }

  function paintHome() {
    const s = t();
    tab ??= home.path.kind;
    if (!home.learner && !home.open_lesson) {
      return paint(`<h1>${esc(s.title)}</h1><p class="lead">${esc(s.intro)}</p>
        ${picker(s)}
        <button class="primary" data-do="check">${esc(s.check)}</button>
        <button class="plain" data-do="beginner">${esc(s.beginner)}</button>
        <p class="note">${esc(s.checkNote)}</p>${keep(s)}`);
    }
    const { kind, number } = home.path;
    const name = kind === 'juz' ? `${s.juz} ${number}` : kind === 'dua' ? home.duas.find((d) => d.id === number).title : s.byCourse;
    const finished = { course: s.finished, juz: s.finishedJuz, dua: s.finishedDua }[kind];
    const label = home.open_lesson ? s.resume : !home.next_verse ? s.review : home.studied_today ? s.another : s.start;
    const canStudy = home.open_lesson || home.next_verse || home.due;
    const date = home.next_review && new Date(`${home.next_review}T12:00`).toLocaleDateString(settings.lang, { day: 'numeric', month: 'long' });
    paint(`<h1>${esc(s.title)}</h1>
      <div class="today">
        ${kind === 'course' ? '' : `<p>${esc(s.now)}: <b dir="auto">${esc(name)}</b></p>`}
        ${kind === 'dua' && home.next_verse ? '' : home.next_verse ? `<p>${esc(s.next)}: <b dir="ltr">${esc(home.next_verse)}</b></p>` : `<p>${esc(finished)}</p>`}
        ${home.due ? `<p><b>${home.due}</b> ${esc(s.due)}</p>` : date ? `<p>${esc(s.nextReview)}: ${esc(date)}</p>` : ''}
        ${canStudy ? `<button class="primary" data-do="lesson">${esc(label)}</button>` : `<p>${esc(s.nothing)}</p>`}
      </div>
      ${tracker(s)}
      <dl class="numbers">
        <div><dd>${home.words.known}</dd><dt>${esc(s.known)}</dt></div>
        <div><dd dir="ltr">${home.coverage}%</dd><dt>${esc(s.coverage)}</dt></div>
        <div><dd>${home.days}</dd><dt>${esc(s.days)}</dt></div>
      </dl>
      ${picker(s)}
      ${tab !== 'course' ? '' : `<h2>${esc(s.surahs)}</h2>
      <ul class="course">${home.surahs.map((x) => `<li>${x.id ? `<a href="#/${x.id}">${esc(x.name)}</a>` : `<span>${esc(s.common)}</span>`}
        <progress max="${x.verses}" value="${x.passed}" aria-label="${esc(x.name ?? s.common)}"></progress><span dir="ltr">${x.passed}/${x.verses}</span></li>`).join('')}</ul>`}
      ${home.skipped.length ? `<h2>${esc(s.skipped)}</h2><ul class="skipped">${home.skipped.map((v) => `<li><span dir="ltr">${esc(v.label)}</span> <button class="plain" data-unskip="${v.surah}/${v.verse}">${esc(s.learnIt)}</button></li>`).join('')}</ul>` : ''}
      ${home.sounds.length ? `<h2>${esc(s.sounds)}</h2><ul class="wordlist">${home.sounds.map((x) => `<li><span class="ar mid" lang="ar">${esc(onCarrier(x.letter))}</span>
        <div><b>${esc(letterName(settings.lang, x.letter))}</b><small>${esc(letterTip(settings.lang, x.letter))}</small><small>${esc(s.heardAs)}: ${esc(letterName(settings.lang, x.heard))}</small></div><span dir="ltr">${x.right}/${x.times}</span></li>`).join('')}</ul>` : ''}
      ${home.weak.length ? `<h2>${esc(s.weak)}</h2>${wordList(home.weak)}` : ''}
      ${home.mixed_up.length ? `<h2>${esc(s.mixed)}</h2><ul class="pairs">${home.mixed_up.map((pair) => `<li>${pair.map((w) => `<div>${ar(w.parts, 'mid')}${own(w.meaning)}</div>`).join('')}</li>`).join('')}</ul>` : ''}
      <h2>${esc(s.levelTitle)}</h2>
      <p class="note">${esc(s.levelKeeps)}</p>
      <p class="level"><button class="plain" data-do="check">${esc(s.levelAgain)}</button> <button class="plain danger" data-do="reset">${esc(s.reset)}</button></p>
      ${keep(s)}`);
  }

  /* ---------- Daily tracker ---------- */

  const goalOf = () => (GOALS.includes(settings.goal) ? settings.goal : GOALS[1]);

  function streakHtml(s) {
    const { today, answers } = home;
    const { now, best } = streaks(answers, today);
    const count = answers[today] ?? 0;
    const goal = goalOf();
    return `<div class="streak ${today in answers ? 'lit' : ''}">
        <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M25 4c2 9 13 14 13 26a14 14 0 0 1-28 0c0-6 3-10 6-13 0 4 1 6 4 7 0-8 1-14 5-20z"/><path class="heart" d="M24 26c1 4 6 6 6 11a6 6 0 0 1-12 0c0-5 5-6 6-11z"/></svg>
        <div><b>${esc(now ? s.streak(now) : s.noStreak)}</b>
          <span>${esc(today in answers ? s.counted : now ? s.keepStreak : s.startStreak)}</span>
          ${best > now ? `<small>${esc(s.best)}: ${esc(s.dayCount(best))}</small>` : ''}</div></div>
      <div class="goal"><p>${esc(count >= goal ? s.goalMet(count) : s.answeredToday(count, goal))}</p>
        <progress class="${count >= goal ? 'met' : ''}" max="${goal}" value="${Math.min(count, goal)}" aria-label="${esc(s.goal)}"></progress></div>`;
  }

  function tracker(s) {
    const { today, answers } = home;
    const days = calendar(today, 5);
    const show = (day, options) => new Date(`${day}T12:00`).toLocaleDateString(settings.lang, options);
    const level = (day) => (!(day in answers) ? 0 : answers[day] < 10 ? 1 : answers[day] < 20 ? 2 : 3);
    const about = (day) => `${show(day, { day: 'numeric', month: 'long' })}: ${!(day in answers) ? s.restDay : answers[day] ? `${answers[day]} ${s.questions}` : s.studiedDay}`;
    return `<section class="tracker">${streakHtml(s)}
      <div class="goals"><span id="goal-name">${esc(s.goal)} (${esc(s.questions)})</span>
        <div class="segmented" role="group" aria-labelledby="goal-name">${GOALS.map((n) => `<button data-goal="${n}" aria-pressed="${n === goalOf()}">${n}</button>`).join('')}</div></div>
      <h2>${esc(s.lastWeeks)}</h2>
      <div class="weekdays" aria-hidden="true">${days.slice(0, 7).map((day) => `<span>${esc(show(day, { weekday: 'short' }))}</span>`).join('')}</div>
      <ol class="days">${days.map((day) => (day > today ? `<li class="later" aria-hidden="true">${+day.slice(8)}</li>`
    : `<li class="level-${level(day)}" ${day === today ? 'aria-current="date"' : ''} title="${esc(about(day))}"><span aria-hidden="true">${+day.slice(8)}</span><span class="spoken">${esc(about(day))}</span></li>`)).join('')}</ol>
      <p class="legend" aria-hidden="true">${esc(s.less)} ${[0, 1, 2, 3].map((n) => `<i class="level-${n}"></i>`).join('')} ${esc(s.more)}</p></section>`;
  }

  function setGoal(goal) {
    settings.goal = goal;
    save();
    const at = scrollY;
    paintHome();
    scrollTo(0, at);
    $(`[data-goal="${goal}"]`).focus({ preventScroll: true });
  }

  /* The course, a juz or a dua. The lists for a juz and a dua are here, and the course has its own list of surahs. */
  function picker(s) {
    const tabs = [['course', s.byCourse], ['juz', s.byJuz], ['dua', s.byDua]];
    const chosen = (kind, number) => (home.path.kind === kind && home.path.number === number ? 'aria-current="true"' : '');
    const tag = (x) => (x.passed === true ? `<small>✓ ${esc(s.learnedTag)}</small>` : x.open ? `<small>${esc(s.startedTag)}</small>` : '');
    const lists = {
      course: () => '',
      juz: () => `<h2>${esc(s.chooseJuz)}</h2><ul class="juz-list">${home.juz.map((x) => `<li><button data-path="juz:${x.number}" ${chosen('juz', x.number)}>
        <b>${esc(s.juz)} ${x.number}</b><span dir="ltr">${esc(x.from)}</span><progress max="${x.verses}" value="${x.passed}" aria-label="${x.passed} / ${x.verses}"></progress>
        <span class="count"><span dir="ltr">${x.passed}/${x.verses}</span>${tag(x)}</span></button></li>`).join('')}</ul>`,
      dua: () => `<h2>${esc(s.chooseDua)}</h2>${[...new Set(home.duas.map((d) => d.group))].map((group) => `<h3 dir="ltr" lang="en">${esc(group)}</h3>
        <ul class="dua-list">${home.duas.filter((d) => d.group === group).map((d) => `<li><button data-path="dua:${d.id}" ${chosen('dua', d.id)}><span dir="ltr" lang="en">${esc(d.title)}</span>${tag(d)}</button></li>`).join('')}</ul>`).join('')}`,
    };
    return `<div class="paths"><div class="segmented" role="group">${tabs.map(([kind, text]) => `<button data-tab="${kind}" aria-pressed="${tab === kind}">${esc(text)}</button>`).join('')}</div>
      <p class="note">${esc(s.shared)}</p>${lists[tab]()}</div>`;
  }

  async function choose(path) {
    const [kind, number] = path.split(':');
    home = await send('/api/tutor/path', number ? { kind, number: +number } : { kind });
    tab = kind;
    paintHome();
  }

  /* The course is chosen by its tab. The other tabs open a list to choose from. */
  async function openTab(kind) {
    if (kind === 'course' && home.path.kind !== 'course') return choose(kind);
    tab = kind;
    const at = scrollY;
    paintHome();
    scrollTo(0, at);
    $(`[data-tab=${kind}]`).focus({ preventScroll: true });
  }

  /* Without a server the progress is in this browser, so the learner can keep a copy. */
  const keep = (s) => (home.local ? `<div class="keep"><p class="note">${esc(s.local)} ${esc(s.unreviewed)}</p>
    ${home.learner ? `<button class="plain" data-do="backup">${esc(s.backup)}</button>` : ''} <button class="plain" data-do="restore">${esc(s.restore)}</button></div>` : '');

  async function backup() {
    const { text } = await get('/api/tutor/backup');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    link.download = `fahm-progress-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }

  function restore() {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
    input.addEventListener('change', async () => {
      const text = await input.files[0].text();
      if (home.learner && !confirm(t().replace)) return;
      try { await send('/api/tutor/backup', { text }); } catch { return alert(t().badFile); }
      attempt(showHome);
    });
    input.click();
  }

  const wordList = (words, uses = false) => `<ul class="wordlist">${words.map((w) => `<li>${ar(w.parts, 'mid')}
    <div>${own(w.meaning, 'b')}${w.seen ? ` <span class="tag">${esc(t().seen)}</span>` : ''}${showsSay() ? `<i dir="ltr">${esc(w.say)}</i>` : ''}${uses && w.uses ? `<small>${esc(t().uses(w.uses))}</small>` : ''}</div>${hear(w.audio)}</li>`).join('')}</ul>`;

  /* ---------- Level check ---------- */

  /* The words can take some seconds to load. Meanwhile the learner can still go back. */
  async function startCheck() {
    asked += 1;
    const mine = asked;
    paint(`<h1>${esc(t().check)}</h1><p class="lead" role="status">${esc(t().loading)}</p><button class="plain" data-do="home">${esc(t().goBack)}</button>`);
    try {
      const questions = await get(`/api/tutor/check?lang=${settings.lang}`);
      if (mine !== asked) return;
      check = { questions, answers: [] };
      showCheck();
    } catch { if (mine === asked) failed(); }
  }

  function previousCheck() {
    check.answers.pop();
    showCheck();
  }

  async function reset() {
    if (!confirm(t().resetSure)) return;
    await send('/api/tutor/reset');
    tab = null;
    await showHome();
  }

  function showCheck() {
    const q = check.questions[check.answers.length];
    paint(`${bar(check.answers.length, check.questions.length)}
      <h2 class="ask">${esc(t()[q.kind])}</h2>
      <p class="prompt">${q.letter ? `<span class="ar huge" lang="ar">${esc(q.letter)}</span>` : ar(q.parts, 'huge')}</p>
      <div class="options">${q.options.map((o) => `<button data-check="${esc(o.id)}" ${q.kind === 'word' ? '' : 'dir="ltr" lang="en"'}>${esc(o.text)}</button>`).join('')}</div>
      <button class="plain unsure" data-check="">${esc(t().dontKnow)}</button>
      ${check.answers.length ? `<p class="skips"><button class="plain" data-do="previous">${esc(t().previous)}</button></p>` : ''}`);
  }

  async function answerCheck(chosen) {
    const q = check.questions[check.answers.length];
    const answers = [...check.answers, { kind: q.kind, id: q.id, chosen: chosen || null }];
    if (answers.length < check.questions.length) {
      check.answers = answers;
      return showCheck();
    }
    await send('/api/tutor/check', { answers });
    await showHome();
    const s = t();
    paint(`<h1>${esc(s.levelSet)}</h1><p class="lead">${esc(s.score(answers.filter((a) => a.id === a.chosen).length, answers.length))}</p>
      <p>${esc(home.learner.reads ? s.readsYes : s.readsNo)}</p><p>${esc(s.paceIs(home.learner.pace))}</p>
      <button class="primary" data-do="lesson">${esc(s.start)}</button><button class="plain" data-do="home">${esc(s.back)}</button>`);
  }

  /* ---------- Lesson ---------- */

  const bar = (n, total) => `<div class="lesson-bar"><progress max="${total}" value="${n}" aria-label="${n} / ${total}"></progress>
    <button class="plain" data-do="home" title="${esc(t().saved)}">${esc(t().stop)}</button></div>`;

  async function openLesson() {
    home ??= await get(`/api/tutor?lang=${settings.lang}`);
    view = await send('/api/tutor/lesson');
    await showStep();
  }

  const verseWords = (verse, withMeaning) => `<div class="words">${verse.words.map((w) => (w.parts
    ? `<div class="w">${ar(w.parts)}${showsSay() ? `<i dir="ltr">${esc(w.say)}</i>` : ''}${withMeaning ? own(w.meaning, 'span', 'gloss') : ''}</div>`
    : '<div class="w hole" aria-label="…">؟</div>')).join('')}</div>`;

  function showStep() {
    if (view.done) return showDone();
    const s = t();
    const { step } = view;
    const { kind, verse } = step;
    const isDua = home?.path.kind === 'dua' && (verse ? verse.surah === 0 : step.of_verse);
    built = [];
    const head = `${bar(view.number, view.total)}<h2 class="ask">${esc((isDua && s[`${kind}Dua`]) || s[kind])}${step.again ? ` <span class="tag">${esc(s.again)}</span>` : ''}</h2>`;
    const label = verse ? `<p class="where"><b dir="ltr">${esc(verse.label)}</b> ${kind === 'gap' ? '' : hear(verse.audio)}</p>` : '';
    const go = `<button class="primary" data-answer="true">${esc(s.go)}</button>`;
    const unsure = `<button class="plain unsure" data-answer="null">${esc(s.dontKnow)}</button>`;
    const bodies = {
      listen: () => `${label}${verseWords(verse, false)}${go}`,
      words: () => `${wordList(step.words, true)}${go}`,
      meaning: () => `<p class="prompt">${ar(step.word.parts, 'huge')}${showsSay() ? `<i dir="ltr">${esc(step.word.say)}</i>` : ''}</p><p class="where"><span dir="ltr">${esc(step.from)}</span> ${hear(step.word.audio)}</p>
        <div class="options">${step.options.map((o, i) => `<button data-answer="${i}">${own(o)}</button>`).join('')}</div>${unsure}`,
      recall: () => `<p class="prompt">${own(step.meaning, 'strong')}</p>
        <div class="options arabic">${step.options.map((o, i) => `<button data-answer="${i}">${ar(o)}</button>`).join('')}</div>${unsure}`,
      gap: () => `${label}${verseWords(verse, false)}${own(verse.translation, 'p', 'meaning')}
        <div class="options arabic">${step.options.map((o, i) => `<button data-answer="${i}">${ar(o)}</button>`).join('')}</div>${unsure}`,
      order: () => `${label}${verseWords(verse, false)}<ol class="built" dir="rtl"></ol>
        <div class="chips">${step.options.map((o) => `<button data-chip="${o.position}">${own(o.meaning)}</button>`).join('')}</div>
        <button class="primary" data-do="submit" disabled>${esc(s.submit)}</button> <button class="plain" data-do="clear">${esc(s.clear)}</button>${unsure}`,
      recite: () => `${label}${verseWords(verse, false)}<div id="recite"></div><button class="plain unsure" data-answer="true">${esc(s.go)}</button>`,
      tarjuma: () => `${label}${verseWords(verse, false)}${home?.checks_translation && !isDua ? `<textarea id="own" rows="3" maxlength="1500" dir="auto" aria-label="${esc(s.write)}" placeholder="${esc(s.write)}"></textarea>
        <p class="note">${esc(s.checkNote2)}</p><button class="primary" data-do="compare">${esc(s.checkIt)}</button> <div id="compared" role="status"></div>` : ''}<button class="primary" data-do="reveal">${esc(s.reveal)}</button>
        <div id="revealed" hidden>${own(verse.translation, 'p', 'meaning')}${verse.credit ? `<p class="note">${esc(s.credit)}: ${esc(verse.credit)}</p>` : ''}
        <button class="primary" data-answer="true">${esc(s.understood)}</button> <button class="plain" data-answer="false">${esc(s.unsure)}</button></div>`,
    };
    const skips = [
      ...(view.back ? [['back', s.stepBack]] : []),
      ...(['listen', 'words', 'recite'].includes(kind) ? [] : [['step', s.skip]]), // these have Continue
      ...(verse || step.of_verse ? [['verse', isDua ? s.skipVerseDua : s.skipVerse]] : []),
      ...(view.number ? [['finish', s.finishNow]] : []), // the results so far are kept
    ];
    paint(`${head}${bodies[kind]()}${skips.length ? `<p class="skips">${skips.map(([what, name]) => `<button class="plain" data-skip="${what}">${esc(name)}</button>`).join('')}</p>` : ''}`);
    if (kind === 'recite') unmount = mountReciter($('#recite'), { surah: verse.surah, verse: verse.number, words: verse.words, lang: settings.lang, esc, arabic });
  }

  async function skip(what) {
    view = await send('/api/tutor/answer', { lesson: view.lesson, number: view.number, skip: what });
    if (what === 'finish' && view.done) view.done.early = true;
    await showStep();
  }

  async function answer(value, button) {
    const shown = view;
    const reply = await send('/api/tutor/answer', { lesson: view.lesson, number: view.number, answer: value });
    view = reply;
    if (!reply.feedback) return showStep();
    const s = t();
    const f = reply.feedback;
    page.querySelectorAll('.options button, .chips button, .unsure, [data-do=submit], [data-do=clear]').forEach((el) => { el.disabled = true; });
    $('.skips')?.remove();
    if (button?.closest('.options')) button.classList.add(f.right ? 'good' : 'bad');
    const line = (name, w) => `<p>${esc(name)}: ${ar(w.parts, 'mid')} ${own(w.meaning, 'b')}</p>`;
    $('.learn').insertAdjacentHTML('beforeend', `<div class="feedback ${f.right ? 'good' : 'bad'}" role="status">
      <strong>${esc(f.right ? s.right : s.wrong)}</strong>
      ${f.word && (!f.right || shown.step.kind !== 'meaning') ? line(s.answer, f.word) : ''}
      ${f.chosen ? line(s.yours, f.chosen) : ''}
      ${f.verse && !f.right ? verseWords(f.verse, true) : ''}
      <button class="primary" data-do="next">${esc(s.go)}</button>${reply.back ? `<button class="plain" data-skip="back">${esc(s.changeAnswer)}</button>` : ''}</div>`);
    const next = $('[data-do=next]');
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest' });
  }

  /* Only a comparison. The learner still decides whether they had the meaning. */
  async function compareOwn() {
    const text = $('#own').value.trim();
    if (!text) return $('#own').focus();
    const s = t();
    const shown = view;
    const button = $('[data-do=compare]');
    button.disabled = true;
    $('#compared').innerHTML = `<p>${esc(s.checking)}</p>`;
    let html;
    try {
      const { verse } = shown.step;
      const found = await send('/api/tutor/translation', { surah: verse.surah, verse: verse.number, text });
      const list = (name, words) => (words.length ? `<p>${esc(name)}</p>${wordList(words)}` : '');
      html = `<div class="feedback ${found.understood ? 'good' : 'bad'}"><strong>${esc(found.understood ? s.good : s.notYet)}</strong>
        ${list(s.different, found.wrong)}${list(s.missing, found.missing)}</div>`;
    } catch { html = `<p>${esc(s.checkFailed)}</p>`; }
    if (view !== shown || !$('#compared')) return; // the learner has moved on
    $('#compared').innerHTML = html;
    button.disabled = false;
    actions.reveal();
  }

  function showBuilt() {
    const meanings = Object.fromEntries(view.step.options.map((o) => [o.position, o.meaning]));
    $('.built').innerHTML = built.map((p) => `<li>${own(meanings[p])}</li>`).join('');
    page.querySelectorAll('[data-chip]').forEach((el) => { el.disabled = built.includes(+el.dataset.chip); });
    $('[data-do=submit]').disabled = built.length < view.step.options.length;
  }

  async function showDone() {
    home = await get(`/api/tutor?lang=${settings.lang}`).catch(() => home); // with today's answers
    const s = t();
    const { done } = view;
    const list = (name, items) => (items.length ? `<h2>${esc(name)}</h2><p><span dir="ltr">${items.map(esc).join(', ')}</span></p>` : '');
    paint(`<h1>${esc(s.done)}</h1>${done.asked ? `<p class="lead">${esc(s.score(done.right, done.asked))}</p>` : (done.early || done.repeat.length || done.skipped.length || done.started.length ? '' : `<p class="lead">${esc(s.nothing)}</p>`)}
      ${done.early ? `<p>${esc(s.early)}</p>` : ''}
      ${home.today in home.answers ? `<div class="tracker">${streakHtml(s)}</div>` : ''}
      ${list(s.learned, done.passed)}${list(s.startedList, done.started)}${list(s.repeat, done.repeat)}${list(s.skipped, done.skipped)}
      ${done.missed.length ? `<h2>${esc(s.missed)}</h2>${wordList(done.missed)}` : ''}
      <button class="primary" data-do="home">${esc(s.back)}</button>`);
  }

  /* ---------- Events ---------- */

  const actions = {
    home: showHome,
    previous: previousCheck,
    reset,
    beginner: async () => { await send('/api/tutor/check', { answers: [] }); await showHome(); await openLesson(); },
    lesson: openLesson,
    next: () => showStep(),
    compare: compareOwn,
    backup,
    restore,
    submit: () => answer(built),
    clear: () => { built = []; showBuilt(); },
    reveal: () => { $('[data-do=reveal]').hidden = true; $('#revealed').hidden = false; },
  };

  page.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const { hear: url, chip, answer: value, check: chosen, do: action, skip: what, unskip, path, tab: list, goal } = button.dataset;
    if (url) { sound.src = url; sound.play().catch(() => {}); }
    else if (chip) { built.push(+chip); showBuilt(); }
    else if (value !== undefined) attempt(() => answer(JSON.parse(value), button));
    else if (chosen !== undefined) attempt(() => answerCheck(chosen));
    else if (what) attempt(() => skip(what));
    else if (path) attempt(() => choose(path));
    else if (goal) setGoal(+goal);
    else if (list) attempt(() => openTab(list));
    else if (unskip) attempt(async () => { await send(`/api/tutor/unskip/${unskip}`); await showHome(); });
    else if (action === 'check') startCheck();
    else if (action) attempt(actions[action]);
  });

  return {
    open: () => { tab = null; return attempt(showHome); },
    /* The lesson is saved as references, so it can go on in another language. */
    changeLanguage: () => attempt(() => (view && !view.done ? openLesson() : check ? startCheck() : showHome())),
    close: () => { asked += 1; sound.pause(); unmount?.(); unmount = null; },
  };
}
