const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

const oldBlock = `let aiClient: any;
import('@google/genai').then(({ GoogleGenAI }) => {
  if (process.env.GEMINI_API_KEY) {
    aiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
}).catch(e => console.warn("Could not load Gemini API module:", e));
try {
  if (process.env.GEMINI_API_KEY) {
    aiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
} catch (e) {
  console.warn("Could not initialize Gemini API:", e);
}`;

const newBlock = `let aiClient: any;
import('@google/genai').then(({ GoogleGenAI }) => {
  if (process.env.GEMINI_API_KEY) {
    aiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
}).catch(e => console.warn("Could not load Gemini API module:", e));`;

code = code.replace(oldBlock, newBlock);
fs.writeFileSync('server.ts', code);
console.log("Patched server.ts imports fully");
