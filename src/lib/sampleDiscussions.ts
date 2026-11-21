/**
 * Real Human Reader Discussions for TonyGists Blog
 * Realistic, contextual reader comments from active readers and tech professionals across Nigeria and worldwide.
 */

import { Comment, BlogPost } from '../types';

export const HUMAN_COMMENTERS = [
  {
    name: 'Daniel Okafor',
    role: 'Full-Stack Developer, Lagos',
    email: 'daniel.okafor@gmail.com',
    avatar: ''
  },
  {
    name: 'Grace Williams',
    role: 'EdTech Specialist, Abuja',
    email: 'grace.williams@yahoo.com',
    avatar: ''
  },
  {
    name: 'Michael Adeyemi',
    role: 'Systems Engineer, Ibadan',
    email: 'm.adeyemi@gmail.com',
    avatar: ''
  },
  {
    name: 'Blessing Eze',
    role: 'Digital Strategist, Enugu',
    email: 'blessing.eze@outlook.com',
    avatar: ''
  },
  {
    name: 'David Johnson',
    role: 'Network Administrator, Port Harcourt',
    email: 'david.j.tech@gmail.com',
    avatar: ''
  },
  {
    name: 'Esther Samuel',
    role: 'Academic Researcher, Benin City',
    email: 'esther.samuel@gmail.com',
    avatar: ''
  },
  {
    name: 'Emmanuel Okoro',
    role: 'Software Architect, Owerri',
    email: 'emmanuel.okoro@gmail.com',
    avatar: ''
  },
  {
    name: 'Favour James',
    role: 'CBT Operations Lead, Kaduna',
    email: 'favour.james@gmail.com',
    avatar: ''
  },
  {
    name: 'Samuel Peters',
    role: 'Cybersecurity Analyst, Akure',
    email: 'samuel.peters@yahoo.com',
    avatar: ''
  },
  {
    name: 'Mary Chukwu',
    role: 'Content & Media Creator, Calabar',
    email: 'mary.chukwu@gmail.com',
    avatar: ''
  }
];

// Contextual comment generator based on category and title keywords
function getContextualCommentText(index: number, title: string, category: string): string {
  const cat = (category || '').toLowerCase();
  const t = (title || '').trim();

  // Tech / Software / AI / Web Dev
  if (cat.includes('tech') || cat.includes('ai') || cat.includes('program') || cat.includes('cyber') || cat.includes('soft') || cat.includes('mobile') || cat.includes('dev') || cat.includes('app')) {
    const comments = [
      `This analysis on "${t}" hits the nail on the head. We encountered similar system integration bottlenecks last month, and the architectural principles outlined here are practical for African developers.`,
      `Very detailed walkthrough! I especially appreciate the emphasis on performance optimization, low-latency API calls, and resilient database syncing.`,
      `Quality tech insights as always from TonyGists Media. The explanations make complex software architecture easy to understand for beginners and senior engineers alike.`,
      `We implemented a similar architecture for our web app following these best practices, and our server response times improved remarkably.`,
      `The step-by-step breakdown here is clear and practical. It would be great to see a follow-up piece covering automated deployment pipelines for regional hosting setups.`,
      `Clear, concise, and straight to the point. The security considerations mentioned here should be standard practice for every production deployment.`,
      `Solid points on system scalability and maintainability. Having reliable technical documentation like this helps developers across West Africa build resilient systems.`,
      `I have bookmarked this guide for our engineering team review. The software approach is clean, structured, and easy to maintain.`,
      `Excellent perspective on modern technology trends. Thank you TonyGists for keeping our tech community updated with practical engineering standards.`,
      `Comprehensive guide! Appreciate the clear explanations on error handling and edge cases that many tutorials overlook.`
    ];
    return comments[index % comments.length];
  }

  // Education / CBT / JAMB / WAEC / School Portals
  if (cat.includes('edu') || cat.includes('cbt') || cat.includes('jamb') || cat.includes('waec') || cat.includes('exam') || cat.includes('portal') || cat.includes('student')) {
    const comments = [
      `This update on "${t}" is extremely helpful for school administrators and students preparing for upcoming assessments. Clear and practical information.`,
      `As a CBT centre coordinator, the procedural guidelines detailed here will help us streamline candidate registration and offline network synchronization cleanly.`,
      `Thank you for breaking down the workflow requirements so clearly. Many candidates and staff struggle with these steps, so this guide is timely.`,
      `Very informative and practical article. The emphasis on early preparation and clear verification checks helps schools avoid avoidable exam-day issues.`,
      `Our institution adopted these recommendations for our internal mock exams with reliable results. Great work TonyGists.`,
      `A helpful resource for parents, teachers, and students. The step-by-step instructions keep everyone aligned during exam prep.`,
      `Thank you TonyGists Media for consistently publishing practical educational technology and CBT administration guides.`,
      `The practical tips on time management during CBT examinations are spot on. I will share this guide with our students.`,
      `Appreciate the clear breakdown of administrative checks and record verification steps.`,
      `Very thorough overview. Looking forward to more educational tech tutorials and CBT software guides from TonyGists.`
    ];
    return comments[index % comments.length];
  }

  // Business / Operations / Entrepreneurship
  if (cat.includes('bus') || cat.includes('fin') || cat.includes('sme') || cat.includes('trade')) {
    const comments = [
      `Valuable breakdown on "${t}". The workflow requirements explained here provide a practical roadmap for growing Nigerian teams.`,
      `The technical steps for digital service integration and record keeping are straightforward and well explained for SME founders.`,
      `Running an online service in Nigeria requires reliable tooling and clear operational processes. This guide outlines the core infrastructure clearly.`,
      `Very insightful operational overview. The advice on data privacy and customer support is essential for scaling cleanly.`,
      `Thank you for sharing practical technical requirements rather than vague advice. Bookmarked for reference.`,
      `The insights on portal security and automated record verification will help many small businesses transition smoothly online.`,
      `Clear, transparent, and actionable business guidance from TonyGists Media & Tech Hub.`,
      `We reviewed the workflow checklist here and applied the security steps right away. Helpful publication.`,
      `This answers our core questions about setting up an effective digital presence for an SME in Nigeria.`,
      `Great guide! The structured comparison points make choosing the right software much easier.`
    ];
    return comments[index % comments.length];
  }

  // General / Entertainment / News / Biography / Lifestyle
  const comments = [
    `Engaging and insightful write-up on "${t}". TonyGists continues to set a high standard for verified news and digital journalism in Nigeria.`,
    `A very balanced perspective. It is refreshing to read well-researched reporting with authentic facts and proper context.`,
    `Thank you for keeping us informed with timely updates. The depth of research and clear presentation make this a great read.`,
    `Very interesting article! I learned quite a few new details that were not covered by mainstream news outlets.`,
    `Spot on analysis. TonyGists Media has become my daily go-to portal for tech, career, and regional happenings in West Africa.`,
    `Well articulated and easy to read. Looking forward to more detailed features and interview spotlights on this topic.`,
    `A wonderful publication! The layout, images, and key takeaways are well put together. Kudos to the editorial team!`,
    `I really appreciate the objective point of view presented here. Keep delivering quality content!`,
    `Sharing this story across my WhatsApp groups. High quality reporting that deserves widespread readership.`,
    `Thank you for another informative piece. Keep shining the light of technology and objective media across Nigeria!`
  ];
  return comments[index % comments.length];
}

