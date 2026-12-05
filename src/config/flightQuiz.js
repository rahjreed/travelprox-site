import { plans, teamPartner } from './plans.js';

// Approved discovery questions. Contextual answers personalize the result; only
// stated current capability needs raise the individual tier. Team intent is separate.
export const flightQuestions = [
  {
    "title": "What best describes your current travel business?",
    "options": [
      {
        "label": "I'm considering starting a travel business.",
        "tier": 0
      },
      {
        "label": "I've recently started my travel business.",
        "tier": 0
      },
      {
        "label": "I have an established travel business.",
        "tier": 0
      },
      {
        "label": "I lead an organization of travel professionals.",
        "tier": 0
      }
    ]
  },
  {
    "title": "What would you like to accomplish through social media marketing?",
    "options": [
      {
        "label": "Attract more travel customers.",
        "tier": 0
      },
      {
        "label": "Recruit new travel business partners.",
        "tier": 0
      },
      {
        "label": "Build my brand and strengthen customer relationships.",
        "tier": 0
      },
      {
        "label": "All of the above.",
        "tier": 0
      }
    ]
  },
  {
    "title": "What are your biggest challenges when creating social media content?",
    "options": [
      {
        "label": "Coming up with engaging content ideas.",
        "tier": 0
      },
      {
        "label": "Knowing what to say and feeling confident on camera.",
        "tier": 0
      },
      {
        "label": "Staying consistent and holding myself accountable.",
        "tier": 0
      },
      {
        "label": "All of the above.",
        "tier": 0
      }
    ]
  },
  {
    "title": "What would make your current marketing strategy more effective?",
    "options": [
      {
        "label": "Learning how to capture attention and spark curiosity.",
        "tier": 0
      },
      {
        "label": "Turning social media engagement into qualified leads.",
        "tier": 1
      },
      {
        "label": "Organizing prospects and improving my follow-up process.",
        "tier": 1
      },
      {
        "label": "All of the above.",
        "tier": 1
      }
    ]
  },
  {
    "title": "When someone expresses interest in your travel business, what typically happens next?",
    "options": [
      {
        "label": "I communicate with them through direct messages.",
        "tier": 0
      },
      {
        "label": "I send them a website or business presentation.",
        "tier": 0
      },
      {
        "label": "I manually collect their information and follow up.",
        "tier": 0
      },
      {
        "label": "I use an established marketing funnel and lead management system.",
        "tier": 0
      }
    ]
  },
  {
    "title": "What type of online presence would you prefer for your travel business?",
    "options": [
      {
        "label": "Social media without a dedicated website.",
        "tier": 0
      },
      {
        "label": "A personalized travel marketing website.",
        "tier": 1
      },
      {
        "label": "A professional white-label marketing website.",
        "tier": 2
      },
      {
        "label": "A white-label marketing website with my own custom domain.",
        "tier": 2
      }
    ]
  },
  {
    "title": "How many personalized marketing funnels would benefit your business?",
    "options": [
      {
        "label": "I'm not ready to use marketing funnels yet.",
        "tier": 0
      },
      {
        "label": "One or two funnels.",
        "tier": 1
      },
      {
        "label": "Three to five funnels.",
        "tier": 2
      },
      {
        "label": "Six to ten funnels.",
        "tier": 3
      }
    ]
  },
  {
    "title": "What would you like to understand about your marketing performance?",
    "options": [
      {
        "label": "Which social media platforms generate the most interest.",
        "tier": 0
      },
      {
        "label": "Which marketing campaigns generate the most leads.",
        "tier": 0
      },
      {
        "label": "How effectively my marketing funnels are performing.",
        "tier": 0
      },
      {
        "label": "All of the above.",
        "tier": 0
      }
    ]
  },
  {
    "title": "Which resources would help you become a more effective travel marketer?",
    "options": [
      {
        "label": "Marketing education and professional content creation tools.",
        "tier": 0
      },
      {
        "label": "A gamified dashboard that encourages consistency and accountability.",
        "tier": 0
      },
      {
        "label": "Automated lead collection, marketing analytics and follow-up tools.",
        "tier": 1
      },
      {
        "label": "All of the above.",
        "tier": 1
      }
    ]
  },
  {
    "title": "What is your ultimate vision for your travel business?",
    "options": [
      {
        "label": "Become a confident, consistent and successful travel marketer.",
        "tier": 0
      },
      {
        "label": "Build a recognizable brand with a dependable lead-generation system.",
        "tier": 0
      },
      {
        "label": "Scale my personal business through multiple targeted marketing campaigns.",
        "tier": 0
      },
      {
        "label": "Equip my entire organization with a duplicatable marketing system.",
        "tier": 0,
        "team": true
      }
    ]
  }
];

