const fs = require('fs');
let code = fs.readFileSync('src/components/views/DashboardView.tsx', 'utf8');

const targetUI = `<button 
                      onClick={() => handleOpenBlogPostEd()}
                      className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg active:scale-95 transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Create Article</span>
                    </button>`;
const newUI = `<button 
                      onClick={() => handleOpenBlogPostEd()}
                      className="bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg active:scale-95 transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Create Article</span>
                    </button>
                    <button 
                      onClick={() => handleGeneratePosts(1)}
                      disabled={isGeneratingPosts}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg active:scale-95 transition-all disabled:opacity-50"
                    >
                      <Zap className="w-4 h-4" />
                      <span>Generate 1 Post</span>
                    </button>
                    <button 
                      onClick={() => handleGeneratePosts(30)}
                      disabled={isGeneratingPosts}
                      className="bg-gradient-to-r from-fuchsia-600 to-rose-600 hover:from-fuchsia-700 hover:to-rose-700 text-white px-3.5 py-2 rounded-xl flex items-center space-x-1.5 font-bold text-xs cursor-pointer shadow-lg active:scale-95 transition-all disabled:opacity-50"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Generate 30 Posts</span>
                    </button>`;

code = code.replace(targetUI, newUI);

const targetProgress = `</div>
                </div>

                {/* Filter Tabs & Search Bar */}`;
const newProgress = `</div>
                </div>

                {/* Generation Progress */}
                {isGeneratingPosts && generationProgress && (
                  <div className="bg-slate-900 border border-indigo-500/30 rounded-xl p-4 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs font-bold text-indigo-400">
                      <span>{generationProgress.message}</span>
                      <span>{Math.round((generationProgress.current / generationProgress.total) * 100)}%</span>
                    </div>
                    <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                      <div className="bg-gradient-to-r from-indigo-500 to-rose-500 h-2 rounded-full transition-all duration-300" style={{ width: \`\${(generationProgress.current / generationProgress.total) * 100}%\` }}></div>
                    </div>
                  </div>
                )}

                {/* Filter Tabs & Search Bar */}`;

code = code.replace(targetProgress, newProgress);

fs.writeFileSync('src/components/views/DashboardView.tsx', code);
console.log("Patched UI");