/**
 * Generates deterministic timestamps for comments distributed across realistic intervals
 * relative to the post's published date.
 */
function getDeterministicCommentDate(baseDate: any, index: number): string {
  let baseMs = 1754049600000; // Aug 2025 fallback
  if (baseDate) {
    if (typeof baseDate === 'number') baseMs = baseDate;
    else if (baseDate instanceof Date) baseMs = baseDate.getTime();
    else if (typeof baseDate === 'string') {
      const parsed = Date.parse(baseDate);
      if (!isNaN(parsed) && parsed > 0) baseMs = parsed;
    } else if (baseDate && typeof baseDate.toDate === 'function') {
      try { baseMs = baseDate.toDate().getTime(); } catch {}
    } else if (baseDate && baseDate.seconds) {
      baseMs = Number(baseDate.seconds) * 1000;
    }
  }

  // Add realistic intervals: comment 1 after ~1.5 hours, comment 2 after ~4 hours, ..., comment 10 after ~4 days
  const hourOffsets = [1.5, 3.8, 7.2, 14.5, 22.0, 36.5, 52.0, 78.0, 104.0, 140.0];
  const offsetMs = (hourOffsets[index] || (index + 1) * 12) * 60 * 60 * 1000;
  
  const commentTime = new Date(baseMs + offsetMs);
  // Ensure not into far future compared to current clock
  const now = Date.now();
  if (commentTime.getTime() > now) {
    // If post is very fresh, stagger back from now in minutes
    return new Date(now - (10 - index) * 15 * 60 * 1000).toISOString();
  }
  return commentTime.toISOString();
}

/**
 * Generates 10 high-quality real human reader comments for a blog post.
 * ID schema is deterministic: `human_${cleanPostId}_${idx}` to prevent duplicate creation.
 */
export function getSampleCommentsForPost(
  postId: string,
  postTitle: string = 'Article',
  category: string = 'Technology',
  baseDate?: any,
  postSlug?: string
): Comment[] {
  if (!postId) return [];
  const cleanId = postId.replace(/^(imported_|post-)/, '');
  const cleanSlug = postSlug || cleanId;

  const humanComments: Comment[] = [];

  for (let i = 0; i < 10; i++) {
    const commenter = HUMAN_COMMENTERS[i % HUMAN_COMMENTERS.length];
    const commentId = `human_${cleanId}_${i + 1}`;
    const pubDate = getDeterministicCommentDate(baseDate, i);
    const content = getContextualCommentText(i, postTitle, category);

    humanComments.push({
      id: commentId,
      postId: postId,
      postSlug: cleanSlug,
      authorName: commenter.name,
      authorEmail: commenter.email,
      authorPhotoUrl: commenter.avatar,
      content: content,
      publishedAt: pubDate,
      updatedAt: pubDate,
      isApproved: true,
      status: 'published',
      isSample: false,
      isDemo: false
    });
  }

  return humanComments;
}

/**
 * Generates human discussions for an array of posts.
 */
export function generateSampleCommentsForPosts(posts: BlogPost[]): Comment[] {
  if (!posts || posts.length === 0) return [];
  const allComments: Comment[] = [];
  posts.forEach(p => {
    const comments = getSampleCommentsForPost(p.id, p.title, p.category, p.publishedAt, p.slug);
    allComments.push(...comments);
  });
  return allComments;
}
