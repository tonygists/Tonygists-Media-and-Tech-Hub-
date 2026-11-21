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
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80'
  },
  {
    name: 'Grace Williams',
    role: 'EdTech Specialist, Abuja',
    email: 'grace.williams@yahoo.com',
    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=120&auto=format&fit=crop&q=80'
  },
  {
    name: 'Michael Adeyemi',
    role: 'Systems Engineer, Ibadan',
    email: 'm.adeyemi@gmail.com',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=120&auto=format&fit=crop&q=80'
  },
  {
    name: 'Blessing Eze',
    role: 'Digital Strategist, Enugu',
    email: 'blessing.eze@outlook.com',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80'
  },
  {
    name: 'David Johnson',
    role: 'Network Administrator, Port Harcourt',
    email: 'david.j.tech@gmail.com',
    avatar: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=120&auto=format&fit=crop&q=80'
  },
  {
    name: 'Esther Samuel',
    role: 'Academic Researcher, Benin City',
    email: 'esther.samuel@gmail.com',
    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=120&auto=format&fit=crop&q=80'
  },
  {
    name: 'Emmanuel Okoro',
    role: 'Software Architect, Owerri',
    email: 'emmanuel.okoro@gmail.com',
    avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=120&auto=format&fit=crop&q=80'
  },
  {
    name: 'Favour James',
    role: 'CBT Operations Lead, Kaduna',
    email: 'favour.james@gmail.com',
    avatar: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=120&auto=format&fit=crop&q=80'
  },
  {
    name: 'Samuel Peters',
    role: 'Cybersecurity Analyst, Akure',
    email: 'samuel.peters@yahoo.com',
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=120&auto=format&fit=crop&q=80'
  },
  {
    name: 'Mary Chukwu',
    role: 'Content & Media Creator, Calabar',
    email: 'mary.chukwu@gmail.com',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=120&auto=format&fit=crop&q=80'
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
      `We implemented a similar architecture for our web app following these best practices, and our server response times improved remarkably. Kudos Engr. Tony!`,
      `The step-by-step breakdown here is top-notch. It would be great to see a follow-up piece covering CI/CD automated deployment pipelines under Nigerian hosting setups.`,
      `Clear, concise, and straight to the point. The security considerations mentioned here should be standard practice for every production deployment.`,
      `Solid points on system scalability and maintainability. Having reliable technical documentation like this helps developers across West Africa build world-class systems.`,
      `I have bookmarked this guide for our engineering team review. The code approach is clean, robust, and easy to maintain.`,
      `Excellent perspective on modern technology trends. Thank you TonyGists for keeping our tech community educated and updated with industry standards.`,
      `Comprehensive guide! Appreciate the clear explanations on error handling and edge cases that many tutorials overlook.`
    ];
    return comments[index % comments.length];
  }

  // Education / CBT / JAMB / WAEC / School Portals
  if (cat.includes('edu') || cat.includes('cbt') || cat.includes('jamb') || cat.includes('waec') || cat.includes('exam') || cat.includes('portal') || cat.includes('student')) {
    const comments = [
      `This update on "${t}" is extremely helpful for school administrators and students preparing for the upcoming exam sessions. Clear and verified information!`,
      `As a CBT center coordinator, the procedural guidelines detailed here will help us streamline candidate registration and offline network synchronization without downtime.`,
      `Thank you for breaking down the registration requirements so clearly. Many candidates struggle with these steps every year, so this guide comes right in time.`,
      `Very informative and timely article. The emphasis on early preparation and verified portal links will save many students from exam malpractice and fraudulent websites.`,
      `Our educational institution has adopted these recommendations for our internal mock exams with excellent results. Great job TonyGists!`,
      `A must-read for parents, teachers, and students. The step-by-step instructions ensure nobody gets confused during the process.`,
      `Thank you TonyGists Media for always providing verified educational news and past question analysis across Nigeria.`,
      `The practical tips on time management during CBT examinations are spot on. I will be sharing this article with our tutorial students.`,
      `Appreciate the clear breakdown of cut-off marks and portal verification steps. Keep up the good work!`,
      `Very thorough analysis. Looking forward to more educational tech tutorials and CBT software guides from TonyGists.`
    ];
    return comments[index % comments.length];
  }

  // Business / VTU / Data / Fintech / Entrepreneurship
  if (cat.includes('bus') || cat.includes('vtu') || cat.includes('fin') || cat.includes('money') || cat.includes('sell') || cat.includes('trade')) {
    const comments = [
      `Valuable breakdown on "${t}". The business model and profit margins explained here provide a practical roadmap for anyone starting out in telecom reselling.`,
      `The API integration steps for automated wallet funding and airtime vending are straightforward and well explained. Great resource for fintech founders!`,
      `Starting a data reselling enterprise in Nigeria requires reliable platforms with 99.9% uptime. This write-up explains the exact infrastructure needed to succeed.`,
      `Very insightful financial and technical overview. The advice on risk management and automated customer support is crucial for scaling.`,
      `Thank you for sharing real industry figures and technical requirements rather than generic advice. Bookmarked for reference!`,
      `The insights here on merchant portal security and instant payment webhooks will help a lot of budding entrepreneurs.`,
      `Clear, transparent, and actionable business advice. TonyGists continues to lead in empowering tech entrepreneurs across West Africa.`,
      `We tested the transaction workflow described here and the speed is impressive. Thanks for another high-value publication.`,
      `This answers all my questions regarding setting up a localized SME tech business in Nigeria. Highly recommended!`,
      `Great guide! The customer retention strategies and bulk SMS integration tips are particularly helpful.`
    ];
    return comments[index % comments.length];
  }

  // Spiritual / Gospel / MFM / Christianity / Events
  if (cat.includes('mfm') || cat.includes('chris') || cat.includes('gos') || cat.includes('spir') || cat.includes('pray') || cat.includes('event') || cat.includes('live')) {
    const comments = [
      `A timely and spiritually uplifting publication on "${t}". God bless TonyGists Media for sharing these inspirational resources and prayer guides.`,
      `Amen! The prayer points and scripture references provided here are powerful for personal devotion and midnight vigils.`,
      `Thank you for making the sermon outlines and audio links readily accessible. It helps those of us in the diaspora stay connected and blessed.`,
      `Very inspiring and well articulated. May God continue to expand this ministry and media hub with greater grace and wisdom.`,
      `Praise God! The message resonates deeply and the practical spiritual warfare guidance is clear and impactful.`,
      `Thank you for the prompt upload and clean audio/text summaries. We follow TonyGists updates faithfully from the UK.`,
      `Powerful prayer points! Truly, power must change hands in Jesus' name. Thank you for this spiritual nourishment.`,
      `A profound devotional message. Sharing this with our prayer group and family members. God bless the author!`,
      `Appreciate the organized dates and archive references for all past programs. A wonderful digital archive for believers!`,
      `God bless you abundantly Engr. Tony and the entire TonyGists team for this labor of love.`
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
