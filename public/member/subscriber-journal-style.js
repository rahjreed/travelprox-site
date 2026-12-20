export const journalStyles=`
.blog-website{
 --bw-ink:#142f38;--bw-paper:#fffdf8;--bw-water:#173e47;--bw-subtle:#4c6268;
 --bw-gold:#a2652c;--bw-gold-light:#eac99c;--bw-rule:#e4d8c3;--bw-cream:#f7eddb;
 --bw-display:Georgia,'Times New Roman',serif;--bw-gutter:clamp(18px,5vw,76px);
 background:var(--bw-paper);color:var(--bw-ink);font:16px/1.6 system-ui,sans-serif;
 min-height:100vh;text-align:left;overflow-wrap:anywhere
}
.blog-website *{box-sizing:border-box}
.blog-website h1,.blog-website h2,.blog-website h3,.blog-website p{margin:0}
.blog-website h1,.blog-website h2,.blog-website h3{color:var(--bw-ink);font-weight:500;line-height:1.08;letter-spacing:-.025em}
.blog-website a{color:inherit;text-decoration:none}
.blog-website a:focus-visible{outline:3px solid #9a5825;outline-offset:5px}
.blog-website .bw-preview{
 display:flex;justify-content:space-between;gap:8px 16px;flex-wrap:wrap;
 padding:8px var(--bw-gutter);background:#0e2a32;color:#fff6e5;font-size:.76rem
}
.blog-website .bw-preview a{text-decoration:underline;text-underline-offset:3px}
.blog-website .bw-masthead{
 display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px 26px;
 padding:17px var(--bw-gutter);border-bottom:1px solid var(--bw-rule)
}
.blog-website .bw-brand-name{font:600 clamp(21px,3.2vw,34px)/1.12 var(--bw-display);letter-spacing:-.035em}
.blog-website .bw-nav{position:static;display:flex;gap:clamp(12px,2vw,26px);width:auto;background:none;padding:0;border:0;box-shadow:none}
.blog-website .bw-nav a{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:auto;max-width:none;white-space:nowrap;min-height:44px;padding:0;color:var(--bw-ink);font-size:.84rem;font-weight:650}
.blog-website .bw-nav a:hover,.blog-website .bw-text-link:hover,.blog-website .bw-back:hover{text-decoration:underline;text-underline-offset:4px}
.blog-website .bw-main{display:block;margin:0;padding:0;max-width:none;width:100%}
.blog-website .bw-detail{padding:clamp(14px,3vw,29px) var(--bw-gutter) clamp(42px,8vw,96px)}
.blog-website .bw-back{display:inline-flex;align-items:center;min-height:44px;color:#486268;font-size:.82rem;font-weight:650;margin-bottom:12px}
.blog-website .bw-article-hero,.blog-website .bw-welcome{
 display:block;position:relative;isolation:isolate;overflow:hidden;
 border:1px solid #e5d1af;border-radius:clamp(14px,2.3vw,34px);
 padding:clamp(35px,7vw,108px) clamp(18px,6.2vw,92px);
 background:radial-gradient(ellipse at 92% 94%,#e9cb9e 0%,#e9cb9e00 62%),linear-gradient(117deg,#f8f3e7,#f4e8d2)
}
.blog-website .bw-article-hero::after,.blog-website .bw-welcome::after{
 content:'';position:absolute;z-index:-1;inset:0;pointer-events:none;opacity:.7;
 background:repeating-radial-gradient(ellipse at 103% 119%,transparent 0 19px,#af804734 20px,transparent 21px 34px);
 mask-image:linear-gradient(120deg,transparent 16%,#0007 66%,#000)
}
.blog-website .bw-meta{display:flex;align-items:center;gap:9px 17px;flex-wrap:wrap;color:#50666b;font-size:.83rem;margin-bottom:18px}
.blog-website .bw-kicker{color:#794616;font-size:.72rem;font-weight:750;letter-spacing:.13em;text-transform:uppercase}
.blog-website .bw-meta .bw-kicker{border-left:3px solid #ad7238;padding-left:10px}
.blog-website .bw-article-hero h1,.blog-website .bw-welcome h1{
 max-width:940px;font:500 clamp(38px,7.25vw,110px)/.99 var(--bw-display);
 letter-spacing:-.055em;text-wrap:balance
}
.blog-website .bw-deck{
 position:relative;max-width:730px;color:#344c52;font:400 clamp(17px,2.15vw,24px)/1.6 var(--bw-display);margin:clamp(19px,3vw,32px) 0 0
}
.blog-website .bw-hero-photo{margin:clamp(14px,2.4vw,28px) 0 0}
.blog-website .bw-hero-photo .bw-photo{
 display:block;width:100%;max-height:660px;aspect-ratio:16/8.8;object-fit:cover;border-radius:clamp(12px,2vw,26px)
}
.blog-website .bw-reading{max-width:710px;margin:clamp(36px,6vw,76px) auto 0}
.blog-website .bw-body{color:#273e43;font:400 clamp(17px,2vw,20px)/1.85 var(--bw-display)}
.blog-website .bw-body p{color:inherit;white-space:pre-line;margin:0 0 1.35em}
.blog-website .bw-body h2{
 padding-top:.65em;border-top:1px solid var(--bw-rule);margin:1.45em 0 .55em;
 font:500 clamp(27px,4.4vw,43px)/1.1 var(--bw-display);text-wrap:balance
}
.blog-website .bw-body h3{margin:1.4em 0 .45em;font:720 clamp(17px,2vw,22px)/1.3 system-ui,sans-serif;letter-spacing:-.02em}
.blog-website .bw-offer{
 display:grid;align-items:start;justify-items:start;gap:16px;margin-top:34px;
 padding:clamp(21px,4vw,35px);border:1px solid #dfcdaf;border-radius:16px;background:var(--bw-cream)
}
.blog-website .bw-offer h2{font:500 clamp(25px,4vw,34px)/1.1 var(--bw-display)}
.blog-website .bw-button{
 display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:10px 20px;border:1px solid transparent;border-radius:999px;
 background:var(--bw-water);color:#fffdf8;font-size:.84rem;font-weight:700;text-align:center;line-height:1.35
}
.blog-website .bw-button:hover{background:#235564}
.blog-website .bw-welcome{margin:clamp(18px,3vw,35px) var(--bw-gutter) 0}
.blog-website .bw-welcome p{margin-top:14px;color:var(--bw-subtle)}
.blog-website .bw-stories{padding:clamp(32px,6vw,76px) var(--bw-gutter)}
.blog-website .bw-stories>h2{font:500 clamp(29px,5vw,54px)/1.1 var(--bw-display);margin-bottom:23px}
.blog-website .bw-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin-top:18px}
.blog-website .bw-card{min-width:0;overflow:hidden;border:1px solid var(--bw-rule);border-radius:18px;background:#fffaf0}
.blog-website .bw-featured{background:linear-gradient(135deg,#f9edda,#fffcf5)}
.blog-website .bw-featured:has(.bw-card-cover){display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr)}
.blog-website .bw-card-cover{display:block;overflow:hidden}
.blog-website .bw-card-cover .bw-photo{display:block;width:100%;height:100%;aspect-ratio:16/10;object-fit:cover}
.blog-website .bw-card-copy{display:flex;flex-direction:column;align-items:start;justify-content:center;gap:13px;padding:clamp(20px,4.5vw,53px)}
.blog-website .bw-card h3{font:500 clamp(24px,3.7vw,38px)/1.08 var(--bw-display);text-wrap:balance}
.blog-website .bw-featured h3{font-size:clamp(28px,4.6vw,54px)}
.blog-website .bw-card h3 a:hover{color:#925d2f}
.blog-website .bw-card-excerpt{color:#465f65}
.blog-website .bw-text-link{color:#244b57;font-size:.87rem;font-weight:700;padding:6px 0}
.blog-website .bw-empty{color:var(--bw-subtle);padding:24px 0;border-top:1px solid var(--bw-rule)}
.blog-website .bw-footer{
 display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:18px 42px;
 padding:clamp(24px,5vw,58px) var(--bw-gutter);background:#12363e;color:#fff5e5;border-top:4px solid #c68f51
}
.blog-website .bw-offer p,.blog-website .bw-footer p{color:inherit}
.blog-website .bw-footer .bw-footer-brand{margin-bottom:6px;color:var(--bw-gold-light);letter-spacing:.12em;font-size:.77rem;font-weight:750;text-transform:uppercase}
.blog-website .bw-button-light{color:#163641;background:#f4d8b2}
.blog-website .bw-button-light:hover{background:#ffecd1}
.blog-website .bw-button-light:focus-visible,.blog-website .bw-preview a:focus-visible{outline-color:#f4d8b2}
@media(max-width:680px){
 .blog-website .bw-grid,.blog-website .bw-featured:has(.bw-card-cover){grid-template-columns:minmax(0,1fr)}
 .blog-website .bw-masthead{gap:4px 18px;padding-block:11px}
 .blog-website .bw-deck{line-height:1.55}
}
`;
