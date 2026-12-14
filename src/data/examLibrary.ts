export interface BookChapter {
  id: string;
  title: string;
  summary: string;
  keyPoints: string[];
  practiceNote: string;
}

export interface StudyBook {
  id: string;
  title: string;
  subtitle: string;
  category: 'Quantitative' | 'English' | 'General Studies' | 'Reasoning';
  examFocus: string;
  coverImage: string;
  chaptersCount: number;
  chapters: BookChapter[];
}

export interface MockQuestion {
  id: string;
  subject: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface MockTestSeries {
  id: string;
  title: string;
  category: 'SSC CGL' | 'RRB NTPC' | 'Banking' | 'Foundation';
  durationMinutes: number;
  marksPerQuestion: number;
  negativeMark: number;
  questions: MockQuestion[];
}

export const STUDY_BOOKS: StudyBook[] = [
  {
    id: 'quant-master',
    title: 'Quantitative Aptitude Compendium',
    subtitle: 'Arithmetic, Algebra, Trigonometry & Geometry High-Speed Methods',
    category: 'Quantitative',
    examFocus: 'SSC CGL Tier I & II · RRB NTPC · CPO',
    coverImage: '/src/assets/images/book_cover_quant_1797071442192.jpg',
    chaptersCount: 4,
    chapters: [
      {
        id: 'q1',
        title: '01. Percentage & Ratio Equivalence',
        summary: 'Convert recurring fractions directly to multipliers for rapid profit, discount, and compounding mental math.',
        keyPoints: [
          '1/6 = 16.67%, 1/7 = 14.28%, 1/8 = 12.5%, 1/9 = 11.11%, 1/11 = 9.09%',
          'Successive percentage change: a + b + (ab / 100)%',
          'When price rises by x%, consumption reduction to keep outlay constant = [x / (100 + x)] * 100%',
        ],
        practiceNote: 'If an article is marked 25% above CP and sold at 12% discount, net gain = 25 - 12 - (300/100) = 10%.',
      },
      {
        id: 'q2',
        title: '02. Algebraic Identities & Symmetric Forms',
        summary: 'Master reciprocal powers and symmetric cubes frequently tested in SSC Tier II shifts.',
        keyPoints: [
          'If x + 1/x = k, then x^2 + 1/x^2 = k^2 - 2 and x^3 + 1/x^3 = k^3 - 3k',
          'a^3 + b^3 + c^3 - 3abc = (a + b + c)[(a - b)^2 + (b - c)^2 + (c - a)^2] / 2',
          'When a + b + c = 0, a^3 + b^3 + c^3 = 3abc immediately',
        ],
        practiceNote: 'For x + 1/x = sqrt(3), x^6 = -1 holds directly, simplifying higher powers in seconds.',
      },
      {
        id: 'q3',
        title: '03. Circle Theorems & Mensuration Shortcuts',
        summary: 'Chord intersections, alternate segment angles, and frustum/cone volume ratios.',
        keyPoints: [
          'Intersecting chords PA * PB = PC * PD for both internal and external intersections',
          'Tangent-secant relation: PT^2 = PA * PB',
          'Equal base & equal height ratio: Cylinder : Cone : Hemisphere = 3 : 1 : 2',
        ],
        practiceNote: 'Always sketch angle-in-the-alternate-segment before computing tangent triangles.',
      },
      {
        id: 'q4',
        title: '04. Time, Work & Pipe Efficiency',
        summary: 'LCM unit method for alternating workers, efficiency ratios, and leak-adjusted cisterns.',
        keyPoints: [
          'Efficiency is inversely proportional to time taken for identical work',
          'M1 * D1 * H1 / W1 = M2 * D2 * H2 / W2',
          'Use positive efficiency for inlet pipes and negative efficiency for outlet leaks',
        ],
        practiceNote: 'Leave total work as the exact LCM of all individual durations to avoid fractions.',
      },
    ],
  },
  {
    id: 'blackbook-vocab',
    title: 'Black Book Vocabulary & Grammar Matrix',
    subtitle: 'High-Frequency One-Word Substitutions, Idioms & Error Spotting',
    category: 'English',
    examFocus: 'SSC CGL · CHSL · Stenographer · CDS',
    coverImage: '/src/assets/images/book_cover_vocab_1797071443742.jpg',
    chaptersCount: 4,
    chapters: [
      {
        id: 'v1',
        title: '01. Essential One-Word Substitutions',
        summary: 'Curated PYQ roots covering governance, human behavior, phobia, and literary terms.',
        keyPoints: [
          'Ephemeral: lasting for a very short time',
          'Ubiquitous: present, appearing, or found everywhere',
          'Altruist: a person who unselfishly cares for the welfare of others',
          'Iconoclast: a person who attacks cherished beliefs or institutions',
        ],
        practiceNote: 'Group roots by prefix/suffix (-phile, -phobia, -cracy, -cide) to retain 4x more terms.',
      },
      {
        id: 'v2',
        title: '02. High-Frequency Idioms & Phrasal Verbs',
        summary: 'Contextual meanings of recurring idioms tested across recent CBT shifts.',
        keyPoints: [
          'Bite the bullet: endure a painful or difficult situation with courage',
          'Burn the midnight oil: work or study late into the night',
          'Throw in the towel: admit defeat and stop trying',
          'A bolt from the blue: a sudden and unexpected event',
        ],
        practiceNote: 'Eliminate literal options first; idioms almost always convey figurative intent.',
      },
      {
        id: 'v3',
        title: '03. Subject-Verb Agreement & Conditionals',
        summary: 'Precision grammar rules for sentence improvement and error detection.',
        keyPoints: [
          'With "Neither...nor" and "Either...or", the verb agrees with the nearer subject',
          'Third conditional: If + Past Perfect, ... would have + V3',
          'Fixed prepositions: abstain from, accede to, comply with, devoid of',
        ],
        practiceNote: 'Check auxiliary tense parity across clauses before checking vocabulary.',
      },
      {
        id: 'v4',
        title: '04. Cloze Test Contextual Elimination',
        summary: 'Tone polarity, collocation matching, and transition signposts.',
        keyPoints: [
          'Read the entire passage once before filling blank #1 to lock the author tone',
          'Contrast markers (however, nonetheless, albeit) reverse polarity',
          'Verify grammatical part-of-speech compatibility around every blank',
        ],
        practiceNote: 'Never pick an advanced synonym if a collocation fails prepositional fit.',
      },
    ],
  },
  {
    id: 'static-gk-atlas',
    title: 'General Studies & Polity Encyclopedia',
    subtitle: 'Constitutional Articles, Modern History, Geography & Science Core',
    category: 'General Studies',
    examFocus: 'SSC · Railways · State PSC · NDA',
    coverImage: '/src/assets/images/book_cover_gk_1797071444403.jpg',
    chaptersCount: 4,
    chapters: [
      {
        id: 'g1',
        title: '01. Indian Constitution & Key Amendments',
        summary: 'Fundamental Rights, DPSP, Emergency provisions, and landmark constitutional amendments.',
        keyPoints: [
          'Articles 14–18: Right to Equality; Article 21: Protection of Life and Personal Liberty',
          '42nd Amendment (1976): Added Socialist, Secular, Integrity and Fundamental Duties (Part IV-A)',
          '44th Amendment (1978): Moved Right to Property to Article 300A (Legal Right)',
          '73rd & 74th Amendments: Panchayati Raj and Urban Local Bodies',
        ],
        practiceNote: 'Distinguish Fundamental Duties (Art 51A, non-justiciable) from Fundamental Rights (Art 32 writ remedy).',
      },
      {
        id: 'g2',
        title: '02. Modern Indian National Movement Timeline',
        summary: 'Chronological milestones from 1885 to 1947 with session presidents and acts.',
        keyPoints: [
          '1905: Partition of Bengal & Swadeshi Movement',
          '1919: Rowlatt Act, Jallianwala Bagh, Government of India Act (Dyarchy)',
          '1930: Dandi March & Civil Disobedience Movement',
          '1942: Quit India Resolution (Bombay session)',
        ],
        practiceNote: 'Link every governor-general / viceroy with their flagship reform or act.',
      },
      {
        id: 'g3',
        title: '03. Indian River Systems & Mountain Passes',
        summary: 'Indus, Ganga, Brahmaputra, Peninsular drainage, and Himalayan pass corridors.',
        keyPoints: [
          'Godavari (Dakshin Ganga) originates at Trimbakeshwar, Maharashtra',
          'Zoji La connects Srinagar to Leh; Nathu La links Sikkim to Tibet',
          'Narmada and Tapi flow westward through rift valleys into the Arabian Sea',
        ],
        practiceNote: 'Separate east-flowing delta rivers from west-flowing estuary rivers.',
      },
      {
        id: 'g4',
        title: '04. Physics, Chemistry & Biology High-Yield',
        summary: 'SI units, vitamins, human physiology, acid-base indicators, and optics.',
        keyPoints: [
          'Vitamin C (Ascorbic Acid) deficiency causes Scurvy; Vitamin D deficiency causes Rickets',
          'Concave mirror forms real/inverted images (except within focus); convex mirror always forms virtual/erect',
          'pH < 7 acidic, pH = 7 neutral, pH > 7 basic; blood pH is ~7.4',
        ],
        practiceNote: 'Revise deficiency diseases and common chemical names weekly.',
      },
    ],
  },
];

export const MOCK_TESTS: MockTestSeries[] = [
  {
    id: 'ssc-cgl-full-01',
    title: 'SSC CGL Tier I Full-Length CBT Simulator',
    category: 'SSC CGL',
    durationMinutes: 15,
    marksPerQuestion: 2,
    negativeMark: 0.5,
    questions: [
      {
        id: 'q1',
        subject: 'Quantitative',
        prompt: 'If x + 1/x = 5, what is the value of x^2 + 1/x^2?',
        options: ['21', '23', '25', '27'],
        correctIndex: 1,
        explanation: 'x^2 + 1/x^2 = (x + 1/x)^2 - 2 = 5^2 - 2 = 23.',
      },
      {
        id: 'q2',
        subject: 'Quantitative',
        prompt: 'A trader marks his goods 40% above cost price and allows a 20% discount. Find the profit percentage.',
        options: ['10%', '12%', '15%', '20%'],
        correctIndex: 1,
        explanation: 'Net % = 40 - 20 - (40 * 20)/100 = 20 - 8 = 12% profit.',
      },
      {
        id: 'q3',
        subject: 'English',
        prompt: 'Select the one-word substitution for: "Lasting for a very short time."',
        options: ['Perennial', 'Ephemeral', 'Ubiquitous', 'Immutable'],
        correctIndex: 1,
        explanation: 'Ephemeral means short-lived or transitory.',
      },
      {
        id: 'q4',
        subject: 'English',
        prompt: 'Choose the correct meaning of the idiom: "A bolt from the blue".',
        options: [
          'A planned celebration',
          'A complete and unexpected shock',
          'A heavy rainstorm',
          'A courageous decision',
        ],
        correctIndex: 1,
        explanation: '"A bolt from the blue" refers to an unexpected or sudden event.',
      },
      {
        id: 'q5',
        subject: 'General Studies',
        prompt: 'Which Constitutional Amendment Act moved the Right to Property from Fundamental Rights to a Legal Right (Article 300A)?',
        options: ['42nd Amendment', '44th Amendment', '52nd Amendment', '73rd Amendment'],
        correctIndex: 1,
        explanation: 'The 44th Constitutional Amendment Act, 1978 moved Right to Property to Article 300A.',
      },
      {
        id: 'q6',
        subject: 'General Studies',
        prompt: 'Which of the following rivers flows westward into the Arabian Sea through a rift valley?',
        options: ['Godavari', 'Krishna', 'Narmada', 'Mahanadi'],
        correctIndex: 2,
        explanation: 'Narmada and Tapi are major westward-flowing peninsular rivers.',
      },
      {
        id: 'q7',
        subject: 'Reasoning',
        prompt: 'Find the next number in the series: 3, 7, 15, 31, 63, ?',
        options: ['125', '126', '127', '129'],
        correctIndex: 2,
        explanation: 'Each term follows 2n + 1: 63 * 2 + 1 = 127.',
      },
      {
        id: 'q8',
        subject: 'Reasoning',
        prompt: 'If BOOK is coded as 2-15-15-11, how is PREP coded?',
        options: ['16-18-5-16', '15-18-5-16', '16-17-5-16', '16-18-6-16'],
        correctIndex: 0,
        explanation: 'Alphabetical positions: P=16, R=18, E=5, P=16.',
      },
    ],
  },
  {
    id: 'rrb-ntpc-sprint',
    title: 'RRB NTPC & Railway GS + Math Speed Drill',
    category: 'RRB NTPC',
    durationMinutes: 10,
    marksPerQuestion: 1,
    negativeMark: 0.33,
    questions: [
      {
        id: 'r1',
        subject: 'Science',
        prompt: 'Deficiency of Ascorbic Acid (Vitamin C) causes which condition?',
        options: ['Rickets', 'Scurvy', 'Beriberi', 'Goitre'],
        correctIndex: 1,
        explanation: 'Vitamin C deficiency leads to Scurvy (bleeding gums and impaired collagen synthesis).',
      },
      {
        id: 'r2',
        subject: 'Quantitative',
        prompt: 'A train 240 m long passes a pole in 12 seconds. What is its speed in km/h?',
        options: ['60 km/h', '64 km/h', '72 km/h', '80 km/h'],
        correctIndex: 2,
        explanation: 'Speed = 240/12 = 20 m/s. In km/h = 20 * 18/5 = 72 km/h.',
      },
      {
        id: 'r3',
        subject: 'General Studies',
        prompt: 'Who was the President of the Indian National Congress when the Quit India resolution was passed in 1942?',
        options: ['Jawaharlal Nehru', 'Maulana Abul Kalam Azad', 'Subhas Chandra Bose', 'Sardar Patel'],
        correctIndex: 1,
        explanation: 'Maulana Abul Kalam Azad served as INC President from 1940 to 1946.',
      },
      {
        id: 'r4',
        subject: 'Quantitative',
        prompt: 'Pipe A fills a tank in 12 hours and Pipe B fills it in 15 hours. Together, how long will they take?',
        options: ['6 hours 20 min', '6 hours 40 min', '7 hours', '7 hours 20 min'],
        correctIndex: 1,
        explanation: 'LCM = 60 units. A = 5/hr, B = 4/hr. Combined = 9/hr. Time = 60/9 = 6 2/3 hrs = 6h 40m.',
      },
      {
        id: 'r5',
        subject: 'Reasoning',
        prompt: 'Pointing to a photograph, Amit said, "He is the only son of my father\'s sister." How is the person related to Amit?',
        options: ['Brother', 'Nephew', 'Cousin', 'Uncle'],
        correctIndex: 2,
        explanation: 'Father\'s sister\'s son is Amit\'s cousin.',
      },
    ],
  },
];
