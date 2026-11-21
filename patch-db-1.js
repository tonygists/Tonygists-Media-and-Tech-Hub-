const fs = require('fs');
let code = fs.readFileSync('src/lib/db.ts', 'utf8');

// Replace fetchBlogPosts
const fetchBlogPostsStart = code.indexOf('export async function fetchBlogPosts(');
const fetchBlogPostsEnd = code.indexOf('export async function fetchSingleBlogPost(');

const newFetchBlogPosts = `export async function fetchBlogPosts(filterCategory?: string, includeFuture: boolean = false, includeDrafts: boolean = false): Promise<BlogPost[]> {
  const mergedMap = new Map<string, BlogPost>();

  // Fetch posts from local Firestore collection safely
  try {
    let q = query(collection(db, COLL_POSTS), orderBy('publishedAt', 'desc'));
    if (filterCategory && filterCategory !== 'All') {
      q = query(collection(db, COLL_POSTS), where('category', '==', filterCategory), orderBy('publishedAt', 'desc'));
    }
    const snap = await safeGetDocs(q, 3000);
    if (snap) {
      snap.forEach((d: any) => {
        const p = { id: d.id, ...d.data() } as BlogPost;
        if (!includeDrafts && p.status !== 'published') return;
        mergedMap.set(p.id, p);
      });
    }
  } catch (fsErr: any) {
    console.warn("[Firestore Read] Notice reading posts collection:", fsErr?.message || fsErr);
  }

  const mergedList = Array.from(mergedMap.values());

  // Universal timestamp parser and sorting
  const getMs = (dateVal: any): number => parseToMs(dateVal);

  let resultList = mergedList;
  if (!includeFuture) {
    const now = Date.now() + 24 * 60 * 60 * 1000; // 24h grace period for same-day publication & clock drift
    resultList = resultList.filter(p => getMs(p.publishedAt) <= now);
  }

  resultList.sort((a, b) => getMs(b.publishedAt) - getMs(a.publishedAt));

  return resultList;
}

`;

code = code.substring(0, fetchBlogPostsStart) + newFetchBlogPosts + code.substring(fetchBlogPostsEnd);
fs.writeFileSync('src/lib/db.ts', code);
