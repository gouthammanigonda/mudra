import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument,degrees,StandardFonts} from 'pdf-lib';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
test('F-03: synthetic PDF embedding and native viewport roundtrip',async()=>{
  const doc=await PDFDocument.create();
  const font=await doc.embedFont(StandardFonts.Helvetica);
  for(const rotation of [0,90,180,270]){
    const page=doc.addPage([612,792]);
    page.setCropBox(20,30,560,720);
    page.setRotation(degrees(rotation));
    page.drawText('Synthetic signature',{x:100,y:200,size:12,font});
  }
  const bytes=await doc.save();
  const pdf=await getDocument({data:bytes.slice(),isEvalSupported:false,useSystemFonts:true}).promise;
  try{
    assert.equal(pdf.numPages,4);
    let count=0;
    for(let i=1;i<=4;i++){
      const page=await pdf.getPage(i);
      assert.equal(page.rotate,(i-1)*90);
      assert.deepEqual(page.view,[20,30,580,750]);
      for(const scale of [.5,1,1.5,2,3]){
        const vp=page.getViewport({scale});
        for(const [x,y] of [[20,30],[100,200],[300,400],[580,750]]){
          const p=vp.convertToPdfPoint(...vp.convertToViewportPoint(x,y));
          assert.ok(Math.abs(p[0]-x)<1e-6 && Math.abs(p[1]-y)<1e-6);
          count++;
        }
      }
      const content=await page.getTextContent();
      assert.ok(content.items.some(x=>x.str==='Synthetic signature'));
    }
    console.log('Native PDF.js viewport round trips:',count);
  }finally{await pdf.destroy();}
});
