const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

code = code.replace(/\/\/ @ts-ignore\nconst \{ GoogleGenAI \} = require\('@google\/genai'\);\nlet aiClient;/g,
`let aiClient: any;
import('@google/genai').then(({ GoogleGenAI }) => {
  if (process.env.GEMINI_API_KEY) {
    aiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
}).catch(e => console.warn("Could not load Gemini API module:", e));`);

fs.writeFileSync('server.ts', code);
console.log("Patched server.ts imports");
