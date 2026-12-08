// Everything on the site comes from Aniketh's resume and, for NextRun, from the recorded
// test-set evaluations in the NextRun repo (backend/eval, read by backend/src/nextrun_cv/model_metrics.py).
// Keep every claim here traceable to one of those sources.

export const profile = {
  name: 'Aniketh Sriramoju',
  first: 'Aniketh',
  last: 'Sriramoju',
  role: 'CS @ UT Dallas · computer vision + software',
  school: 'The University of Texas at Dallas',
  degree: 'B.S. Computer Science',
  grad: 'Expected May 2028',
  location: 'Richardson, TX',
  github: 'https://github.com/Keen2640',
  linkedin: 'https://www.linkedin.com/in/aniketh-sriramoju-75b46528b',
  // Shown only once Aniketh OKs putting it on the public site. Set to the address to turn it on.
  email: null as string | null,
}

export type Metric = { value: string; label: string; detail?: string }

export type Project = {
  id: string
  name: string
  kicker: string
  period: string
  summary: string
  points: string[]
  metrics: Metric[]
  stack: string[]
  links: { label: string; href: string }[]
}

export const nextrun: Project = {
  id: 'nextrun',
  name: 'NextRun',
  kicker: 'Basketball computer vision · AIS at UT Dallas',
  period: 'Aug 2026 – now',
  summary:
    'Point a phone at a pickup game and get the box score. NextRun runs three YOLO26 models (players, ball + rim, court) and turns what they see into shots, makes, 3s, assists and rebounds per player.',
  points: [
    'Trained and evaluated the ball + rim detector and the 24-keypoint court model, and wired all three models into a FastAPI inference backend that serves a React Native app with player profiles, leaderboards and challenges.',
    'Stopped players from being split into duplicate tracks: a person re-identification model (OSNet) now checks short gaps before two tracks are joined, so each player shows up once in the stats.',
    'Added live on-phone detection, with ball tracking through shots and live basket counting.',
  ],
  metrics: [
    { value: '95%', label: 'of shots caught', detail: '543 labelled NBA clips, zero false shots' },
    { value: '79%', label: 'of clips with points exactly right', detail: 'same 543-clip test' },
    { value: '51→7%', label: 'missed-ball rate', detail: 'new ball model vs. the original, 8 test sets' },
    { value: '0.3 ft', label: 'median court-mapping error', detail: '159 real frames, 99% usable' },
    { value: '2,045→434', label: 'track IDs for 150 players', detail: 'SportsMOT basketball val' },
  ],
  stack: ['YOLO26', 'PyTorch', 'OpenCV', 'BoT-SORT', 'OSNet re-ID', 'FastAPI', 'React Native'],
  links: [{ label: 'Code', href: 'https://github.com/aisutd/nextrun' }],
}

