// Storage uses map rows for Standard/Enterprise compatibility; APIs retain legacy pairs.
export const storedAnswers=(questions,answers)=>answers.map((answer,i)=>({question:questions[i].text,answer:questions[i].options[answer].text}));
export const answerPairs=rows=>(rows||[]).map(row=>Array.isArray(row)?row:[row.question,row.answer]);
