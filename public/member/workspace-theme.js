// Appearance only; runs before the private workspace's first paint.
(()=>{
 const key='tpx-desktop-theme';
 const apply=value=>{const theme=value==='light'?'light':'dark';document.documentElement.dataset.dx1Theme=theme;document.documentElement.style.colorScheme=theme;if(document.body)document.body.dataset.dx1Theme=theme;return theme;};
 let value='dark';try{value=localStorage.getItem(key)||value;}catch{}
 apply(value);
 window.tpxWorkspaceTheme={current:()=>document.documentElement.dataset.dx1Theme,set(value){const theme=apply(value);try{localStorage.setItem(key,theme);}catch{}window.dispatchEvent(new CustomEvent('tpx:themechange',{detail:theme}));}};
})();
