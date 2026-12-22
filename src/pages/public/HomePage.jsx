import MembershipPlans from '../../components/public/MembershipPlans';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Globe,
  Camera,
  Handshake,
  Star, 
  ShieldCheck,
  Clock,
  Plane,
  Palmtree,
  MapPin,
  Sun,
  Search,
  Calendar,
  Users,
  Building2,
  ArrowUpRight,
  Info,
  Navigation,
  Ship,
  TrendingUp,
  MoveRight,
  Key,
  Code,
  Lock,
  X,
  AlertCircle,
  Timer,
  PlayCircle,
  CheckCircle2,
  ChevronRight,
  Flame,
  Sparkles,
  Zap,
  Layout,
  UserCheck,
  Wand2,
  Award,
  Gift,
  Ticket,
  Check,
  Volume2,
  Menu
} from 'lucide-react';
import ScrollReveal from '../../components/public/ScrollReveal';
import ActionButton from '../../components/public/ActionButton';
import TravelerQuiz from '../../components/public/TravelerQuiz';
import * as assets from '../../config/publicAssets';
const {OFFICIAL_HERO_IMAGE,ALTERNATIVE_HERO_IMAGE,TESTIMONIAL_VIDEO_URL,PERKS_VIDEO_URL,DIAGNOSTIC_VIDEO_URL,ROGER_PROFILE_IMAGE,DESTINATION_ASSETS,SAVINGS_FEED}=assets;
const HomeView = () => {
  const [isQuizOpen, setIsQuizOpen] = useState(false);
  const [hasPassedQuizButton, setHasPassedQuizButton] = useState(false);
  const heroQuizButton = useRef(null);

  useEffect(() => {
    const target = heroQuizButton.current;
    if (!target) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      setHasPassedQuizButton(target.getBoundingClientRect().bottom <= 0);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    // The pill should appear only after passing the CTA, not while it is below the viewport.
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('pageshow', schedule);
    const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(schedule) : null;
    observer?.observe(target);
    const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    resizeObserver?.observe(target);
    resizeObserver?.observe(document.body);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('pageshow', schedule);
      observer?.disconnect();
      resizeObserver?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  const showQuizPill = hasPassedQuizButton && !isQuizOpen;

  return (
    <div className="bg-white min-h-screen text-slate-900 overflow-x-hidden">
      
      {/* HERO SECTION */}
      <section className="relative min-h-[95vh] md:min-h-screen flex flex-col items-center justify-center pt-32 pb-24 px-4 sm:px-6 overflow-hidden">
        
        {/* Animated Visual Canvas Backdrop */}
        <div className="absolute inset-0 z-0 scale-105">
          <img 
            src={ALTERNATIVE_HERO_IMAGE} 
            className="w-full h-full object-cover" 
            alt="Luxury Villa Panorama" 
            onError={(e) => {
              e.target.src = OFFICIAL_HERO_IMAGE; // High Quality Fallback if official is down
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/80 via-slate-950/30 to-white" />
        </div>

        <div className="relative z-10 w-full max-w-6xl text-center">
          <ScrollReveal>
            <div className="mb-6 flex flex-col items-center space-y-5">

              
              <h1 className="w-full text-[clamp(1.75rem,8.5vw,3.5rem)] sm:text-6xl md:text-7xl lg:text-8xl font-black text-white tracking-[-0.045em] sm:tracking-tighter leading-[1.02] sm:leading-[0.95] uppercase drop-shadow-[0_10px_50px_rgba(0,0,0,0.65)]">
                <span className="block"><span className="block sm:inline">YOUR TRAVEL</span>{' '}<span className="block sm:inline">BUSINESS.</span></span>
                <span className="inline-block mt-1 sm:mt-0 px-1 pb-[0.08em] sm:px-0 sm:pb-0 bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-500 bg-clip-text text-transparent italic drop-shadow-[0_15px_30px_rgba(245,158,11,0.25)]">
                  ELEVATED.
                </span>
              </h1>
              
            </div>
            
          {/* Sales video placeholder — replace with approved video before launch. */}
          <div className="max-w-4xl mx-auto mb-8 overflow-hidden rounded-[32px] border border-amber-400/40 bg-slate-950 shadow-2xl">
            <div className="relative aspect-video flex flex-col items-center justify-center gap-3 px-6 text-center bg-gradient-to-br from-slate-800 via-slate-950 to-slate-900">
              <Plane aria-hidden="true" className="absolute top-6 right-6 w-6 h-6 text-amber-400/40 rotate-45"/>
              <PlayCircle aria-hidden="true" className="w-16 h-16 sm:w-20 sm:h-20 text-amber-400" strokeWidth={1.3}/>
              <p className="text-amber-300 text-xs font-black uppercase tracking-widest">Discover Travel Pro X</p>
              <h2 className="text-white text-2xl sm:text-4xl font-black uppercase tracking-tight">The Future of Travel Marketing</h2>
              <p className="text-slate-400 text-xs">Sales video placeholder</p>
            </div>
          </div>

              <p className="text-white text-xl sm:text-3xl md:text-4xl font-black max-w-4xl mx-auto leading-tight drop-shadow-lg opacity-95 mb-8">
                Build your brand. Attract leads. Grow your travel business.
              </p>

            <p className="text-white text-base sm:text-lg font-semibold max-w-xl mx-auto mb-5 drop-shadow-lg">Your website, interactive quizzes, content creation tools and marketing education — together in one independent travel marketing platform. Take our 10-question quiz to find your flight plan.</p>
            <div className="flex flex-col items-center justify-center gap-3 mb-10 max-w-md sm:max-w-none mx-auto">
              <div ref={heroQuizButton} className="w-full sm:w-auto">
                <ActionButton variant="primary" className="w-full sm:w-auto px-8 sm:px-12 py-6 text-base tracking-widest" onClick={() => setIsQuizOpen(true)}>
                  Find My Flight Plan <Plane aria-hidden="true" className="w-5 h-5"/>
                </ActionButton>
              </div>
              <a href="#pricing" className="text-white font-bold text-sm underline underline-offset-4 drop-shadow-lg">Explore memberships instead</a>
              <button 
                onClick={() => {
                  const el = document.getElementById('insights');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }} 
                className="group text-white font-black text-xs uppercase tracking-[0.4em] flex items-center hover:text-amber-400 transition-colors py-4 px-6 rounded-full hover:bg-white/5"
              >
                Explore Marketing Tools <MoveRight className="ml-3 w-5 h-5 group-hover:translate-x-3 transition-transform" />
              </button>
            </div>
          </ScrollReveal>


        </div>
      </section>

      {/* RETAIL AUDIT COMPLEMENT (MODAL CONTAINER TRIGGER) */}
      {isQuizOpen && <TravelerQuiz onClose={() => setIsQuizOpen(false)} />}

      <button
        type="button"
        data-testid="floating-flight-plan"
        aria-hidden={!showQuizPill}
        tabIndex={showQuizPill ? 0 : -1}
        onClick={() => setIsQuizOpen(true)}
        className={`fixed z-[90] inline-flex min-h-12 max-w-[calc(100%-2rem)] items-center justify-center gap-2 rounded-full border border-yellow-300/50 bg-gradient-to-r from-amber-400 to-yellow-400 px-4 py-3 text-xs sm:text-sm font-black uppercase tracking-wide text-slate-950 shadow-[0_6px_24px_rgba(15,23,42,0.28)] hover:from-amber-500 hover:to-yellow-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-500 motion-safe:transition-[opacity,transform,visibility] motion-safe:duration-300 ${showQuizPill ? 'visible opacity-100 translate-y-0' : 'invisible pointer-events-none opacity-0 translate-y-3'}`}
        style={{right:'max(1rem, env(safe-area-inset-right))',bottom:'calc(1rem + env(safe-area-inset-bottom, 0px))'}}
      >
        <Plane aria-hidden="true" className="w-4 h-4 sm:w-5 sm:h-5 shrink-0"/>
        Find My Flight Plan
      </button>

      <section className="bg-white py-20 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <p className="text-amber-600 font-black uppercase tracking-widest text-xs mb-3">Built by travel marketers. For travel marketers.</p>
            <p className="text-slate-500 font-black uppercase tracking-widest text-xs mb-3">The A.E.R. Method</p>
            <h2 className="text-4xl sm:text-6xl font-black uppercase tracking-tighter text-slate-950 mb-5">Attract. Educate. Recommend.</h2>
            <p className="text-amber-700 font-bold text-sm sm:text-lg mb-5">Attention. Education with curiosity. Recommend.</p>
            <p className="text-slate-600 font-medium leading-relaxed mb-4">In a world of TikTok, Instagram Reels, Facebook and YouTube Shorts, the window to capture attention is incredibly short. Long presentations and generic sales pitches can lose people before they discover the value of your offer.</p>
            <p className="text-slate-600 font-medium leading-relaxed">Short-form video sparks curiosity. Interactive quiz funnels invite participation, build momentum through small commitments and make information personally relevant. Together, they give prospects a reason to explore your brand at their own pace.</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-5">
            {[['01','Attention','Earn attention with a truthful hook.',Camera],['02','Education with curiosity','Teach something useful that makes people want to learn more.',Sparkles],['03','Recommend','Invite interested viewers to take your travel or business development quiz.',CheckCircle2],['04','Connect','Turn curiosity into conversations and conversations into relationships.',Handshake]].map(([n,title,desc,Icon])=><div key={n} className="group relative overflow-hidden rounded-3xl bg-slate-950 border border-amber-400/30 p-6 shadow-lg hover:-translate-y-1 hover:shadow-xl transition-all duration-300">
              <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-br from-amber-400/10 via-transparent to-transparent pointer-events-none"/>
              <div className="relative">
                <div className="flex items-center justify-between mb-6"><span className="text-amber-300 font-black text-xs tracking-widest">STEP {n}</span><Plane aria-hidden="true" className="w-4 h-4 text-amber-400/60 rotate-45"/></div>
                <div className="relative w-20 h-20 mx-auto mb-6 rounded-2xl border border-amber-400/50 bg-gradient-to-br from-slate-800 to-slate-950 flex items-center justify-center shadow-[0_0_25px_rgba(251,191,36,0.15)] group-hover:scale-105 transition-transform"><Icon aria-hidden="true" className="w-10 h-10 text-amber-300" strokeWidth={1.6}/><span aria-hidden="true" className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-amber-400 border-2 border-slate-950 flex items-center justify-center"><span className="w-1.5 h-1.5 rounded-full bg-slate-950"/></span></div>
                <h3 className="text-xl font-black uppercase text-white mb-3">{title}</h3><p className="text-slate-300 text-sm leading-relaxed">{desc}</p>
              </div>
            </div>)}
          </div>
          <div className="text-center mt-12"><h3 className="text-3xl sm:text-5xl font-black uppercase tracking-tighter text-slate-950">Stop chasing. <span className="text-amber-600">Start attracting.</span></h3><p className="text-slate-600 font-medium mt-4 max-w-2xl mx-auto">Attract travel customers, develop your business and build lasting relationships with the same simple method. Build your audience with personalized quiz funnels, a private lead dashboard and optional CSV export for your preferred email marketing provider.</p></div>
        </div>
      </section>

      <section className="bg-slate-50 py-20 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-10">
            <p className="text-amber-600 font-black uppercase tracking-widest text-xs mb-3">Your marketing journey</p>
            <h2 className="text-4xl sm:text-6xl font-black uppercase tracking-tighter text-slate-950 mb-5">Create. Connect. Grow.</h2>
            <p className="text-slate-600 font-medium leading-relaxed">Create content, generate leads, develop your business and strengthen customer relationships — regardless of your travel company or agency.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-5">
            {[
              ['Create.','Create engaging travel content designed to capture attention and spark curiosity on social media.',Camera],
              ['Connect.','Turn curiosity into meaningful connections through personalized travel quizzes and marketing funnels.',Users],
              ['Grow.','Stay accountable, build consistency and celebrate your progress with a gamified marketing dashboard designed to keep you moving forward.',TrendingUp]
            ].map(([title,desc,Icon])=><article key={title} className="rounded-3xl bg-white border border-slate-200 p-7 sm:p-8 shadow-sm">
              <Icon aria-hidden="true" className="w-10 h-10 text-amber-600 mb-5" strokeWidth={1.7}/>
              <h3 className="text-3xl font-black uppercase tracking-tight text-slate-950 mb-3">{title}</h3>
              <p className="text-slate-600 leading-relaxed">{desc}</p>
            </article>)}
          </div>
        </div>
      </section>

      <section id="insights" className="bg-white py-20 px-4 sm:px-6 scroll-mt-32">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-10">
            <p className="text-amber-600 font-black uppercase tracking-widest text-xs mb-3">Tools built for travel entrepreneurs</p>
            <h2 className="text-4xl sm:text-6xl font-black uppercase tracking-tighter text-slate-950 mb-5">Your marketing flight deck.</h2>
            <p className="text-slate-600 font-medium leading-relaxed">Discover the tools behind your marketing journey. Feature availability varies by membership.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              ['Mr. Prompterson','Create travel videos with a teleprompter built for social media. Read, record and share your content.',Camera],
              ['Marketing No-Crash Course','Learn content creation, lead generation and follow-up through a structured, self-paced 12-chapter course.',Award],
              ['Funnel Builder','Create interactive travel quizzes that generate leads.',Layout],
              ['Prompt Studio','Create targeted social media content with AI-ready prompts.',Sparkles],
              ['Gamified Dashboard','Earn XP, advance through Passport ranks and stay on track with your marketing itinerary.',Ticket],
              ['Smart Marketing Links','Track where your audience is coming from.',Navigation],
              ['Brand Studio','Launch a personalized travel marketing website using destination and business templates, your branding and connected quizzes.',Wand2],
              ['Lead Studio','Organize prospects and manage customer relationships.',UserCheck]
            ].map(([title,desc,Icon])=><article key={title} className="rounded-3xl bg-slate-50 border border-slate-200 p-6 shadow-sm">
              <Icon aria-hidden="true" className="w-8 h-8 text-amber-600 mb-4" strokeWidth={1.7}/>
              <h3 className="text-xl font-black uppercase text-slate-950 mb-3">{title}</h3>
              <p className="text-slate-600 leading-relaxed">{desc}</p>
            </article>)}
          </div>
          <div className="text-center"><a href="/#pricing" className="inline-flex mt-9 rounded-xl bg-slate-950 text-amber-400 font-black uppercase text-xs tracking-widest px-8 py-5">Explore Memberships →</a></div>
        </div>
      </section>

      {/* Optional extensions are described separately from the existing membership offers. */}
      <section id="blog-studio" className="bg-slate-950 text-white py-20 px-4 sm:px-6 scroll-mt-32">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-10 items-center">
          <ScrollReveal>
            <p className="text-amber-400 font-black uppercase tracking-widest text-xs mb-4">Optional add-on · In preview</p>
            <h2 className="text-4xl sm:text-6xl font-black uppercase tracking-tight mb-5">Turn your travel knowledge into <span className="text-amber-400">content that lasts.</span></h2>
            <p className="text-slate-300 leading-relaxed mb-6">Blog Studio gives travel marketers a dedicated place to write and manage their own travel journal. Build a library of useful stories and guides that can complement your social content and invite readers to explore your offers.</p>
            <ul className="space-y-3 mb-6">{['Dedicated article editor with drafts and featured images','Personalized blog name with a standard professional magazine design','SEO description and travel offer buttons','Private website preview with individual article pages'].map(item=><li key={item} className="flex gap-3 items-start text-slate-200"><CheckCircle2 aria-hidden="true" className="w-5 h-5 shrink-0 text-amber-400 mt-0.5"/>{item}</li>)}</ul>
            <p className="text-slate-300 text-sm">Your 30-day Blog Studio trial starts when you create a Travel Pro X account. It runs separately from the seven-day membership trial. After 30 days, editing locks unless you choose the $19.97 monthly add-on. Blog Studio is included with an active First Class + Arcade membership.</p><a href="#pricing" className="inline-flex mt-4 font-bold text-amber-300 underline underline-offset-4">Explore memberships and add-ons →</a>
          </ScrollReveal>
          <div className="rounded-3xl border border-slate-700 bg-slate-900 p-5 sm:p-8 shadow-xl">
            <div className="flex items-center justify-between gap-2 border-b border-slate-700 pb-4 mb-5"><span className="text-lg font-black">Blog Studio</span><span className="rounded-full bg-amber-400 text-slate-950 text-xs font-black px-3 py-1">PRO</span></div>
            <div className="grid grid-cols-2 gap-3">
              {[[Layout,'New Article'],[CheckCircle2,'My Articles'],[Wand2,'Blog Settings'],[Calendar,'Publishing Calendar'],[TrendingUp,'Blog Analytics'],[Globe,'View My Blog']].map(([Icon,title])=><div key={title} className="rounded-xl border border-slate-700 bg-slate-950 p-4"><Icon aria-hidden="true" className="w-6 h-6 text-amber-400 mb-3"/><p className="font-bold text-sm">{title}</p></div>)}
            </div>
            <p className="text-slate-400 text-xs mt-4">Illustration of the subscriber workspace.</p>
            <div className="mt-6 border-t border-slate-700 pt-5"><p className="text-xs uppercase tracking-widest font-black text-amber-400 mb-2">Callista Digital · Go Beyond</p><h3 className="text-xl font-black mb-2">Your brand. Your own design.</h3><p className="text-slate-300 text-sm leading-relaxed">Need more than a template? Inquire about a bespoke website and blog designed around your business. Custom services are quoted separately.</p><a href="mailto:hello@callistadigital.com?subject=TPX%20Go%20Beyond%20%7C%20Custom%20blog%20inquiry" className="inline-flex mt-4 font-bold text-amber-300 underline underline-offset-4">Ask about custom design →</a></div>
          </div>
        </div>
      </section>
      <section className="bg-slate-50 py-16 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto rounded-3xl bg-white border border-slate-200 p-7 sm:p-12 text-center">
          <p className="text-amber-700 font-black uppercase tracking-widest text-xs mb-3">One platform. Your own relationships.</p>
          <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tight mb-4">Automate your marketing, not your relationships.</h2>
          <p className="max-w-2xl mx-auto text-slate-600 mb-6">Travel Pro X is independent marketing technology, not a travel membership or booking agency. Use it alongside your own travel business to create useful content, attract interest and follow up personally.</p>
          <ActionButton variant="primary" onClick={()=>setIsQuizOpen(true)} className="px-8 py-5">Find My Flight Plan <Plane aria-hidden="true" className="w-5 h-5"/></ActionButton>
        </div>
      </section>
      <MembershipPlans/>
      <footer className="bg-white border-t border-slate-200 pt-12 pb-28 px-5 text-center" style={{paddingBottom:'calc(7rem + env(safe-area-inset-bottom, 0px))'}}>
        <div className="flex flex-wrap justify-center gap-6 mb-5 text-xs uppercase font-black tracking-widest text-slate-700"><a href="/#pricing">Memberships</a><a href="/login/">Member Login</a><a href="/blog/">Corporate Blog</a><a href="mailto:hello@callistadigital.com?subject=Affiliate%20%26%20Partnership%20Request">Affiliate &amp; Partnership Requests</a></div>
        <nav aria-label="Travel Pro X policies" className="flex flex-wrap justify-center gap-x-6 gap-y-2 mb-5 text-sm font-semibold text-slate-700"><a href="/terms/">Terms</a><a href="/privacy/">Privacy</a><a href="/refunds/">Refund &amp; Cancellation</a><a href="/support/">Support</a></nav>
        <p className="text-xs text-slate-500">© 2026 Travel Pro X · <a href="https://www.callistadigital.com/">A Callista Digital Company</a></p>
      </footer>
    </div>
  );
};

export default HomeView;
