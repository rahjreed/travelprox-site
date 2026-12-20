import React, { useEffect, useRef, useState } from "react";
import QuizOptIn from "./QuizOptIn.jsx";
import {
  ArrowRight, ArrowUpRight, CheckCircle2, ChevronDown, ChevronLeft,
  ChevronRight, Compass, Menu, Plane, PlayCircle, ShieldCheck, Sparkles, X
} from "lucide-react";

const LOGO_URL = "https://images.travelprox.com/notimetoshare/notimetosharelogo.jpg";
const HERO_IMAGE = "https://travorium.com/resort-on-top-2.jpg";
const TEMPLATE_CONFIG = { brand: "No Time to Share", host: "Roger (Rahj) Reed", platformUrl: "https://travelprox.com/", telegram: "https://t.me/+lweqGFqWXitmNGYx" };
const ORLANDO_VIDEO_URL = "https://player.mediadelivery.net/embed/587199/1f0a8468-ea19-477a-8d6c-c3dcaf68df9d";
const WELCOME_VIDEO_URL = "https://player.mediadelivery.net/embed/587199/1d1b9589-cdc8-4408-a563-750df53f0e67";
const HOW_VIDEO_URL = "https://player.mediadelivery.net/embed/587199/599f364c-36e1-4607-9993-b57e0c5906d1";
const SIGNUP_VIDEO_URL = "https://player.mediadelivery.net/embed/587199/eb1faa2b-68e5-4735-9fcb-978afd03f6a1";
const ENROLL_URL = "https://travorium.com/enroll.php?sponsor=376362";

const questions = [
  {
    title: "Who do you usually travel with?",
    context: "We'll tailor the comparison to the kind of trip you take.",
    options: ["Solo or with my partner", "Family or multiple generations", "A group of friends"]
  },
  {
    title: "What kind of place do you usually book?",
    context: "The best value depends on what you actually enjoy.",
    options: ["Simple, budget-friendly lodging", "Midrange hotels or vacation rentals", "Upscale resorts and premium stays"]
  },
  {
    title: "About how many nights do you travel each year?",
    context: "How often you travel matters when evaluating any membership fee.",
    options: ["1–4 nights", "5–7 nights", "8–14 nights", "15+ nights"]
  },
  {
    title: "What do you usually spend on lodging for a week?",
    context: "This is only to help frame your comparison—not a quote.",
    options: ["Under $1,000", "$1,000–$2,500", "$2,500–$5,000", "Over $5,000"]
  },
  {
    title: "What frustrates you most about planning vacations?",
    context: "This helps us suggest a smarter way to compare options.",
    options: ["Surprise fees at checkout", "Spending hours comparing prices", "Finding enough space for everyone", "Limited dates or cancellation flexibility"]
  },
  {
    title: "Which benefit matters most on your next trip?",
    context: "There are no right or wrong answers—just your priorities.",
    options: ["Keeping the total cost down", "Room for family and friends", "Comfortable resort experiences", "Freedom to book when I want"]
  }
];

const education = [
  {
    number: "01",
    title: "Know the long-term cost",
    detail: "A timeshare purchase can include financing, ongoing maintenance fees and special assessments. Look at total ownership cost—not just the presentation price."
  },
  {
    number: "02",
    title: "Compare the same vacation",
    detail: "Check the same dates, room type, included benefits, cancellation terms, taxes and fees. A lower headline rate alone doesn't prove savings."
  },
  {
    number: "03",
    title: "Keep your options open",
    detail: "Compare direct bookings and optional travel memberships against the way you really vacation. A membership is not automatically the right fit for everyone."
  }
];

function Button({ children, onClick, href, secondary = false, className = "", type = "button", disabled = false, target }) {
  const style = "inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-extrabold transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 disabled:opacity-60 " +
    (secondary
      ? "border border-white/25 bg-white/10 text-white hover:bg-white/20 "
      : "bg-[#FFC000] text-[#002F6C] shadow-[0_8px_25px_rgba(255,192,0,.2)] hover:bg-[#FFCE38] ") + className;
  if (href) return <a className={style} href={href} target={target} rel={target === "_blank" ? "noopener noreferrer" : undefined}>{children}</a>;
  return <button type={type} className={style} onClick={onClick} disabled={disabled}>{children}</button>;
}

