export const journalStyles = `
.blog-website {
 --bw-ivory:#f8f5ee; --bw-paper:#fffdf8; --bw-teal:#0e383c;
 --bw-ink:#192c2e; --bw-muted:#456064; --bw-brass:#a88743; --bw-bronze:#775c28;
 --bw-rule:#d6cdbb; --bw-serif:Georgia,'Times New Roman',serif;
 --bw-gutter:clamp(18px,4vw,56px); --bw-max:1280px;
 display:block; position:relative; min-height:100vh; width:100%;
 background:var(--bw-ivory); color:var(--bw-ink); font:16px/1.6 system-ui,sans-serif;
 text-align:left; overflow-wrap:anywhere;
}
.blog-website *, .blog-website *::before, .blog-website *::after {box-sizing:border-box}
.blog-website h1,.blog-website h2,.blog-website h3,.blog-website p {margin:0;color:inherit}
.blog-website a {color:inherit;text-decoration:none}
.blog-website a:focus-visible {outline:3px solid #926f31;outline-offset:4px}
.blog-website .bw-skip {position:absolute;top:12px;left:12px;z-index:5;padding:10px 16px;background:var(--bw-paper);transform:translateY(-200%)}
.blog-website .bw-skip:focus {transform:none}
.blog-website .bw-preview {
 display:flex;justify-content:space-between;gap:8px 16px;flex-wrap:wrap;
 padding:8px var(--bw-gutter);background:#0c2830;color:#fff5e3;font-size:.76rem
}
.blog-website .bw-preview a {text-decoration:underline;text-underline-offset:3px}
.blog-website .bw-masthead {
 display:block;text-align:center;background:var(--bw-ivory);border-bottom:1px solid var(--bw-rule);
 padding:clamp(20px,4vw,47px) var(--bw-gutter) 0
}
.blog-website .bw-brand-name {
 display:inline-block;color:var(--bw-teal);font:500 clamp(29px,5vw,67px)/1.06 var(--bw-serif);
 letter-spacing:-.06em;padding-bottom:clamp(13px,2.5vw,26px)
}
.blog-website .bw-nav {
 position:static;display:flex;justify-content:center;align-items:center;gap:clamp(22px,5vw,64px);
 width:100%;max-width:var(--bw-max);margin:0 auto;background:none;padding:0;border:0;
 border-top:1px solid var(--bw-rule);box-shadow:none
}
.blog-website .bw-nav a {
 display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:auto;max-width:none;
 min-height:44px;padding:0 3px;white-space:nowrap;color:var(--bw-muted);font-size:.68rem;
 font-weight:750;letter-spacing:.14em;text-transform:uppercase
}
.blog-website .bw-nav a:hover,.blog-website .bw-back:hover,.blog-website .bw-footer-link:hover {text-decoration:underline;text-underline-offset:4px}
.blog-website .bw-main {display:block;margin:0;padding:0;max-width:none;width:100%}
.blog-website .bw-stories,.blog-website .bw-detail {
 max-width:var(--bw-max);margin:0 auto;padding:clamp(24px,4.5vw,62px) var(--bw-gutter) clamp(42px,8vw,105px)
}
.blog-website .bw-stories {scroll-margin-top:18px}
.blog-website .bw-card {min-width:0}
.blog-website .bw-featured {display:grid;grid-template-columns:minmax(0,1fr);align-items:center}
.blog-website .bw-card-cover,.blog-website .bw-hero-photo {
 position:relative;isolation:isolate;overflow:hidden;background-color:#0b343b;
 background-image:
  repeating-radial-gradient(ellipse at 28% 132%,transparent 0 19px,#ead6a52e 20px,transparent 21px 33px),
  radial-gradient(ellipse at 16% 10%,#356365,transparent 66%),
  linear-gradient(145deg,#153f43,#082831 84%);
}
.blog-website .bw-card-cover::before,.blog-website .bw-hero-photo::before {
 content:'';position:absolute;inset:14px;border:1px solid #f5e5bf59;z-index:-1
}
.blog-website .bw-card-cover {aspect-ratio:16 / 10}
.blog-website .bw-featured .bw-card-cover {aspect-ratio:16 / 11}
.blog-website .bw-photo {display:block;width:100%;height:100%;max-width:none;object-fit:cover}
.blog-website .bw-card-copy {display:block;padding-top:17px}
.blog-website .bw-featured .bw-card-copy {
 position:relative;min-width:0;padding:clamp(23px,4.5vw,56px);background:var(--bw-paper);
 border:1px solid var(--bw-rule);border-top:3px solid var(--bw-brass)
}
.blog-website .bw-kicker {
 color:var(--bw-bronze);font-size:.69rem;font-weight:750;letter-spacing:.15em;text-transform:uppercase
}
.blog-website .bw-featured .bw-kicker::before {
 content:'';display:inline-block;width:22px;height:1px;margin-right:10px;
 vertical-align:middle;background:var(--bw-brass)
}
.blog-website .bw-stories h1,.blog-website .bw-article-hero h1 {
 color:var(--bw-teal);font:500 clamp(36px,5.1vw,76px)/.99 var(--bw-serif);
 letter-spacing:-.055em;text-wrap:balance
}
.blog-website .bw-featured h1 {font-size:clamp(32px,4.3vw,61px);margin:13px 0 16px}
.blog-website .bw-card h3 {
 margin:7px 0 11px;color:var(--bw-teal);font:500 clamp(25px,3vw,38px)/1.1 var(--bw-serif);
 letter-spacing:-.035em;text-wrap:balance
}
.blog-website .bw-card h1 a:hover,.blog-website .bw-card h3 a:hover {color:#245e60}
.blog-website .bw-card-excerpt {max-width:50ch;color:var(--bw-muted);font-size:.96rem}
.blog-website .bw-card-time {margin-top:13px;color:var(--bw-muted);font-size:.76rem;font-weight:650}
.blog-website .bw-button,.blog-website .bw-text-link {
 display:inline-flex;align-items:center;min-height:44px;margin-top:15px;color:var(--bw-teal);
 font-size:.72rem;line-height:1.35;font-weight:750;letter-spacing:.08em;text-transform:uppercase
}
.blog-website .bw-button {padding:11px 18px;background:var(--bw-teal);color:var(--bw-paper)}
.blog-website .bw-button:hover {background:#225a5d}
.blog-website .bw-text-link {text-decoration:underline;text-decoration-color:var(--bw-brass);text-underline-offset:5px}
.blog-website .bw-section-heading {
 margin:clamp(35px,7vw,90px) 0 24px;padding-bottom:14px;border-bottom:1px solid var(--bw-rule);
 color:var(--bw-teal);font:500 clamp(27px,4vw,48px)/1.1 var(--bw-serif);letter-spacing:-.04em
}
.blog-website .bw-grid {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:clamp(24px,4vw,52px)}
.blog-website .bw-grid .bw-card {width:100%;max-width:560px;padding-top:14px;border-top:2px solid var(--bw-teal)}
.blog-website .bw-empty,.blog-website .bw-notice {color:var(--bw-muted);margin:12px 0 20px}
.blog-website .bw-detail {padding-top:clamp(14px,3vw,38px)}
.blog-website .bw-article-hero {display:block;max-width:820px;margin:0 auto;text-align:center}
.blog-website .bw-back {
 display:inline-flex;align-items:center;min-height:44px;margin-bottom:13px;color:var(--bw-muted);
 font-size:.68rem;font-weight:750;letter-spacing:.1em;text-transform:uppercase
}
.blog-website .bw-article-hero h1 {margin-top:12px}
.blog-website .bw-deck {
 max-width:52ch;margin:clamp(17px,3vw,27px) auto 0;color:var(--bw-muted);
 font:italic 400 clamp(17px,2.05vw,23px)/1.55 var(--bw-serif)
}
.blog-website .bw-meta {
 display:flex;justify-content:center;flex-wrap:wrap;gap:6px 18px;
 margin:20px auto 0;padding-top:12px;border-top:1px solid var(--bw-rule);
 color:var(--bw-muted);font-size:.72rem;letter-spacing:.08em;text-transform:uppercase
}
.blog-website .bw-hero-photo {max-width:1080px;margin:clamp(18px,4vw,40px) auto 0;aspect-ratio:16 / 9}
.blog-website .bw-cover-short {aspect-ratio:auto;height:clamp(72px,13vw,169px)}
.blog-website .bw-reading {max-width:690px;margin:clamp(28px,5vw,65px) auto 0}
.blog-website .bw-body {color:var(--bw-ink);font:400 clamp(16px,1.5vw,19px)/1.85 system-ui,sans-serif}
.blog-website .bw-body p {color:inherit;white-space:pre-line;margin:0 0 1.3em}
.blog-website .bw-body h2 {
 margin:1.35em 0 .55em;padding-bottom:.34em;border-bottom:1px solid var(--bw-rule);color:var(--bw-teal);
 font:500 clamp(26px,4vw,43px)/1.12 var(--bw-serif);letter-spacing:-.035em
}
.blog-website .bw-body h3 {
 margin:1.45em 0 .45em;color:var(--bw-bronze);font:750 clamp(16px,2vw,20px)/1.35 system-ui,sans-serif
}
.blog-website .bw-offer {
 display:block;margin-top:38px;padding:clamp(24px,5vw,53px);text-align:center;
 background:var(--bw-teal);color:var(--bw-paper);border-top:4px solid var(--bw-brass)
}
.blog-website .bw-offer .bw-kicker {color:#e8d29f}
.blog-website .bw-offer h2 {margin:10px 0 6px;font:500 clamp(28px,4.3vw,45px)/1.05 var(--bw-serif)}
.blog-website .bw-offer .bw-button {background:#ead4a5;color:#172e31}
.blog-website .bw-offer .bw-button:hover {background:#f5e6c5}
.blog-website .bw-offer .bw-button:focus-visible {outline-color:#f5e6c5}
.blog-website .bw-footer {
 display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px 32px;
 padding:clamp(20px,4vw,45px) max(var(--bw-gutter),calc((100% - var(--bw-max))/2 + var(--bw-gutter)));
 border-top:1px solid var(--bw-rule);background:#eee8db;color:var(--bw-teal)
}
.blog-website .bw-footer-brand {font:500 clamp(22px,3vw,34px)/1.1 var(--bw-serif);letter-spacing:-.035em}
.blog-website .bw-footer-link {display:inline-flex;align-items:center;min-height:44px;font-size:.8rem;font-weight:650}
.blog-website .bw-about {
 display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2.2fr);align-items:start;
 gap:18px clamp(20px,5vw,55px);max-width:920px;margin:0 auto clamp(28px,5vw,55px);
 padding:clamp(23px,5vw,49px);background:#eee8db;color:var(--bw-teal);
 border-top:2px solid var(--bw-brass);scroll-margin-top:24px
}
.blog-website .bw-about-intro {display:grid;justify-items:start;gap:14px}
.blog-website .bw-profile-portrait {
 display:block;width:clamp(78px,12vw,128px);height:auto;aspect-ratio:1;object-fit:cover;
 border:2px solid var(--bw-brass);border-radius:50%
}
.blog-website .bw-signature {
 display:flex;gap:18px;align-items:center;margin-top:32px;padding:19px 0 0;border-top:1px solid var(--bw-rule)
}
.blog-website .bw-signature .bw-profile-portrait {width:68px;flex:none}
.blog-website .bw-signature p {
 color:var(--bw-teal);white-space:pre-wrap;font:italic 400 clamp(18px,2.5vw,26px)/1.4 var(--bw-serif)
}
.blog-website .bw-about h2 {font:500 clamp(30px,5vw,49px)/1.05 var(--bw-serif);letter-spacing:-.045em}
.blog-website .bw-about-copy p {white-space:pre-line;line-height:1.75}
.blog-website .bw-about-copy p+p {margin-top:14px}
.blog-website .bw-inquiry {
 max-width:740px;margin:0 auto clamp(35px,6vw,85px);padding:clamp(23px,5vw,55px);
 background:var(--bw-paper);border-top:4px solid var(--bw-brass);color:var(--bw-teal)
}
.blog-website .bw-inquiry h2 {font:500 clamp(30px,5vw,49px)/1.05 var(--bw-serif);letter-spacing:-.04em;margin-bottom:14px}
.blog-website .bw-inquiry form {display:grid;gap:16px;margin-top:20px}
.blog-website .bw-inquiry label {display:grid;gap:5px;font-size:.92rem;font-weight:650}
.blog-website .bw-inquiry input:not([type=checkbox]),.blog-website .bw-inquiry textarea {
 width:100%;min-height:44px;border:1px solid #9caa9c;border-radius:4px;padding:9px 12px;
 background:#fff;color:var(--bw-ink);font:inherit
}
.blog-website .bw-inquiry .bw-inquiry-consent {display:flex;align-items:start;gap:10px;font-weight:500}
.blog-website .bw-inquiry input[type=checkbox] {accent-color:var(--bw-teal);width:17px;height:17px;margin:3px 0 0;flex:none}
.blog-website .bw-inquiry button {justify-self:start;border:0;margin:0;cursor:pointer}
.blog-website .bw-inquiry button:disabled {opacity:.65;cursor:default}
@media(max-width:780px) {
 .blog-website .bw-inquiry,.blog-website .bw-about {margin-inline:var(--bw-gutter)}
 .blog-website .bw-about {grid-template-columns:minmax(0,1fr)}
 .blog-website .bw-nav {gap:clamp(12px,4vw,36px)}
}
@media(min-width:960px) {
 .blog-website .bw-featured {grid-template-columns:minmax(0,1.28fr) minmax(0,1fr)}
 .blog-website .bw-featured .bw-card-copy {margin-left:-54px;box-shadow:0 20px 50px #142e301a}
}
`;
