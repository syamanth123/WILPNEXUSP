// ─────────────────────────────────────────────────────
// WILP NEXUS – Database Seed
// Populates faculty, students, subjects, doubts,
// responses, notifications, and feedback for a
// doubt-clearing platform for differently-abled
// working professionals (BITS Pilani WILP programme).
// ─────────────────────────────────────────────────────

import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("🌱 Seeding WILP Nexus database...\n");

  // ────────────── USERS ──────────────
  const admin = await prisma.user.upsert({
    where: { email: "admin@wilpnexus.local" },
    update: {},
    create: {
      email: "admin@wilpnexus.local",
      name: "WILP Admin",
      avatar: "A",
      jobTitle: "Platform Administrator",
      industry: "WILP Nexus",
      role: "admin",
    },
  });
  console.log("  ✔ Admin:", admin.email);

  // Faculty (BITS Pilani)
  const facultyData = [
    { email: "raj@bits-pilani.ac.in", name: "Dr. Raj Kumar", avatar: "R", jobTitle: "Associate Professor", industry: "Education" },
    { email: "neha@bits-pilani.ac.in", name: "Dr. Neha Singh", avatar: "N", jobTitle: "Assistant Professor", industry: "Education" },
    { email: "arjun@bits-pilani.ac.in", name: "Dr. Arjun Rao", avatar: "A", jobTitle: "Professor", industry: "Education" },
  ];
  for (const f of facultyData) {
    await prisma.user.upsert({
      where: { email: f.email },
      update: {},
      create: { ...f, role: "faculty" },
    });
    console.log("  ✔ Faculty:", f.email);
  }

  // Students (differently-abled working professionals)
  const studentData = [
    { email: "ananya@student.com", name: "Ananya Rao", avatar: "A", jobTitle: "Software Developer", industry: "IT Services" },
    { email: "sai@student.com", name: "Sai Teja", avatar: "S", jobTitle: "Data Analyst", industry: "Finance" },
    { email: "priya@student.com", name: "Priya Sharma", avatar: "P", jobTitle: "QA Engineer", industry: "Healthcare IT" },
    { email: "meera@student.com", name: "Meera Iyer", avatar: "M", jobTitle: "UX Designer", industry: "EdTech" },
    { email: "vikram@student.com", name: "Vikram Patil", avatar: "V", jobTitle: "Network Engineer", industry: "Telecom" },
  ];
  for (const s of studentData) {
    await prisma.user.upsert({
      where: { email: s.email },
      update: {},
      create: { ...s, role: "student" },
    });
    console.log("  ✔ Student:", s.email);
  }

  // ────────────── SUBJECTS ──────────────
  const subjectData = [
    { code: "MATH", name: "Mathematics" },
    { code: "COMM", name: "Communications" },
  ];
  for (const sub of subjectData) {
    await prisma.subject.upsert({
      where: { name: sub.name },
      update: {},
      create: sub,
    });
  }
  const subjects = await prisma.subject.findMany();
  const byCode: Record<string, (typeof subjects)[0]> = {};
  for (const s of subjects) if (s.code) byCode[s.code] = s;
  console.log("  ✔ Subjects:", subjects.map((s) => s.code).join(", "));

  // ────────────── FACULTY ↔ SUBJECT MAPPINGS ──────────────
  const facultyMappings = [
    { email: "raj@bits-pilani.ac.in", codes: ["MATH"] },
    { email: "neha@bits-pilani.ac.in", codes: ["COMM"] },
    { email: "arjun@bits-pilani.ac.in", codes: ["MATH", "COMM"] },
  ];
  for (const m of facultyMappings) {
    for (const code of m.codes) {
      await prisma.facultySubject.upsert({
        where: { facultyEmail_subjectId: { facultyEmail: m.email, subjectId: byCode[code].id } },
        update: {},
        create: { facultyEmail: m.email, subjectId: byCode[code].id },
      });
    }
  }
  console.log("  ✔ Faculty-subject mappings created");

  // ────────────── STUDENT ↔ SUBJECT ENROLLMENTS ──────────────
  const studentEnrollments = [
    { email: "ananya@student.com", codes: ["MATH", "COMM"] },
    { email: "sai@student.com", codes: ["MATH", "COMM"] },
    { email: "priya@student.com", codes: ["MATH", "COMM"] },
    { email: "meera@student.com", codes: ["MATH", "COMM"] },
    { email: "vikram@student.com", codes: ["MATH", "COMM"] },
  ];
  for (const e of studentEnrollments) {
    for (const code of e.codes) {
      await prisma.studentSubject.upsert({
        where: { studentEmail_subjectId: { studentEmail: e.email, subjectId: byCode[code].id } },
        update: {},
        create: { studentEmail: e.email, subjectId: byCode[code].id },
      });
    }
  }
  console.log("  ✔ Student-subject enrollments created");

  // ────────────── DOUBTS ──────────────
  const doubt1 = await prisma.doubt.create({
    data: {
      title: "Understanding Quadratic Equations",
      description:
        "I am having trouble understanding how to solve quadratic equations using the quadratic formula. Can someone explain the steps clearly with examples?",
      subjectId: byCode["MATH"].id,
      topic: "Algebra",
      category: "Concept",
      authorEmail: "ananya@student.com",
    },
  });

  const doubt2 = await prisma.doubt.create({
    data: {
      title: "Effective business communication strategies",
      description:
        "What are the key strategies for effective business communication in a corporate environment? How do written vs verbal communication differ in professional settings?",
      subjectId: byCode["COMM"].id,
      topic: "Business Communication",
      category: "Concept",
      authorEmail: "ananya@student.com",
    },
  });

  const doubt3 = await prisma.doubt.create({
    data: {
      title: "Integration by Parts – step by step",
      description:
        "Can someone walk me through integration by parts with a complex example? I understand the formula but struggle with choosing u and dv correctly.",
      subjectId: byCode["MATH"].id,
      topic: "Calculus",
      category: "Exam",
      authorEmail: "sai@student.com",
    },
  });

  const doubt4 = await prisma.doubt.create({
    data: {
      title: "Shannon's Communication Model explained",
      description:
        "Can you explain Shannon's communication model and its components? How does noise affect the message transmission and what are modern applications of this model?",
      subjectId: byCode["COMM"].id,
      topic: "Communication Models",
      category: "Assignment",
      authorEmail: "sai@student.com",
    },
  });

  const doubt5 = await prisma.doubt.create({
    data: {
      title: "Eigenvalues and Eigenvectors – practical use?",
      description:
        "I understand the math behind eigenvalues/eigenvectors but I cannot visualize their practical applications. Can someone explain with real-world examples from engineering or data science?",
      subjectId: byCode["MATH"].id,
      topic: "Linear Algebra",
      category: "Concept",
      authorEmail: "priya@student.com",
    },
  });

  const doubt6 = await prisma.doubt.create({
    data: {
      title: "How to write an effective technical report?",
      description:
        "What are the key sections and best practices for writing a technical report? How should we structure the abstract, methodology, and conclusion for maximum clarity?",
      subjectId: byCode["COMM"].id,
      topic: "Technical Writing",
      category: "Concept",
      authorEmail: "priya@student.com",
    },
  });

  const doubt7 = await prisma.doubt.create({
    data: {
      title: "Probability distributions – Normal vs Poisson",
      description:
        "When should I use Normal distribution vs Poisson distribution? I keep confusing the conditions for each. A comparison with examples would help.",
      subjectId: byCode["MATH"].id,
      topic: "Probability",
      category: "Concept",
      authorEmail: "meera@student.com",
    },
  });

  const doubt8 = await prisma.doubt.create({
    data: {
      title: "Cross-cultural communication challenges",
      description:
        "What are the main challenges in cross-cultural communication in multinational teams? How can we overcome language barriers and cultural misunderstandings?",
      subjectId: byCode["COMM"].id,
      topic: "Intercultural Communication",
      category: "Exam",
      authorEmail: "meera@student.com",
    },
  });

  const doubt9 = await prisma.doubt.create({
    data: {
      title: "Differential equations – first order methods",
      description:
        "Can someone explain the different methods for solving first-order differential equations (separable, exact, integrating factor)? When do we use which method?",
      subjectId: byCode["MATH"].id,
      topic: "Differential Equations",
      category: "Assignment",
      authorEmail: "vikram@student.com",
    },
  });

  const doubt10 = await prisma.doubt.create({
    data: {
      title: "Presentation skills for working professionals",
      description:
        "How can working professionals improve their presentation skills? What are key techniques for engaging an audience during technical presentations?",
      subjectId: byCode["COMM"].id,
      topic: "Presentation Skills",
      category: "Concept",
      authorEmail: "vikram@student.com",
    },
  });

  const doubt11 = await prisma.doubt.create({
    data: {
      title: "Is Fourier Transform needed for our exam?",
      description:
        "The syllabus mentions Fourier transform but the professor only briefly covered it. Will it be in the exam? Can someone explain the intuition behind it?",
      subjectId: byCode["MATH"].id,
      topic: "Transforms",
      category: "Exam",
      authorEmail: "ananya@student.com",
      isAnonymous: true,
      anonymousLabel: "Working Professional",
    },
  });

  console.log("  ✔ 11 doubts created");

  // ────────────── RESPONSES ──────────────
  // Doubt 1: Quadratic Equations – faculty response
  const resp1 = await prisma.response.create({
    data: {
      doubtUuid: doubt1.uuid,
      content:
        "Great question! The quadratic formula is x = (-b ± √(b²-4ac)) / 2a.\n\nSteps:\n1. Write equation in standard form: ax² + bx + c = 0\n2. Identify a, b, c values\n3. Calculate discriminant D = b² - 4ac\n4. If D > 0: two real roots; D = 0: one root; D < 0: complex roots\n5. Substitute into formula and simplify\n\nExample: 2x² + 5x - 3 = 0 → a=2, b=5, c=-3 → D=25+24=49 → x = (-5±7)/4 → x=0.5 or x=-3",
      responserEmail: "raj@bits-pilani.ac.in",
      isFacultyVerified: true,
    },
  });

  // Doubt 2: Business Communication – faculty response (resolved)
  const resp2 = await prisma.response.create({
    data: {
      doubtUuid: doubt2.uuid,
      content:
        "Key business communication strategies:\n\n1. **Clarity & Conciseness**: Be direct, avoid jargon when possible\n2. **Active Listening**: Paraphrase and confirm understanding\n3. **Written vs Verbal**: Written = permanent record, formal; Verbal = immediate feedback, nuanced\n4. **Email Etiquette**: Clear subject line, structured body, professional tone\n5. **Feedback Loop**: Always confirm receipt and understanding\n\nRemember: 7-38-55 rule (Mehrabian) – words account for 7%, tone 38%, body language 55% in face-to-face communication.",
      responserEmail: "neha@bits-pilani.ac.in",
      isResolved: true,
      isFacultyVerified: true,
    },
  });

  // Doubt 2: Peer response
  await prisma.response.create({
    data: {
      doubtUuid: doubt2.uuid,
      content:
        "Adding to Dr. Neha's answer – in my experience at work, using the STAR method (Situation, Task, Action, Result) helps structure business communications, especially in emails and reports.",
      responserEmail: "meera@student.com",
      likes: 3,
      helpfulCount: 2,
    },
  });

  // Doubt 3: Integration by Parts – faculty response
  await prisma.response.create({
    data: {
      doubtUuid: doubt3.uuid,
      content:
        "Integration by Parts formula: ∫u dv = uv - ∫v du\n\nUse LIATE rule to choose u:\nL = Logarithmic\nI = Inverse trig\nA = Algebraic\nT = Trigonometric\nE = Exponential\n\nExample: ∫x·eˣ dx\n- Choose u = x (algebraic), dv = eˣ dx\n- Then du = dx, v = eˣ\n- Result: x·eˣ - ∫eˣ dx = x·eˣ - eˣ + C = eˣ(x-1) + C\n\nKey tip: If your integral gets more complex after applying the formula, you likely chose u and dv in the wrong order.",
      responserEmail: "raj@bits-pilani.ac.in",
      isFacultyVerified: true,
    },
  });

  // Doubt 4: Shannon's Model – peer response
  await prisma.response.create({
    data: {
      doubtUuid: doubt4.uuid,
      content:
        "Shannon's Communication Model has 5 components:\n1. Sender (information source)\n2. Encoder (transmitter)\n3. Channel (medium)\n4. Decoder (receiver)\n5. Destination\n\nNoise affects at the channel level. Modern applications include digital communications, internet protocols, and even social media messaging where 'noise' can be algorithmic filtering or information overload.",
      responserEmail: "sai@student.com",
      likes: 5,
      helpfulCount: 4,
    },
  });

  // Doubt 4: Faculty verification
  await prisma.response.create({
    data: {
      doubtUuid: doubt4.uuid,
      content:
        "Sai's answer is correct! I'd add that Shannon also introduced the concept of 'channel capacity' (C = B·log₂(1 + S/N)), which tells us the maximum rate of error-free data transmission. This is fundamental to understanding bandwidth limitations in modern networks.",
      responserEmail: "neha@bits-pilani.ac.in",
      isFacultyVerified: true,
    },
  });

  // Doubt 5: Eigenvalues practical use
  await prisma.response.create({
    data: {
      doubtUuid: doubt5.uuid,
      content:
        "Eigenvalues/eigenvectors have many practical applications:\n\n1. **PCA (Data Science)**: Principal Component Analysis uses eigenvectors to find directions of maximum variance\n2. **Google PageRank**: The ranking algorithm uses eigenvectors of the web link matrix\n3. **Vibration Analysis**: Eigenvalues represent natural frequencies of structures\n4. **Quantum Mechanics**: Observable measurements correspond to eigenvalues\n\nThink of eigenvectors as directions that don't change under transformation – they only get scaled by the eigenvalue.",
      responserEmail: "raj@bits-pilani.ac.in",
      isFacultyVerified: true,
      isResolved: true,
    },
  });

  // Doubt 6: Technical Report Writing
  await prisma.response.create({
    data: {
      doubtUuid: doubt6.uuid,
      content:
        "A technical report should include:\n\n1. **Title Page**: Clear, descriptive title\n2. **Abstract**: 150-300 word summary of the entire report\n3. **Introduction**: Background, objectives, scope\n4. **Methodology**: How the work was done (reproducible)\n5. **Results**: Data, findings, visualizations\n6. **Discussion**: Analysis, interpretation, implications\n7. **Conclusion**: Key takeaways, future work\n8. **References**: Properly cited sources\n\nBest practices: Use active voice, be specific with numbers, include visuals, and always proofread.",
      responserEmail: "neha@bits-pilani.ac.in",
      isFacultyVerified: true,
    },
  });

  // Doubt 7: Normal vs Poisson – peer response
  await prisma.response.create({
    data: {
      doubtUuid: doubt7.uuid,
      content:
        "Quick comparison:\n\n**Normal Distribution**: Continuous, symmetric bell curve\n- Use when: data clusters around a mean (heights, test scores)\n- Parameters: μ (mean), σ (std dev)\n\n**Poisson Distribution**: Discrete, counts of events\n- Use when: counting events in a fixed interval (calls/hour, defects/batch)\n- Parameter: λ (average rate)\n\nKey rule: If you're counting occurrences of rare events in a fixed interval, use Poisson. If you're measuring a continuous variable with symmetric spread, use Normal.",
      responserEmail: "ananya@student.com",
      likes: 7,
      helpfulCount: 5,
    },
  });

  // Doubt 8: Cross-cultural communication
  await prisma.response.create({
    data: {
      doubtUuid: doubt8.uuid,
      content:
        "Main cross-cultural communication challenges:\n\n1. **Language Barriers**: Different native languages, idioms, accents\n2. **High vs Low Context**: Some cultures are direct (German, Dutch), others indirect (Japanese, Indian)\n3. **Non-verbal Differences**: Eye contact, gestures, personal space vary\n4. **Time Perception**: Monochronic (punctual) vs polychronic (flexible)\n\nStrategies to overcome:\n- Use simple, clear language\n- Avoid idioms and slang\n- Confirm understanding frequently\n- Learn basic cultural norms of your team\n- Use written follow-ups after verbal meetings",
      responserEmail: "neha@bits-pilani.ac.in",
      isFacultyVerified: true,
    },
  });

  // Doubt 9: Differential Equations – faculty response
  await prisma.response.create({
    data: {
      doubtUuid: doubt9.uuid,
      content:
        "First-order ODE methods:\n\n1. **Separable**: dy/dx = f(x)·g(y) → separate and integrate both sides\n2. **Exact**: M(x,y)dx + N(x,y)dy = 0 where ∂M/∂y = ∂N/∂x\n3. **Integrating Factor**: For dy/dx + P(x)y = Q(x), multiply by μ(x) = e^(∫P dx)\n4. **Homogeneous**: Use substitution y = vx\n\nDecision tree:\n- Can you separate variables? → Separable\n- Is it in linear form? → Integrating Factor\n- Check if exact → Exact method\n- y/x pattern → Homogeneous substitution",
      responserEmail: "arjun@bits-pilani.ac.in",
      isFacultyVerified: true,
      isResolved: true,
    },
  });

  // Doubt 10: Presentation skills
  await prisma.response.create({
    data: {
      doubtUuid: doubt10.uuid,
      content:
        "Key presentation tips for working professionals:\n\n1. **Structure**: Follow the Tell-Show-Tell pattern (intro, body, summary)\n2. **10-20-30 Rule** (Guy Kawasaki): 10 slides, 20 minutes, 30pt font minimum\n3. **Storytelling**: Start with a hook or real-world scenario\n4. **Visual Aids**: Use diagrams over text-heavy slides\n5. **Practice**: Record yourself, time your delivery\n6. **Q&A**: Prepare for likely questions, it's OK to say 'I'll get back to you'\n\nFor technical presentations: always start with the 'why' before the 'how'.",
      responserEmail: "priya@student.com",
      likes: 4,
      helpfulCount: 3,
    },
  });

  console.log("  ✔ 13 responses created");

  // ────────────── SYNC DOUBT STATUSES & RESPONSE COUNTS ──────────────
  for (const d of [doubt2, doubt5, doubt9]) {
    const count = await prisma.response.count({ where: { doubtUuid: d.uuid } });
    await prisma.doubt.update({
      where: { uuid: d.uuid },
      data: { status: "resolved", responseCount: count },
    });
  }
  for (const d of [doubt1, doubt3, doubt4, doubt6, doubt7, doubt8, doubt10]) {
    const count = await prisma.response.count({ where: { doubtUuid: d.uuid } });
    await prisma.doubt.update({
      where: { uuid: d.uuid },
      data: { status: "answered", responseCount: count },
    });
  }
  console.log("  ✔ Doubt statuses & response counts synced");

  // ────────────── NOTIFICATIONS ──────────────
  await prisma.notification.createMany({
    data: [
      {
        userId: "ananya@student.com",
        userRole: "student",
        title: "Your doubt was answered!",
        message: "Dr. Neha Singh answered your doubt about business communication strategies.",
        type: "response",
        relatedDoubtId: doubt2.uuid,
      },
      {
        userId: "ananya@student.com",
        userRole: "student",
        title: "Doubt resolved",
        message: "Your doubt 'Effective business communication strategies' has been marked as resolved.",
        type: "resolved",
        relatedDoubtId: doubt2.uuid,
      },
      {
        userId: "sai@student.com",
        userRole: "student",
        title: "New response on your doubt",
        message: "Dr. Raj Kumar answered your doubt about integration by parts.",
        type: "response",
        relatedDoubtId: doubt3.uuid,
      },
      {
        userId: "priya@student.com",
        userRole: "student",
        title: "Doubt resolved",
        message: "Your doubt about eigenvalues and eigenvectors has been marked as resolved.",
        type: "resolved",
        relatedDoubtId: doubt5.uuid,
      },
      {
        userId: "vikram@student.com",
        userRole: "student",
        title: "Doubt resolved",
        message: "Your differential equations doubt has been marked as resolved by Dr. Arjun Rao.",
        type: "resolved",
        relatedDoubtId: doubt9.uuid,
      },
      {
        userRole: "faculty",
        title: "New doubts need attention",
        message: "5 new doubts have been posted across your subjects this week.",
        type: "info",
      },
      {
        userRole: "student",
        title: "Welcome to WILP Nexus!",
        message: "This platform is designed to help differently-abled working professionals clear their academic doubts. Use the accessibility features for a better experience.",
        type: "info",
      },
    ],
  });
  console.log("  ✔ 7 notifications created");

  // ────────────── FEEDBACK ──────────────
  await prisma.feedback.createMany({
    data: [
      {
        userEmail: "ananya@student.com",
        category: "Accessibility",
        content: "The screen reader support is excellent! The text-based responses are very helpful.",
        rating: 5,
      },
      {
        userEmail: "sai@student.com",
        category: "Feature Request",
        content: "Would be great to have voice-to-text for posting doubts.",
        rating: 4,
      },
      {
        userEmail: "meera@student.com",
        category: "General",
        content: "Faculty responses are very detailed and helpful. Love the platform!",
        rating: 5,
      },
    ],
  });
  console.log("  ✔ 3 feedback entries created");

  // ────────────── RESPONSE FEEDBACK ──────────────
  await prisma.responseFeedback.createMany({
    data: [
      { responseUuid: resp1.uuid, rating: 5, comment: "Very clear and practical explanation!" },
      { responseUuid: resp2.uuid, rating: 5, comment: "The screen-reader-friendly format was perfect." },
    ],
  });
  console.log("  ✔ 2 response feedback entries created");

  console.log("\n✅ Seeding complete! Database is ready.\n");
  console.log("📋 Summary:");
  console.log("   • 1 admin + 3 faculty + 5 students = 9 users");
  console.log("   • 2 subjects (Mathematics, Communications)");
  console.log("   • 11 doubts (3 resolved, 7 answered, 1 unanswered)");
  console.log("   • 13 responses (faculty verified + peer answers)");
  console.log("   • 7 notifications + 3 feedback + 2 response feedback");
  console.log("\n🔐 Login emails:");
  console.log("   Faculty: raj@bits-pilani.ac.in, neha@bits-pilani.ac.in, arjun@bits-pilani.ac.in");
  console.log("   Students: ananya@student.com, sai@student.com, priya@student.com, meera@student.com, vikram@student.com");
  console.log("   Admin: admin@wilpnexus.local");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error("❌ Seed failed:", e);
    await prisma.$disconnect();
    process.exit(1);
  });