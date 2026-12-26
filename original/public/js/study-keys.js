export const speakingSamplePrefix='mutolaa.speaking-sample.1/';
export const removedFolderPrefix='mutolaa.vocab-removed.1/';
export const satPrefix='mutolaa.sat.1/';
export const sampleLimit=12000;
export const studyPrefixes=['mutolaa.studio.v1.','mutolaa.removed.v1/','mutolaa.vocabulary.1/','mutolaa.vocab-visit.1/','mutolaa.vocab-transcript.1/','mutolaa.writing-draft.1/','mutolaa.speakup.1/',speakingSamplePrefix,removedFolderPrefix,satPrefix];
export function studyKind(key){return typeof key==='string'?studyPrefixes.findIndex(p=>key.startsWith(p)):-1;}
export const materialKey=(book,test,slot)=>book+'/'+test+'/'+slot;
