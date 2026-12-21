export const vacationFitTemplate='vacation-fit';
export const hasVacationFit=entitlements=>['business','first','first_arcade'].includes(entitlements.plan);

export function vacationFitDraft(name){
 const question=(text,answers)=>({text,options:answers.map((text,result)=>({text,result}))});
 return {
  website:{
   template:vacationFitTemplate,brandName:name,primary:'#10294c',accent:'#ffc34d',
   tagline:'Find a vacation that fits your travel style.',
   bio:'Compare your options with confidence. Take a short quiz for practical ideas based on how you want to travel.',
   backgroundSource:'solid',sections:{
    videoTitle:'Know what to look for in a vacation stay',videoDescription:'Compare space, amenities and the full price before you choose where to stay.',
    quizTitle:'Find your vacation fit',quizDescription:'Get a travel profile and tips for your next trip.',
    quizButton:'Take the travel quiz',hideComparison:true,
    disclosure:'Trip prices and availability vary. Review the full cost and booking terms before committing.'
   }
  },
  quiz:{
   id:'vacation-fit-starter',type:'travel',brand:name,title:'Your Vacation Fit Check',
   intro:'Tell us what matters to you when you travel.',cta:'Use these tips to compare the total cost and terms before you book.',
   questions:[
    question('Who are you traveling with?',['Solo or with my partner','Family or multiple generations','A group of friends']),
    question('What kind of stay works for you?',['Simple, budget-friendly lodging','A hotel or rental with extra space','A resort with more amenities']),
    question('Which matters most for your next trip?',['Keeping the total cost down','Room for everyone to relax','A comfortable resort experience']),
    question('What would help you plan with more confidence?',['Comparing fees and prices','Finding the right room or suite','Understanding what a resort includes'])
   ],
   results:[
    {title:'Value-focused traveler',description:'Compare equivalent dates and room types. Include fees, transportation and cancellation terms in your budget.'},
    {title:'Space-first traveler',description:'Compare suites and vacation rentals by total occupancy, room layout and how close they are to your plans.'},
    {title:'Resort-focused traveler',description:'Make a shortlist of amenities you will use, then check which ones are included in the actual rate.'}
   ]
  }
 };
}