const ids = ["launch","economy","business","first"];
const names = {"launch":"Launch","economy":"Economy","business":"Business Class","first":"First Class"};
const benefits = {
  "launch": [
    "Creator Tools — Mr. Prompterson",
    "Prompt Studio and Marketing No-Crash Course",
    "Gamified Dashboard and Marketing Passport"
  ],
  "economy": [
    "Everything in Launch",
    "Brand Studio, Lead Studio and Smart Marketing Links",
    "Two quiz funnels and basic analytics"
  ],
  "business": [
    "Everything in Economy",
    "Five quiz funnels, white labeling and custom domain",
    "Advanced analytics and follow-up reminders"
  ],
  "first": [
    "Everything in Business Class",
    "Ten customizable quiz funnels",
    "Multiple targeted campaigns"
  ]
};
const descriptions = {
  "launch": "Your stated immediate needs are content creation, marketing education and consistency. Launch is the starting point for those tools. When you are ready to track marketing performance, generate leads or build a website, Economy adds those capabilities.",
  "economy": "You want tools to turn social media attention into leads, organize prospects or establish a marketing website. Economy supports those needs with up to two quiz funnels, basic tracking and a private lead dashboard. Advanced follow-up reminders and white labeling are available in Business Class.",
  "business": "You want a white-label website, a custom domain or more funnel capacity. Business Class covers these needs and adds advanced analytics and follow-up reminders.",
  "first": "You want six to ten personalized funnels. First Class provides the additional capacity and multiple targeted campaigns."
};

export function recommendFlight(answers){
  if(!Array.isArray(answers)||answers.length!==flightQuestions.length||Object.keys(answers).length!==flightQuestions.length||answers.some((a,i)=>!Number.isInteger(a)||!flightQuestions[i].options[a]))throw new TypeError('A valid answer to every flight question is required');
  const selected=answers.map((a,i)=>flightQuestions[i].options[a]);
  const tier=Math.max(...selected.map(a=>a.tier));
  const insights=[
    {label:'Your business stage',value:selected[0].label},
    {label:'Your marketing goals',value:answers[1]===3?'Attract customers, recruit partners and build your brand':selected[1].label},
    {label:'Your content focus',value:answers[2]===3?'Content ideas, video confidence and consistency':selected[2].label},
    {label:'Your tracking interests',value:answers[7]===3?'Social channels, campaigns and funnel performance':selected[7].label}
  ];
  const nextStep=answers[4]<3?'Start by creating a consistent path from content to a conversation, and add a structured lead funnel when your plan supports it.':'Build on your existing funnel process and review your marketing performance as your plan allows.';
  if(selected.some(a=>a.team)){
    return {id:'first',name:names.first,monthlyCents:plans.first.monthlyCents,trialDays:plans.first.trialDays,benefits:benefits.first,description:'Your vision extends beyond your own travel business. We recommend First Class as your individual flight plan so you can experience the full marketing system and decide how it fits your organization.',insights,nextStep:'Explore the individual tools with First Class, or contact us directly to discuss a team rollout.',href:'/register/?plan=first',privateJet:{name:teamPartner.name,monthlyCents:teamPartner.monthlyCents,seats:teamPartner.seats,href:'#private-jet',description:'Based on your answers, you may also be a candidate for Private Jet, our separate organization membership. Give your team a shared marketing system with centralized branding, shared funnels, reassignable seats and private member lead dashboards. Standard seats include Economy features. First Class is not required to inquire about Private Jet; contact us to discuss the right setup for your organization.'}};
  }
  const id=ids[tier];
  return {id,name:names[id],monthlyCents:plans[id].monthlyCents,trialDays:plans[id].trialDays,benefits:benefits[id],description:descriptions[id],insights,nextStep,href:'/register/?plan='+id};
}
