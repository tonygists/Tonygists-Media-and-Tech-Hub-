const fs = require('fs');
let code = fs.readFileSync('src/lib/db.ts', 'utf8');

const target = 'export async function saveBlogPost(';
const newFunc = `export async function incrementPostViews(id: string): Promise<void> {
  if (!id) return;
  const decodedId = decodeURIComponent(id);
  try {
    const ref = doc(db, COLL_POSTS, decodedId);
    await updateDoc(ref, { views: increment(1) });
  } catch (fsErr) {
    console.warn(\`[incrementPostViews] SDK update skipped for "\${decodedId}":\`, fsErr);
    // fallback to API if needed, but for views it's fine to fail gracefully
    try {
      await fetch(\`/api/blogger/posts/\${encodeURIComponent(decodedId)}/views\`, { method: 'POST' });
    } catch (e) {}
  }
}

`;

code = code.replace(target, newFunc + target);
fs.writeFileSync('src/lib/db.ts', code);
