import { plans, teamPartner } from './plans.js';

export const flightQuestions = [
  { title: 'What do you want your travel marketing to accomplish?', options: [
    { label: 'Create better content and post consistently', tier: 0 },
    { label: 'Build confidence on camera and learn marketing', tier: 0 },
    { label: 'Generate travel leads and new customer inquiries', tier: 1 },
    { label: 'Recruit travel business partners through online funnels', tier: 1 }
  ] },
  { title: 'What tools do you need after people see your content?', options: [
    { label: 'Content creation tools and a daily marketing routine', tier: 0 },
    { label: 'Trackable marketing links and basic analytics', tier: 1 },
    { label: 'A private lead dashboard to organize prospects', tier: 1 },
    { label: 'Advanced analytics, follow-up reminders and seasonal campaigns', tier: 2 }
  ] },
  { title: 'How many separate quiz funnels would you like to run?', options: [
    { label: 'None yet — I am focused on content', tier: 0 },
    { label: 'One or two funnels', tier: 1 },
    { label: 'Three to five funnels', tier: 2 },
    { label: 'Six to ten funnels', tier: 3 }
  ] },
  { title: 'How important is your own website branding?', options: [
    { label: 'I do not need a marketing website yet', tier: 0 },
    { label: 'A personalized travel website with TPX branding is fine', tier: 1 },
    { label: 'I want to remove Travel Pro X branding', tier: 2 },
    { label: 'I want to connect my own custom domain', tier: 2 }
  ] },
  { title: 'How will you use Travel Pro X?', options: [
    { label: 'For my own content and marketing routine', tier: 0 },
    { label: 'For my own lead generation and customer relationships', tier: 1 },
    { label: 'For multiple targeted campaigns in my own business', tier: 3 },
    { label: 'For an organization with centralized branding and member seats', tier: 1, team: true }
  ] }
];

const ids = ['launch', 'economy', 'business', 'first'];
const names = {launch:'Launch', economy:'Economy', business:'Business Class', first:'First Class'};
const benefits = {
  launch:['Creator Tools — Mr. Prompterson','Prompt Studio and Marketing No-Crash Course','Gamified Dashboard and Marketing Passport'],
  economy:['Everything in Launch','Brand Studio, Lead Studio and Smart Marketing Links','Two quiz funnels and basic analytics'],
  business:['Everything in Economy','Five quiz funnels, white labeling and custom domain','Advanced analytics and follow-up reminders'],
  first:['Everything in Business Class','Ten customizable quiz funnels','Multiple targeted campaigns']
};
const descriptions = {
  launch:'Your current priorities are content creation, marketing education and consistency. Launch gives you those tools without paying for features you do not need yet.',
  economy:'You are ready to turn social media attention into leads. Economy adds a personalized website, quiz funnels, tracking and a private lead dashboard.',
  business:'Your answers call for professional branding, more funnels or advanced follow-up tools. Business Class covers these needs.',
  first:'You need more funnel capacity or multiple targeted campaigns. First Class gives you the full individual marketing toolkit.'
};

export function recommendFlight(answers) {
  if (!Array.isArray(answers) || answers.length !== flightQuestions.length || answers.some((a,i)=>!Number.isInteger(a)||!flightQuestions[i].options[a]) || Object.keys(answers).length!==flightQuestions.length) {
    throw new TypeError('A valid answer to every flight question is required');
  }
  const selected = answers.map((a,i)=>flightQuestions[i].options[a]);
  const tier = Math.max(...selected.map(a=>a.tier));
  if (selected.some(a=>a.team)) {
    return { id:'team', name:teamPartner.name, monthlyCents:teamPartner.monthlyCents, benefits:['Centralized organization branding and shared funnels','50 seats with Economy features','Reassignable seats and private member lead dashboards'], description:'You need marketing tools for an organization. Private Jet provides centralized branding and a single organization subscription.'+(tier>1?' Standard seats include Economy features; discuss your additional funnel, branding or campaign requirements with us before enrolling.':''), href:'#private-jet' };
  }
  const id=ids[tier];
  return {id,name:names[id],monthlyCents:plans[id].monthlyCents,trialDays:plans[id].trialDays,benefits:benefits[id],description:descriptions[id],href:'/register/?plan='+id};
}
