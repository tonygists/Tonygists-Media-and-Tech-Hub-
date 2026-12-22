/**
 * Editorial Discussion Starters Adapter
 *
 * Fictional visitor personas have been removed permanently.
 * All automated discussion starters are content-aware prompts strictly attributed
 * to the "Tonygists Editorial Team".
 */

import { Comment, BlogPost } from '../types';
import {
  generateEditorialDiscussionStarters,
  DEFAULT_STARTERS_PER_POST
} from './editorialDiscussions';

export const HUMAN_COMMENTERS: Array<{ name: string; role: string; email: string; avatar: string }> = [];

/**
 * Generates content-aware editorial discussion starters for a blog post.
 * Strictly attributed to "Tonygists Editorial Team" with zero fictional visitors.
 */
export function getSampleCommentsForPost(
  postId: string,
  postTitle: string = 'Article',
  category: string = 'Technology',
  baseDate?: any,
  postSlug?: string,
  content: string = '',
  count: number = DEFAULT_STARTERS_PER_POST
): Comment[] {
  return generateEditorialDiscussionStarters(
    {
      id: postId,
      slug: postSlug || postId,
      title: postTitle,
      category,
      publishedAt: baseDate,
      content
    },
    count
  );
}

/**
 * Generates editorial discussion starters for an array of posts.
 */
export function generateSampleCommentsForPosts(
  posts: BlogPost[],
  count: number = DEFAULT_STARTERS_PER_POST
): Comment[] {
  if (!posts || posts.length === 0) return [];
  const allComments: Comment[] = [];
  posts.forEach(p => {
    allComments.push(...generateEditorialDiscussionStarters(p, count));
  });
  return allComments;
}
