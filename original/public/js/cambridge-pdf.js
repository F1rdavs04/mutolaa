export async function openPdfText(file) {
  const pdfjs=await import('../vendor/pdfjs-5.4.624/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('../vendor/pdfjs-5.4.624/pdf.worker.min.mjs',import.meta.url).href;
  const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true});
  try {return await task.promise;} catch(error){await task.destroy();throw error;}
}
export async function extractPages(doc,first,last) {
  if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last<first||last>doc.numPages)
    throw new Error('PDF sahifalari 1 va '+doc.numPages+' oralig‘ida bo‘lishi kerak.');
  const pages=[];let length=0;
  for(let n=first;n<=last;n++) {
    const page=await doc.getPage(n);
    try{
      const result=await page.getTextContent();
      const text=result.items.filter(item=>typeof item.str==='string').map(item=>item.str+(item.hasEOL?'\n':' ')).join('').trim();
      length+=text.length;if(length>220000)throw new Error('Faqat shu qismga tegishli sahifalarni tanlang.');
      if(text)pages.push(text);
    } finally{page.cleanup();}
  }
  if(!pages.length)throw new Error('Bu sahifalarda matn qatlami topilmadi. Matnni qo‘lda kiriting yoki faylni chatga yuboring.');
  return pages.join('\n\n');
}
