// src/data/mockData.ts

export interface User {
  id: string;
  name: string;
  avatar: string;
  jobTitle: string;
  industry: string;
  role: "student" | "faculty" | "admin" | "ta" | "mentor";
}

export type DoubtCategory = "Concept" | "Assignment" | "Exam" | "Project" | "Lab" | "Other";

export interface Doubt {
  id: string;
  title: string;
  description: string;
  subject: string;
  topic: string;

  // ✅ expanded to match backend categories
  category: DoubtCategory;

  studentName: string;
  studentAvatar: string;
  studentJobTitle: string;
  studentIndustry: string;
  semester?: string;

  timestamp: string;
  status: "unanswered" | "answered" | "resolved";
  responseCount: number;

  imageUrl?: string;
  isAnonymous?: boolean;

  // ✅ used by FacultyResponseView (object, not string)
  collaborativeAnswer?: {
    content: string;
    lastUpdatedBy: string;
    lastUpdatedAt: string;
  };

  // ✅ NEW optional fields used by dashboards/metrics (backend-mapped)
  createdAtIso?: string;
  updatedAtIso?: string;

  isFaq?: boolean;
  faqMarkedBy?: string | null;
  faqMarkedAt?: string | null;

  // ✅ used for "My Doubts" filtering in Student dashboard
  authorEmail?: string | null;
}

export interface Response {
  id: string;
  doubtId: string;
  content: string;
  responderName: string;
  responderJobTitle: string;
  responderIndustry: string;
  responderType: "teacher" | "peer" | "ai";
  responderAvatar: string;
  timestamp: string;

  likes: number;
  isLiked: boolean;

  isResolved: boolean;

  helpfulCount: number;
  isHelpfulClicked: boolean;

  isFacultyVerified: boolean;
}

// Current logged-in user (simulating faculty role for testing)
export const currentUser: User = {
  id: "current-user",
  name: "Deepanshu",
  avatar: "DP",
  jobTitle: "Research Assistant",
  industry: "WILP",
  role: "faculty",
};

export const mockDoubts: Doubt[] = [
  {
    id: "1",
    title: "Understanding Quadratic Equations",
    description:
      "I am having trouble understanding how to solve quadratic equations using the quadratic formula. Can someone explain the steps clearly?",
    subject: "Mathematics",
    topic: "Algebra",
    category: "Concept",
    studentName: "Harshita Sharma",
    studentAvatar: "HS",
    studentJobTitle: "Quality Analyst at HCL",
    studentIndustry: "WILP",
    semester: "Sem 3",
    timestamp: "2 hours ago",
    status: "answered",
    responseCount: 3,
    imageUrl:
      "https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=400&h=300&fit=crop",
    collaborativeAnswer: {
      content:
        "The quadratic formula states that for any equation ax² + bx + c = 0, the solutions are x = (-b ± √(b²-4ac)) / 2a. The discriminant (b²-4ac) determines the nature of roots.",
      lastUpdatedBy: "Deepanshu (Research Assistant)",
      lastUpdatedAt: "1 hour ago",
    },
  },
  {
    id: "2",
    title: "Effective business communication strategies",
    description:
      "What are the key strategies for effective business communication in a corporate environment? How do written vs verbal communication differ in professional settings?",
    subject: "Communications",
    topic: "Business Communication",
    category: "Concept",
    studentName: "Krithika",
    studentAvatar: "KR",
    studentJobTitle: "Software Engineer at L&T",
    studentIndustry: "WILP",
    semester: "Sem 2",
    timestamp: "4 hours ago",
    status: "resolved",
    responseCount: 2,
    isAnonymous: true,
  },
  {
    id: "3",
    title: "Shannon's Communication Model explained",
    description:
      "Can you explain Shannon's communication model and its components? How does noise affect the message transmission and what are modern applications of this model?",
    subject: "Communications",
    topic: "Communication Models",
    category: "Assignment",
    studentName: "Sneha Reddy",
    studentAvatar: "SR",
    studentJobTitle: "Business Analyst at Infosys",
    studentIndustry: "WILP",
    semester: "Sem 4",
    timestamp: "6 hours ago",
    status: "answered",
    responseCount: 5,
  },
  {
    id: "4",
    title: "Integration by Parts",
    description:
      "Can someone walk me through integration by parts with a complex example? I understand the formula but struggle with application.",
    subject: "Mathematics",
    topic: "Calculus",
    category: "Exam",
    studentName: "Rahul Verma",
    studentAvatar: "RV",
    studentJobTitle: "Associate Consultant at TCS",
    studentIndustry: "WILP",
    semester: "Sem 1",
    timestamp: "1 day ago",
    status: "unanswered",
    responseCount: 0,
    imageUrl:
      "https://images.unsplash.com/photo-1509228468518-180dd4864904?w=400&h=300&fit=crop",
  },
  {
    id: "5",
    title: "Cross-cultural communication challenges",
    description:
      "What are the main challenges in cross-cultural communication in multinational teams? How can we overcome language barriers and cultural misunderstandings?",
    subject: "Communications",
    topic: "Intercultural Communication",
    category: "Concept",
    studentName: "Priya Nair",
    studentAvatar: "PN",
    studentJobTitle: "Systems Engineer at Tech Mahindra",
    studentIndustry: "WILP",
    semester: "Sem 3",
    timestamp: "1 day ago",
    status: "answered",
    responseCount: 4,
  },
];

