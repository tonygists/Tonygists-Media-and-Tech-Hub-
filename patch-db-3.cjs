const fs = require('fs');
let code = fs.readFileSync('src/lib/db.ts', 'utf8');

const saveBlogPostStart = code.indexOf('export async function saveBlogPost(');
const getPostCommentsStart = code.indexOf('export function getPostComments(');

const newContent = `export async function saveBlogPost(post: Partial<BlogPost> & { id?: string }): Promise<string> {
  const targetId = post.id || doc(collection(db, COLL_POSTS)).id;
  const ref = doc(db, COLL_POSTS, targetId);
  
  let imageUrl = post.imageUrl || '';
  if (!imageUrl && post.content) {
    const match = post.content.match(/<img[^>]+src=["']([^"']+)["']/i);
    if (match && match[1]) {
      imageUrl = match[1];
    }
  }

  const nowIso = new Date().toISOString();
  const pubAtIso = post.publishedAt ? (typeof post.publishedAt === 'string' ? post.publishedAt : new Date(parseToMs(post.publishedAt)).toISOString()) : nowIso;
  const createdAtIso = post.createdAt ? (typeof post.createdAt === 'string' ? post.createdAt : new Date(parseToMs(post.createdAt)).toISOString()) : pubAtIso;
  
  const cleanSlug = (post.slug || (post.title ? post.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '') : 'post-' + targetId)).toLowerCase();
  const status = post.status || 'published';

  const payload: any = {
    ...post,
    id: targetId,
    slug: cleanSlug,
    status,
    imageUrl: imageUrl,
    publishedAt: pubAtIso,
    createdAt: createdAtIso,
    updatedAt: nowIso,
    views: post.views || 0,
    isFeatured: !!post.isFeatured,
    isPopular: !!post.isPopular,
    isTrending: !!post.isTrending
  };

  // 2. Client-side Firestore SDK write
  try {
    await setDoc(ref, payload);
    console.log(\`[saveBlogPost] Saved "\${targetId}" to Firestore client SDK.\`);
  } catch (error: any) {
    console.warn("[saveBlogPost] Client Firestore SDK write warning:", error?.message || error);
    // 3. Fallback to server API if permissions fail
    try {
      const res = await fetch('/api/admin/blog/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        throw new Error("Server API write failed.");
      }
    } catch (apiErr: any) {
      console.error("[saveBlogPost] Both client and server fallback failed.");
      throw new Error("Failed to save post");
    }
  }

  return targetId;
}

export async function deleteBlogPost(id: string): Promise<void> {
  if (!id) return;
  const decodedId = decodeURIComponent(id);
  
  // Clean from Firestore
  try {
    await deleteDoc(doc(db, COLL_POSTS, decodedId));
  } catch (fsErr: any) {
    console.warn(\`[deleteBlogPost] SDK delete skipped for "\${decodedId}":\`, fsErr?.message || fsErr);
    
    // Fallback to API
    try {
      await fetch(\`/api/admin/blog/posts/\${encodeURIComponent(decodedId)}\`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
      });
    } catch (apiErr) {
       console.error("API delete failed too");
       throw apiErr;
    }
  }
}

`;

code = code.substring(0, saveBlogPostStart) + newContent + code.substring(getPostCommentsStart);
fs.writeFileSync('src/lib/db.ts', code);
