const fs = require('fs');
let code = fs.readFileSync('src/lib/db.ts', 'utf8');

const fetchSingleBlogPostStart = code.indexOf('export async function fetchSingleBlogPost(');
const saveBlogPostStart = code.indexOf('export async function saveBlogPost(');

const newContent = `export async function fetchSingleBlogPost(id: string): Promise<BlogPost | null> {
  if (!id) return null;
  const decodedId = decodeURIComponent(id);

  // C. Try Firestore read safely by doc ID
  try {
    const docRef = doc(db, COLL_POSTS, decodedId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const post = { id: snap.id, ...snap.data() } as BlogPost;
      if (post.status === 'published' || post.status === undefined) {
        return post;
      }
    }
  } catch (fsErr) {
    console.warn(\`[Single post lookup] Direct doc read skipped for "\${decodedId}":\`, fsErr);
  }

  // D. Query Firestore by slug if direct doc ID read yielded no result
  try {
    const qSlug = query(collection(db, COLL_POSTS), where('slug', '==', decodedId));
    const snapSlug = await getDocs(qSlug);
    if (!snapSlug.empty) {
      const docSnap = snapSlug.docs[0];
      const post = { id: docSnap.id, ...docSnap.data() } as BlogPost;
      if (post.status === 'published' || post.status === undefined) {
        return post;
      }
    }
  } catch (qErr) {
    console.warn(\`[Single post lookup] Slug query skipped for "\${decodedId}":\`, qErr);
  }

  return null;
}

export function subscribeToBlogPosts(callback: (posts: BlogPost[]) => void, filterCategory?: string, includeFuture: boolean = false, includeDrafts: boolean = false): () => void {
  const getMs = (dateVal: any): number => parseToMs(dateVal);

  let q = query(collection(db, COLL_POSTS), orderBy('publishedAt', 'desc'));
  if (filterCategory && filterCategory !== 'All') {
    q = query(collection(db, COLL_POSTS), where('category', '==', filterCategory), orderBy('publishedAt', 'desc'));
  }

  const unsubscribe = onSnapshot(q, (snapshot) => {
    let resultList: BlogPost[] = [];
    snapshot.forEach((d) => {
      const p = { id: d.id, ...d.data() } as BlogPost;
      if (!includeDrafts && p.status !== 'published') return;
      resultList.push(p);
    });

    if (!includeFuture) {
      const now = Date.now() + 24 * 60 * 60 * 1000;
      resultList = resultList.filter(p => getMs(p.publishedAt) <= now);
    }

    resultList.sort((a, b) => getMs(b.publishedAt) - getMs(a.publishedAt));
    callback(resultList);
  }, (error) => {
    console.warn("Real-time posts subscription error:", error);
    fetchBlogPosts(filterCategory, includeFuture, includeDrafts).then(callback);
  });

  return unsubscribe;
}

`;

code = code.substring(0, fetchSingleBlogPostStart) + newContent + code.substring(saveBlogPostStart);
fs.writeFileSync('src/lib/db.ts', code);
