'use strict';
// n = 1. Time O(1), auxiliary space O(1). Runs in the page head before paint and applies a saved light or dark choice
// to the dark stylesheet link, so a reload never flashes the other theme. Storage may be blocked: then the device
// setting decides. Trade-off: one tiny blocking request (cached) instead of an inline script repeated in 47 pages.
try{const t=localStorage.getItem('theme');if(t==='dark'||t==='light')document.getElementById('dark').media=t==='dark'?'all':'not all'}catch{}