export const mockResponses: Response[] = [
  {
    id: "1",
    doubtId: "1",
    content:
      "The quadratic formula is x = (-b ± √(b²-4ac)) / 2a. Here's how to apply it step by step: 1) Identify a, b, and c from your equation in the form ax² + bx + c = 0. 2) Substitute these values into the formula. 3) Simplify under the square root first. 4) Calculate both the positive and negative solutions.",
    responderName: "Prof. Ambatipudi Vamsidhar",
    responderJobTitle: "Department of Management",
    responderIndustry: "WILP",
    responderType: "teacher",
    responderAvatar: "AV",
    timestamp: "1 hour ago",
    likes: 12,
    isLiked: false,
    isResolved: true,
    helpfulCount: 8,
    isHelpfulClicked: false,
    isFacultyVerified: true,
  },
  {
    id: "2",
    doubtId: "1",
    content:
      "I found it helpful to practice with simple examples first. Try solving x² - 5x + 6 = 0 using the quadratic formula. Here a=1, b=-5, c=6. Working through this step by step really helped me understand the process!",
    responderName: "Aryan",
    responderJobTitle: "Data Analyst at WIPRO",
    responderIndustry: "WILP",
    responderType: "peer",
    responderAvatar: "AR",
    timestamp: "30 minutes ago",
    likes: 8,
    isLiked: true,
    isResolved: false,
    helpfulCount: 5,
    isHelpfulClicked: false,
    isFacultyVerified: false,
  },
  {
    id: "3",
    doubtId: "2",
    content:
      "Key business communication strategies: 1) Clarity & Conciseness - be direct, avoid jargon. 2) Active Listening - paraphrase and confirm understanding. 3) Written vs Verbal - written = permanent record, formal; verbal = immediate feedback. 4) Email Etiquette - clear subject line, structured body, professional tone.",
    responderName: "Preeti Parimi",
    responderJobTitle: "Research Associate",
    responderIndustry: "WILP",
    responderType: "teacher",
    responderAvatar: "PP",
    timestamp: "2 hours ago",
    likes: 15,
    isLiked: false,
    isResolved: true,
    helpfulCount: 12,
    isHelpfulClicked: false,
    isFacultyVerified: true,
  },
];

export const subjects = [
  "All Subjects",
  "Mathematics",
  "Communications",
];

export const categories = ["Concept", "Assignment", "Exam", "Project", "Lab", "Other"] as const;
