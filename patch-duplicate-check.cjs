const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

const targetStr = "const text = response.text || '';";
const newCode = `
    const text = response.text || '';
    const generated = JSON.parse(text);

    // Duplicate check
    const existingPosts = await getFirestorePostsREST();
    const isDuplicate = existingPosts.some(p => 
      p.title?.toLowerCase() === generated.title?.toLowerCase() || 
      p.slug === generated.slug
    );
    if (isDuplicate) {
      console.warn("Duplicate post detected, returning error so client can retry.");
      return res.status(409).json({ success: false, error: 'Duplicate post generated. Please try again with a different topic.' });
    }
`;

code = code.replace(`    const text = response.text || '';\n    const generated = JSON.parse(text);`, newCode);
fs.writeFileSync('server.ts', code);
console.log("Patched duplicate check");
