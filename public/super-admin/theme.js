(function(){
"use strict";
const key="tpx-owner-theme-v1",root=document.documentElement;
let theme;
try{theme=localStorage.getItem(key)}catch{}
if(theme!=="dark"&&theme!=="light")theme=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
function apply(){root.dataset.ownerTheme=theme;const button=document.getElementById("ownerThemeToggle");if(button){button.setAttribute("aria-pressed",String(theme==="dark"));button.textContent=theme==="dark"?"☀ Light mode":"☾ Dark mode";}}
apply();
document.addEventListener("DOMContentLoaded",function(){apply();const button=document.getElementById("ownerThemeToggle");if(button)button.addEventListener("click",function(){theme=theme==="dark"?"light":"dark";apply();try{localStorage.setItem(key,theme)}catch{}});});
})();