export const projects: Project[] = [
  {
    id: 'ember-gs',
    name: 'ember-gs',
    kicker: 'EV charging optimizer · real Tesla, real grid prices',
    period: 'Nov 2026 – now',
    summary:
      'Plans when a real Tesla should charge on Texas (ERCOT) prices, with a Fleet API integration built so a bug can only ever touch charging.',
    points: [
      'Backtested over 364 nights of 2025: the day-ahead plan cost 8.5% less than off-peak charging and 56% less than charging at plug-in.',
      'Trained a gradient-boosted price forecaster on 2024 and tested it once on 2025. It beat the day-ahead plan by only 0.2 points: for one car, the market forecast is hard to beat.',
      'Tesla Fleet API (app approved by Tesla) with signed commands, a 4-command allowlist, dry-run by default and a monthly API-call budget.',
    ],
    metrics: [
      { value: '8.5%', label: 'cheaper than off-peak' },
      { value: '364', label: 'nights backtested' },
    ],
    stack: ['Python', 'scikit-learn', 'AWS', 'PostGIS', 'Tesla Fleet API'],
    links: [{ label: 'Code', href: 'https://github.com/Keen2640/ember-gs' }],
  },
  {
    id: 'jobfit',
    name: 'JobFit',
    kicker: 'Job-posting classifier + resume ranker',
    period: 'Oct 2026',
    summary:
      'A 16-class skill classifier over LinkedIn postings, served next to a resume-to-posting ranker from one Dockerized API.',
    points: [
      'Trained on 40,914 labelled postings (from 123,842 in PostgreSQL): XGBoost reached 87% accuracy and 0.76 macro-F1, beating a TF-IDF logistic regression baseline (86%, 0.75) on a stratified 70/15/15 split.',
      'Cut a key PostgreSQL query from 24.4 ms to 7.2 ms with an index; wrote the load pipeline and the SQL analysis.',
      '/predict and /rank served from FastAPI in Docker at 7.7 ms median latency (8.4 ms p95).',
    ],
    metrics: [
      { value: '24.4→7.2 ms', label: 'key query' },
      { value: '87%', label: 'accuracy, 16 classes' },
    ],
    stack: ['Python', 'PostgreSQL', 'XGBoost', 'FastAPI', 'Docker'],
    links: [{ label: 'Code', href: 'https://github.com/Keen2640/jobfit' }],
  },
  {
    id: 'epics',
    name: 'EPICS platform',
    kicker: 'Team operations platform · EPICS at UT Dallas',
    period: 'Aug 2026 – now',
    summary:
      'Replaced spreadsheet tracking for a 50-person team with one app for projects, tasks and attendance.',
    points: [
      'Shipped as Lead Software Developer on React Native, Node.js and Firebase.',
      'Merged 4 separate workflows into one dashboard with role-based access and auditable hour tracking, so leadership sees progress in real time.',
      'Researching skill-based tiebreaking (cosine similarity vs. LLM matching) for a team-formation tool.',
    ],
    metrics: [
      { value: '50', label: 'members off spreadsheets' },
      { value: '4→1', label: 'workflows merged' },
    ],
    stack: ['React Native', 'Node.js', 'Firebase'],
    links: [],
  },
  {
    id: 'aios',
    name: 'AIOS',
    kicker: 'LLM agent runtime',
    period: 'Jun – Aug 2026',
    summary:
      'Turns plain-English requests into schema-validated JSON actions, run through a pluggable 4-tool router.',
    points: [
      'Every action is checked against a JSON Schema before it runs; risky actions wait for the user to confirm.',
      'Commands run as timed subprocesses (never eval), and every action is logged, so the agent cannot run anything unchecked.',
    ],
    metrics: [
      { value: '4', label: 'pluggable tools' },
      { value: '0', label: 'eval calls' },
    ],
    stack: ['Python', 'Gemini 2.5 Flash', 'JSON Schema'],
    links: [{ label: 'Code', href: 'https://github.com/Keen2640/AIOS' }],
  },
]

export type Role = {
  title: string
  org: string
  where: string
  period: string
  points: string[]
}

export const experience: Role[] = [
  {
    title: 'Project Mentor, Computer Vision (NextRun)',
    org: 'AIS Club at UT Dallas',
    where: 'Richardson, TX',
    period: 'Aug 2026 – Present',
    points: [
      'Train and evaluate the detection models behind NextRun in PyTorch and OpenCV.',
      'Serve all three models through a FastAPI backend to a React Native app with player profiles, leaderboards and challenges.',
      'Added OSNet re-identification to stop duplicate player tracks, and live on-phone detection with ball tracking and basket counting.',
    ],
  },
  {
    title: 'Lead Software Developer',
    org: 'EPICS at UT Dallas',
    where: 'Richardson, TX',
    period: 'Aug 2026 – Present',
    points: [
      'Shipped a React Native, Node.js and Firebase platform that replaced manual spreadsheet tracking for 50 team members.',
      'Merged 4 workflows into one dashboard with role-based access and auditable hour tracking.',
      'Researching cosine-similarity vs. LLM matching for skill-based team assignments.',
    ],
  },
  {
    title: 'Software Development Intern',
    org: 'Artisto AI',
    where: 'Remote',
    period: 'May 2024 – Aug 2024',
    points: [
      'Shipped responsive front-end features (HTML, CSS, JavaScript) for an AI art-generation platform used by external customers, working with a cross-functional product team.',
      'Traced a mobile layout overlap to a broken CSS margin with Chrome DevTools; wrote a 3-page PRD, AI guardrail rules and a bug-report template.',
    ],
  },
]

export const skills: { group: string; items: string[] }[] = [
  { group: 'Languages', items: ['Python', 'SQL (PostgreSQL)', 'TypeScript', 'JavaScript', 'C/C++', 'Java'] },
  {
    group: 'ML & data',
    items: ['PyTorch', 'TensorFlow / TFLite', 'scikit-learn', 'XGBoost', 'OpenCV', 'Gemini API', 'Model evaluation', 'Quantization'],
  },
  {
    group: 'Building & shipping',
    items: ['FastAPI', 'React Native', 'Node.js', 'Firebase', 'Docker', 'AWS', 'Git', 'Linux', 'HTML / CSS'],
  },
  {
    group: 'Concepts',
    items: ['Computer vision', 'REST APIs', 'ETL / data pipelines', 'SQL query optimization', 'Model training & evaluation', 'Cloud infrastructure'],
  },
]

export const coursework = [
  'Machine Learning',
  'Probability & Statistics',
  'Linear Algebra',
  'Data Structures & Algorithms',
  'Discrete Math',
]
