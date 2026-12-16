import days from '../public/content/speaking-challenge.json' with {type:'json'};

import ids from '../public/content/speakup-ids.json' with {type:'json'};

export const speakUpQuestions=new Set(ids);
export const speakingQuestions=new Set(days.flatMap(day=>day.questions.map(question=>question.id)));
for(const id of speakUpQuestions)speakingQuestions.add(id);