function Brand() {
  const [logoError, setLogoError] = useState(false);
  return <a href="#home" className="flex items-center gap-3" aria-label="No Time to Share - home">
    {!logoError ? <img src={LOGO_URL} onError={() => setLogoError(true)} alt="" className="h-11 w-11 rounded-xl object-cover border border-white/20" /> : <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-400 text-[#002F6C] font-black">NTS</span>}
    <span className="leading-tight"><strong className="block text-sm tracking-wide text-white">NO TIME TO SHARE</strong><small className="block text-[10px] font-bold tracking-[.16em] text-[#FFE28C] uppercase">Smarter vacation decisions</small></span>
  </a>;
}

function EmbeddedQuiz() {
  const headingRef = useRef(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [activeVideo, setActiveVideo] = useState(0);
  const [sendingLead, setSendingLead] = useState(false);
  const [resultsUnlocked, setResultsUnlocked] = useState(false);

  useEffect(() => {
    if (step > 0 || resultsUnlocked) headingRef.current?.focus({ preventScroll: true });
  }, [step, resultsUnlocked]);

  const finished = step >= questions.length;
  // Frequency anchors the recommendation; resort intent also needs enough use or budget.
  const nights = answers[2] ?? 0;
  const lodging = answers[1] ?? 0;
  const priority = answers[5] ?? 0;
  const isResortLover = (lodging === 2 || priority === 2) && (nights >= 1 || (answers[3] ?? 0) >= 2);
  const traveler = (nights === 0 && !isResortLover) ? {
    id: "explorer",
    label: "The Smart Explorer",
    detail: "You're a flexible traveler who should compare memberships carefully against booking only when you need a trip.",
    tip: "Start with a direct hotel quote and add the full annual cost of any travel membership before deciding.",
    color: "from-cyan-100 to-sky-50",
    badge: "Flexible & value-minded"
  } : isResortLover ? {
    id: "resort",
    label: "The Resort Enthusiast",
    detail: "You prioritize comfortable or upscale stays. Resort-focused memberships may be worth comparing, but only when actual travel dates and total costs line up.",
    tip: "For your next resort trip, compare identical room types, included amenities, cancellation terms and membership costs.",
    color: "from-amber-100 to-yellow-50",
    badge: "Resort & experience-focused"
  } : {
    id: "planner",
    label: "The Vacation Planner",
    detail: "You plan regular getaways and want a balance between comfort, flexibility and price.",
    tip: "Compare at least two trips over the next year and include enrollment, renewal and booking fees.",
    color: "from-indigo-100 to-blue-50",
    badge: "Practical & organized"
  };
  const ProfileIcon = traveler.id === "explorer" ? Compass : traveler.id === "resort" ? Sparkles : Plane;
  const frustrationTip = [
    "Pay special attention to resort fees, taxes, cleaning charges and mandatory add-ons.",
    "Compare a short list of like-for-like options instead of dozens of unrelated deals.",
    "Compare total occupancy and sleeping arrangements, not just the nightly room rate.",
    "Read the booking, change and refund terms before committing to any offer."
  ][answers[4] ?? 0];

  const selectOption = (index) => {
    setAnswers((prev) => ({ ...prev, [step]: index }));
    setStep(step + 1);
  };

  return <div className="mx-auto max-w-3xl overflow-hidden rounded-3xl border-2 border-[#002F6C] bg-white shadow-xl">
      <div className="flex items-center justify-between bg-[#002F6C] px-5 py-4 text-white sm:px-8">
        <div><small className="block text-[10px] font-bold uppercase tracking-[.2em] text-amber-300">No Time to Share</small><strong className="text-lg">Your Vacation Fit Check</strong></div>
        {step > 0 && <button type="button" disabled={sendingLead} onClick={() => {setStep(0);setAnswers({});setResultsUnlocked(false);setActiveVideo(0)}} className="rounded-full px-3 py-2 text-xs font-bold hover:bg-white/15">Restart</button>}
      </div>
      {!finished ? <>
        <div className="h-1.5 bg-blue-100"><div className="h-full bg-[#FFC000] transition-all" style={{ width: Math.round((step / questions.length) * 100) + "%" }}/></div>
        <div className="p-6 sm:p-10">
          <p className="mb-3 text-xs font-extrabold uppercase tracking-wider text-[#0052A4]">Question {step + 1} of {questions.length}</p>
          <h2 ref={headingRef} id="quiz-heading" tabIndex={-1} className="text-2xl font-black leading-tight text-[#002F6C] sm:text-3xl">{questions[step].title}</h2>
          <p className="mt-3 text-sm text-slate-600">{questions[step].context}</p>
          <div className="mt-8 space-y-3">
            {questions[step].options.map((option, index) => <button key={option} type="button" onClick={() => selectOption(index)}
              className="flex w-full items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-left font-semibold text-slate-800 transition-colors hover:border-blue-500 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-500">
              <span>{option}{answers[step] === index && <span className="ml-2 text-xs font-bold text-[#0052A4]">Previous answer</span>}</span><ChevronRight className="shrink-0 text-[#0052A4]" size={18}/>
            </button>)}
          </div>
          {step > 0 && <button type="button" className="mt-6 flex items-center gap-1 text-sm font-bold text-slate-500 hover:text-[#002F6C]" onClick={() => setStep(step - 1)}><ChevronLeft size={16}/> Previous question</button>}
        </div>
      </> : !resultsUnlocked ? <div className="p-6 sm:p-10">
        <div className="mx-auto max-w-xl text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#E8F1FF] text-[#002F6C]"><ShieldCheck size={30}/></div>
          <p className="mt-5 text-xs font-black uppercase tracking-[.2em] text-[#0052A4]">All six questions complete</p>
          <h2 ref={headingRef} id="quiz-heading" tabIndex={-1} className="mt-3 text-2xl font-black leading-tight text-[#002F6C] sm:text-3xl">Unlock your vacation profile</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">Enter your name and email to see your travel profile and tips for your next vacation.</p>
        </div>
        <QuizOptIn answers={answers} onSending={setSendingLead} onAccepted={() => setResultsUnlocked(true)}/>
        <button type="button" className="mt-6 flex items-center gap-1 text-sm font-bold text-slate-500 hover:text-[#002F6C]" disabled={sendingLead} onClick={() => setStep(questions.length - 1)}><ChevronLeft size={16}/> Back to last question</button>
      </div> : <div className="p-6 sm:p-9">
        <div className="inline-flex items-center gap-2 rounded-full bg-green-50 px-3 py-1.5 text-xs font-bold text-green-700"><CheckCircle2 size={15}/> Your results are ready</div>
        <div className={"mt-5 flex items-center gap-4 rounded-2xl bg-gradient-to-br p-5 " + traveler.color}>
          <div className="flex h-12 w-12 shrink-0 sm:h-20 sm:w-20 items-center justify-center rounded-2xl border border-white bg-white/80 text-[#002F6C] shadow-sm"><ProfileIcon aria-hidden="true" className="h-7 w-7 sm:h-11 sm:w-11" strokeWidth={1.6}/></div>
          <div><p className="text-xs font-extrabold uppercase tracking-wide text-[#0052A4]">Your traveler type</p><h2 ref={headingRef} id="quiz-heading" tabIndex={-1} className="mt-1 text-xl font-black text-[#002F6C] sm:text-2xl">{traveler.label}</h2><p className="mt-1 text-xs font-bold text-slate-600">{traveler.badge}</p></div>
        </div>
        <p className="mt-4 leading-relaxed text-slate-600">{traveler.detail}</p>
        <div className="mt-5 rounded-2xl border border-blue-100 bg-[#F1F6FF] p-5">
          <p className="text-xs font-black uppercase tracking-wider text-[#0052A4]">Your travel snapshot</p>
          <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-slate-500">Nights per year</dt><dd className="font-bold text-slate-800">{questions[2].options[answers[2]]}</dd></div>
            <div><dt className="text-slate-500">Preferred lodging</dt><dd className="font-bold text-slate-800">{questions[1].options[answers[1]]}</dd></div>
            <div><dt className="text-slate-500">Travel companions</dt><dd className="font-bold text-slate-800">{questions[0].options[answers[0]]}</dd></div>
            <div><dt className="text-slate-500">Typical weekly lodging budget</dt><dd className="font-bold text-slate-800">{questions[3].options[answers[3]]}</dd></div>
            <div><dt className="text-slate-500">Your biggest booking challenge</dt><dd className="font-bold text-slate-800">{questions[4].options[answers[4]]}</dd></div>
            <div><dt className="text-slate-500">Your top travel priority</dt><dd className="font-bold text-slate-800">{questions[5].options[answers[5]]}</dd></div>
          </dl>
        </div>
        <div className="mt-4 rounded-2xl border-l-4 border-amber-400 bg-amber-50 p-4"><strong className="text-sm text-[#002F6C]">Your best next step</strong><p className="mt-1 text-sm text-slate-700">{traveler.tip}</p><p className="mt-2 text-sm text-slate-700">{frustrationTip}</p></div>
        <div className="mt-8 border-t border-slate-200 pt-7">
          <div className="flex items-center gap-2 text-[#002F6C]"><PlayCircle size={21}/><h3 className="text-xl font-black">See how the travel membership works</h3></div>
          <p className="mt-2 text-sm text-slate-600">Use the tips above to compare your next trip with the booking options in this Travorium introduction.</p>
          <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" aria-label="Membership video steps">{["Welcome","How it works","How to join"].map((label,index)=><button key={label} type="button" aria-pressed={activeVideo===index} onClick={()=>setActiveVideo(index)} className={"rounded-lg px-2 py-3 text-xs font-extrabold "+(activeVideo===index?"bg-[#002F6C] text-white":"text-slate-700")}>{label}</button>)}</div>
          <div className="mt-3 aspect-video overflow-hidden rounded-2xl bg-slate-900"><iframe key={activeVideo} title={["Introduction to Travorium","How the membership works","Joining walkthrough"][activeVideo]} src={[WELCOME_VIDEO_URL,HOW_VIDEO_URL,SIGNUP_VIDEO_URL][activeVideo]} loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen className="h-full w-full border-0"/></div>
          <p className="mt-5 text-sm text-slate-600">This is an optional paid membership. We may earn compensation if you enroll through our link. Review current prices, recurring charges and cancellation terms before enrolling.</p>
          <a href={ENROLL_URL} rel="sponsored" className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#002F6C] px-5 py-4 text-center text-sm font-extrabold text-white hover:bg-[#00448D]">See plans and join through Roger Reed <ArrowUpRight size={18} className="shrink-0"/></a>
        </div>
    
      </div>}
    </div>
  ;
}


const faqs = [
  ["Is this a timeshare?", "No Time to Share provides travel education and introduces an optional paid travel membership, not a timeshare purchase. Review the membership agreement, fees and conditions before deciding."],
  ["Will I definitely save money?", "No. Compare the same dates, room type, occupancy, taxes, resort fees, booking terms and the full cost of membership. Rates and availability vary."],
  ["Why do some members see different prices?", "Different booking channels may offer different rates and terms. A member rate is not necessarily lower than a public or direct booking rate."],
  ["How much does membership cost?", "Plans may include enrollment fees and recurring dues. Check the current plan price and cancellation terms before enrolling."],
  ["What are Travel Points?", "Travorium Travel Points may reduce eligible bookings subject to program limits, availability and an active membership. They are not cash. Review the current program terms."],
  ["Do you receive compensation if I join?", "Yes, we may earn referral compensation through our Travorium enrollment link. No purchase is required to take our travel quiz."]
];
const previewViewId=crypto.randomUUID();
export default function App() {
  useEffect(()=>{const controller=new AbortController();fetch('/api/public?ntts=1',{signal:controller.signal}).then(async response=>{if(!response.ok)return;const binding=await response.json();await fetch('/api/public',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'view',id:binding.publicationId,eventId:previewViewId,source:'NTTS Preview'}),signal:controller.signal});}).catch(()=>{});return()=>controller.abort();},[]);
  const [menuOpen,setMenuOpen]=useState(false);
  const [videoOpen,setVideoOpen]=useState(false);
  const [faqOpen,setFaqOpen]=useState(null);
  const startQuiz=()=>{setMenuOpen(false);document.getElementById("embedded-quiz")?.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});};
  const links=[["How it works","#learn"],["Our Orlando trip","#proof"],["Travel quiz","#embedded-quiz"],["FAQ","#questions"]];
  return <div id="home" className="min-h-screen bg-[#F5F7FA] font-sans text-slate-900 antialiased">
    <nav className="sticky top-0 z-50 border-b border-white/10 bg-[#002F6C] shadow-md" aria-label="Main navigation">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:px-6">
        <Brand/>
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          <Button onClick={startQuiz} className="!rounded-full !px-3 !py-2.5 !text-[11px] sm:!px-5 sm:!text-sm">Take the quiz <ArrowRight size={14}/></Button>
          <button id="mobile-nav-toggle" type="button" onClick={()=>setMenuOpen(!menuOpen)} className="rounded-full p-2 text-white hover:bg-white/15" aria-label={menuOpen?"Close menu":"Open menu"} aria-expanded={menuOpen}>{menuOpen?<X size={20}/>:<Menu size={20}/>}</button>
        </div>
      </div>
      {menuOpen&&<div className="border-t border-white/10 bg-[#001D45] px-5 py-5"><div className="mx-auto flex max-w-6xl flex-col gap-4 text-sm font-bold text-white">{links.map(([label,url])=><a key={url} href={url} onClick={()=>setMenuOpen(false)}>{label}</a>)}</div></div>}
    </nav>
    <header className="relative overflow-hidden bg-[#001D45] text-white">
      <div className="absolute inset-0 bg-cover bg-center opacity-15" style={{backgroundImage:"url("+HERO_IMAGE+")"}}/>
      <div className="relative mx-auto grid max-w-6xl items-center gap-5 px-5 py-8 text-center sm:px-6 sm:py-14 lg:grid-cols-2 lg:gap-10 lg:py-16 lg:text-left">
        <div><h1 className="text-3xl font-black uppercase leading-[1.07] tracking-tight sm:text-4xl lg:text-5xl">Love vacations.<span className="mt-1 block text-[#FFC000]">Not timeshare pressure.</span></h1><p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-blue-100 sm:text-base lg:mx-0">Discover a different way to compare resort stays and explore whether an optional travel membership fits the way you vacation.</p></div>
        <div className="lg:row-span-2">
          <div className="overflow-hidden rounded-2xl border border-white/20 bg-[#00132D] shadow-xl">
            <div id="orlando-video" className="relative aspect-video">
              {videoOpen?<iframe src={ORLANDO_VIDEO_URL} title="Our real Orlando villa walkthrough" allow="encrypted-media; picture-in-picture; autoplay" allowFullScreen className="absolute inset-0 h-full w-full border-0"/>:<button type="button" onClick={()=>setVideoOpen(true)} className="absolute inset-0 flex w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#173E6B] to-[#00132D] px-4 text-center text-white hover:from-[#245687] focus-visible:outline focus-visible:outline-amber-300"><PlayCircle size={52} className="text-[#FFC000]" strokeWidth={1.5}/><span className="font-black">Watch our actual Orlando stay</span></button>}
            </div>
            <div className="p-3 text-left"><div className="text-xs font-bold uppercase tracking-wide text-amber-300">8 days • approx. 1,300 sq. ft. • just over $300</div><p className="mt-1 text-xs text-blue-100">Our reported villa booking amount, not a current quote or total vacation cost.</p></div>
          </div>
        </div>
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start"><Button onClick={startQuiz} className="w-full sm:w-auto">Take the travel quiz <ArrowRight size={18}/></Button><a className="px-2 py-2 text-sm font-bold text-blue-100 underline underline-offset-4 hover:text-amber-300" href="#proof">See our trip story</a></div>
      </div>
    </header>
    <main>
      <section id="learn" className="scroll-mt-24 border-b border-slate-200 bg-white px-5 py-9 sm:py-12">
        <div className="mx-auto max-w-6xl"><h2 className="text-center text-2xl font-black text-[#002F6C] sm:text-3xl">A smarter way to compare vacations</h2><div className="mt-5 grid gap-4 md:grid-cols-3">{education.map(item=><article key={item.title} className="rounded-2xl border border-slate-200 bg-slate-50 p-5"><CheckCircle2 size={22} className="mb-3 text-[#002F6C]"/><h3 className="font-black text-[#002F6C]">{item.title}</h3><p className="mt-2 text-sm leading-relaxed text-slate-600">{item.detail}</p></article>)}</div></div>
      </section>
      <section id="proof" className="scroll-mt-24 px-5 py-12 sm:py-16">
        <div className="mx-auto max-w-5xl">
          <div className="text-center"><h2 className="text-3xl font-black text-[#002F6C] sm:text-4xl">Real resort stay. Real experience.</h2><p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600">We shared our Orlando villa stay because we wanted more space without letting lodging consume our vacation budget.</p></div>
          <div className="mt-7 grid grid-cols-3 divide-x divide-white/20 rounded-2xl bg-[#002F6C] px-2 py-5 text-center text-white shadow-lg sm:px-6">{[["Time away","8 days"],["Villa space","1,300 sq. ft."],["Booking amount","Just over $300"]].map(([label,value])=><div key={label} className="px-2"><p className="text-[11px] font-bold uppercase text-amber-200">{label}</p><p className="mt-2 text-base font-black sm:text-2xl">{value}</p></div>)}</div>
          <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"><h3 className="text-xl font-black text-[#002F6C]">One trip isn't a promise.</h3><p className="mt-3 text-sm leading-relaxed text-slate-600">The amount above is from our original Orlando trip story. It is not a comparison against a verified public rate and does not represent all vacation costs or every membership payment. Member prices, eligible Travel Points, fees and availability vary.</p><div className="mt-5 grid gap-3 sm:grid-cols-2">{["Same dates, room and occupancy","Taxes and mandatory charges","Refund and cancellation terms","Enrollment and ongoing membership costs"].map(v=><div key={v} className="flex items-start gap-2 text-sm font-semibold text-slate-700"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-[#002F6C]"/>{v}</div>)}</div><div className="mt-6 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between"><a href="#orlando-video" onClick={()=>setVideoOpen(true)} className="inline-flex items-center gap-2 text-sm font-bold text-[#002F6C]"><PlayCircle size={20}/> Watch the villa walkthrough</a><Button onClick={startQuiz} className="!bg-[#002F6C] !text-white">Find your vacation fit <ArrowRight size={17}/></Button></div></div>
        </div>
      </section>
      <section id="embedded-quiz" className="scroll-mt-24 border-y border-slate-200 bg-white px-4 py-12 sm:py-16">
        <div className="mx-auto mb-7 max-w-xl text-center"><h2 className="text-3xl font-black text-[#002F6C] sm:text-4xl">What kind of traveler are you?</h2><p className="mt-3 text-sm leading-relaxed text-slate-600">Answer six quick questions to get a travel profile and practical tips. No purchase required.</p></div>
        <EmbeddedQuiz/>
      </section>
      <section className="px-5 py-10 sm:py-12"><div className="mx-auto flex max-w-4xl flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:p-8"><div aria-hidden="true" className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-[#E8F1FF] text-xl font-black text-[#002F6C]">RR</div><div className="flex-1"><h2 className="text-xl font-black text-[#002F6C]">Meet {TEMPLATE_CONFIG.host}</h2><p className="mt-2 text-sm leading-relaxed text-slate-600">My wife Sarah and I share our own vacation experiences so you can compare your options with confidence. We believe travel should be about making memories, not feeling pressured into buying something.</p><a href={TEMPLATE_CONFIG.telegram} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-[#002F6C]">Join our travel community <ArrowUpRight size={15}/></a></div></div></section>
      <section id="questions" className="scroll-mt-24 bg-white px-5 py-12 sm:py-16"><div className="mx-auto max-w-3xl"><h2 className="text-center text-3xl font-black text-[#002F6C]">Common questions</h2><div className="mt-7 space-y-3">{faqs.map(([question,answer],i)=><div key={question} className="overflow-hidden rounded-2xl border border-slate-200"><button type="button" aria-expanded={faqOpen===i} onClick={()=>setFaqOpen(faqOpen===i?null:i)} className="flex w-full items-center justify-between gap-4 bg-slate-50 p-4 text-left font-bold text-[#002F6C]">{question}<ChevronDown size={18} className={"shrink-0 transition-transform "+(faqOpen===i?"rotate-180":"")}/></button>{faqOpen===i&&<p className="p-4 text-sm leading-relaxed text-slate-600">{answer}</p>}</div>)}</div></div></section>
    </main>
    <footer className="bg-[#001A3B] px-5 pb-24 pt-9 text-slate-300 sm:px-8"><div className="mx-auto max-w-6xl"><div className="flex flex-wrap items-center justify-between gap-5 border-b border-white/15 pb-6"><Brand/><div className="flex items-center gap-5 text-sm"><a href="/ntts-preview/privacy.html">Privacy</a><a href="/ntts-preview/terms.html">Terms</a></div></div><p className="mt-5 max-w-4xl text-sm leading-relaxed">No Time to Share is an independent travel education and referral website. We may earn compensation through our Travorium enrollment link. Membership fees and booking conditions apply. Prices and availability vary. We do not sell or finance timeshares.</p><p className="mt-4 text-xs">© {new Date().getFullYear()} {TEMPLATE_CONFIG.brand}.</p></div></footer>
    <a href={TEMPLATE_CONFIG.platformUrl} target="_blank" rel="noopener noreferrer" className="fixed bottom-3 right-3 z-40 inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#001D45] px-4 py-2.5 text-xs font-semibold text-white shadow-lg hover:bg-[#002F6C] focus-visible:outline focus-visible:outline-amber-300"><span className="text-amber-300">Powered by</span> Travel Pro X <ArrowUpRight size={14}/></a>
  </div>
}
