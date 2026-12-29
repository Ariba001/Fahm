/* The Books page: the books behind the app's references, to read online or as a PDF.

   Only links are kept here. The files stay with the sites that publish them. */

const ISLAMHOUSE = 'https://d1.islamhouse.com/data';
const ARCHIVE = 'https://archive.org';
const volumes = (count, address) => Array.from({ length: count }, (_, i) => [`Volume ${i + 1}`, address(i + 1)]);

// pdfs: [language, edition, [[link text, address], ...]]
export const BOOKS = [
  {
    title: 'Quran',
    books: [
      {
        name: 'The Noble Quran', arabic: 'القرآن الكريم', use: 'Every verse and word in the app.',
        read: [['Quran.com', 'https://quran.com'], ['Tanzil', 'https://tanzil.net']],
        pdfs: [
          ['Arabic', 'Mushaf of Madinah, King Fahd Complex, 1441 AH', [['PDF, 65 MB', `${ARCHIVE}/download/MushafMadinaHafsGreen1441/MushafMadinaHafsGreen1441.pdf`]]],
          ['English', 'Rowwad Translation Center. The app shows Saheeh International, which you can read on Quran.com', [['PDF', 'https://quranenc.com/downloads/pdf/english_rwwad.pdf']]],
          ['Urdu', 'Fateh Muhammad Jalandhari, with the Arabic', [['PDF, 13 MB', `${ARCHIVE}/download/UrduAndArabicQuranTranslation_201809/638_urdu-and-arabic-quran-translation-bookspk.pdf`]]],
        ],
      },
      {
        name: 'Tafsir Ibn Kathir', arabic: 'تفسير ابن كثير', use: 'The commentary behind “Explain this word”.',
        read: [['Quran.com, English', 'https://quran.com/1:1/tafsirs/en-tafisr-ibn-kathir']],
        pdfs: [['Arabic', 'Al-Manar Press, 1928, 9 volumes', [['All volumes', `${ARCHIVE}/details/5-1347-1928`]]]],
      },
    ],
  },
  {
    title: 'Hadith',
    books: [
      {
        name: 'Sahih al-Bukhari', arabic: 'صحيح البخاري', use: 'Ask, Prophets and Adhkar.',
        read: [['Sunnah.com', 'https://sunnah.com/bukhari']],
        pdfs: [
          ['Arabic', 'Darussalam', [['PDF, 37 MB', `${ISLAMHOUSE}/ar/ih_books/single_01/ar_Sahih_AlBukhari.pdf`]]],
          ['English', 'M. Muhsin Khan', [['PDF, 6 MB', `${ISLAMHOUSE}/en/ih_books/single/en_Sahih_Al-Bukhari.pdf`]]],
          ['Urdu', 'Muhammad Dawood Raz, about 40 MB each', volumes(8, (n) => `${ISLAMHOUSE}/ur/ih_books/chain/Sahih_Al-Bukhari/ur_bukhari_0${n}.pdf`)],
          ['Hindi', 'A shorter selection (Mukhtasar) by al-Zubaidi, about 16 MB each', volumes(3, (n) => `${ISLAMHOUSE}/hi/ih_books/chain/hi_Mukhtasar_Sahih_Bukhari/hi_Mukhtasar_Sahih_Bukhari-${n}.pdf`)],
        ],
      },
      {
        name: 'Sahih Muslim', arabic: 'صحيح مسلم', use: 'Ask, Prophets and Adhkar.',
        read: [['Sunnah.com', 'https://sunnah.com/muslim']],
        pdfs: [
          ['Arabic', 'Darussalam', [['PDF, 46 MB', `${ISLAMHOUSE}/ar/ih_books/single_01/ar_Sahih_Muslim.pdf`]]],
          ['English', 'Abdul Hamid Siddiqui', [['PDF, 6 MB', `${ISLAMHOUSE}/en/ih_books/single/en_Sahih_Muslim.pdf`]]],
        ],
      },
      { name: 'Sunan Abi Dawud', arabic: 'سنن أبي داود', use: 'Named as a source in Adhkar.', read: [['Sunnah.com', 'https://sunnah.com/abudawud']] },
      { name: 'Jami at-Tirmidhi', arabic: 'جامع الترمذي', use: 'Named as a source in Adhkar.', read: [['Sunnah.com', 'https://sunnah.com/tirmidhi']] },
      { name: 'Sunan an-Nasa’i', arabic: 'سنن النسائي', use: 'Named as a source in Adhkar.', read: [['Sunnah.com', 'https://sunnah.com/nasai']] },
      { name: 'Sunan Ibn Majah', arabic: 'سنن ابن ماجه', use: 'Named as a source in Adhkar.', read: [['Sunnah.com', 'https://sunnah.com/ibnmajah']] },
    ],
  },
];

export function booksHtml(esc) {
  const link = ([text, address], about) => `<a href="${esc(address)}" target="_blank" rel="noopener" aria-label="${esc(`${about}: ${text}`)}">${esc(text)}</a>`;
  const row = (label, note, links, about) => `<div><dt>${esc(label)}</dt><dd>${note ? `<span>${esc(note)}</span>` : ''}${links.map((l) => link(l, about)).join('')}</dd></div>`;
  return `
    <h1>Books</h1>
    <p class="note">The books our references come from. Read them online, or open a PDF to read and save.</p>
    ${BOOKS.map((group) => `<h2>${esc(group.title)}</h2>${group.books.map((b) => `
      <article class="book-entry">
        <header><h3>${esc(b.name)}</h3><span class="ar" lang="ar">${esc(b.arabic)}</span></header>
        <p class="note">${esc(b.use)}</p>
        <dl>${row('Read online', '', b.read, b.name)}
          ${(b.pdfs ?? []).map(([language, edition, links]) => row(language, edition, links, `${b.name}, ${language} PDF`)).join('')}</dl>
      </article>`).join('')}`).join('')}
    <h2>Good to know</h2>
    <ul class="about-sources">
      <li>Hadith numbers can differ between printed editions. The numbers in this app match sunnah.com, so look a hadith up there first.</li>
      <li>The files are kept by IslamHouse, QuranEnc and the Internet Archive, not by us. A translation in a PDF may be worded differently from the one in the app.</li>
    </ul>`;
}
