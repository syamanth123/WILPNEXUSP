export interface Doubt {
  id: string;
  title: string;
  description: string;
  subject: string;
  topic: string;
  category: 'Concept' | 'Assignment' | 'Exam';
  studentName: string;
  studentAvatar: string;
  timestamp: string;
  status: 'unanswered' | 'answered' | 'resolved';
  responseCount: number;
  imageUrl?: string;
}

export interface Response {
  id: string;
  doubtId: string;
  content: string;
  responderName: string;
  responderType: 'teacher' | 'peer' | 'ai';
  responderAvatar: string;
  timestamp: string;
  likes: number;
  isLiked: boolean;
  isResolved: boolean;
}

export const mockDoubts: Doubt[] = [
  {
    id: '1',
    title: 'Understanding Quadratic Equations',
    description: 'I am having trouble understanding how to solve quadratic equations using the quadratic formula. Can someone explain the steps clearly?',
    subject: 'Mathematics',
    topic: 'Algebra',
    category: 'Concept',
    studentName: 'Sarah Johnson',
    studentAvatar: 'SJ',
    timestamp: '2 hours ago',
    status: 'answered',
    responseCount: 3,
  },
  {
    id: '2',
    title: 'Photosynthesis Process Confusion',
    description: 'What exactly happens during the light-dependent reactions of photosynthesis? I keep getting confused about the electron transport chain.',
    subject: 'Biology',
    topic: 'Plant Biology',
    category: 'Concept',
    studentName: 'Mike Chen',
    studentAvatar: 'MC',
    timestamp: '4 hours ago',
    status: 'resolved',
    responseCount: 2,
  },
  {
    id: '3',
    title: 'Essay Structure Help',
    description: 'I need help structuring my argumentative essay about climate change. What should be included in each paragraph?',
    subject: 'English',
    topic: 'Writing',
    category: 'Assignment',
    studentName: 'Emma Wilson',
    studentAvatar: 'EW',
    timestamp: '6 hours ago',
    status: 'answered',
    responseCount: 5,
  },
  {
    id: '4',
    title: 'Integration by Parts',
    description: 'Can someone walk me through integration by parts with a complex example? I understand the formula but struggle with application.',
    subject: 'Mathematics',
    topic: 'Calculus',
    category: 'Exam',
    studentName: 'David Rodriguez',
    studentAvatar: 'DR',
    timestamp: '1 day ago',
    status: 'unanswered',
    responseCount: 0,
  },
  {
    id: '5',
    title: 'Chemical Bonding Types',
    description: 'What are the key differences between ionic, covalent, and metallic bonds? I keep mixing them up.',
    subject: 'Chemistry',
    topic: 'Chemical Bonding',
    category: 'Concept',
    studentName: 'Lisa Thompson',
    studentAvatar: 'LT',
    timestamp: '1 day ago',
    status: 'answered',
    responseCount: 4,
  },
];

export const mockResponses: Response[] = [
  {
    id: '1',
    doubtId: '1',
    content: 'The quadratic formula is x = (-b ± √(b²-4ac)) / 2a. Here\'s how to apply it step by step: 1) Identify a, b, and c from your equation in the form ax² + bx + c = 0. 2) Substitute these values into the formula. 3) Simplify under the square root first. 4) Calculate both the positive and negative solutions.',
    responderName: 'Prof. Anderson',
    responderType: 'teacher',
    responderAvatar: 'PA',
    timestamp: '1 hour ago',
    likes: 12,
    isLiked: false,
    isResolved: true,
  },
  {
    id: '2',
    doubtId: '1',
    content: 'I found it helpful to practice with simple examples first. Try solving x² - 5x + 6 = 0 using the quadratic formula. Here a=1, b=-5, c=6. Working through this step by step really helped me understand the process!',
    responderName: 'Alex Kumar',
    responderType: 'peer',
    responderAvatar: 'AK',
    timestamp: '30 minutes ago',
    likes: 8,
    isLiked: true,
    isResolved: false,
  },
  {
    id: '3',
    doubtId: '2',
    content: 'In light-dependent reactions: 1) Chlorophyll absorbs light energy. 2) Water molecules are split (photolysis), releasing oxygen. 3) Electrons move through the electron transport chain. 4) ATP and NADPH are produced. Think of it as the "photo" part of photosynthesis - it needs light to work!',
    responderName: 'Dr. Martinez',
    responderType: 'teacher',
    responderAvatar: 'DM',
    timestamp: '2 hours ago',
    likes: 15,
    isLiked: false,
    isResolved: true,
  },
];

export const subjects = [
  'All Subjects',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'History',
  'Geography',
  'Computer Science',
];

export const categories = ['Concept', 'Assignment', 'Exam'] as const;