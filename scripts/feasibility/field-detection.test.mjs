import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

test('F-03/F-05: native text positions and local label suggestions', async () => {
  const doc=await PDFDocument.create();
  const font=await doc.embedFont(StandardFonts.Helvetica);
  const page=doc.addPage([612,792]);
  page.setCropBox(20,30,560,720);
  const fixtures=[['Signature:',100,600,'SIGNATURE'],['Initials:',100,500,'INITIALS'],['Date:',100,400,'DATE'],['Not a signature instruction',100,300,null]];
  for(const [label,x,y] of fixtures) page.drawText(label,{x,y,size:12,font});
  const pdf=await getDocument({data:(await doc.save()).slice(),isEvalSupported:false,useSystemFonts:true}).promise;
  try {
    const p=await pdf.getPage(1), content=await p.getTextContent();
    const labels=new Map([['signature:','SIGNATURE'],['initials:','INITIALS'],['date:','DATE']]);
    const suggestions=[];
    for(const [label,x,y,type] of fixtures){
      const item=content.items.find(i=>i.str===label);
      assert.ok(item,label);
      assert.ok(Math.abs(item.transform[4]-x)<.01 && Math.abs(item.transform[5]-y)<.01);
      const detected=labels.get(item.str.trim().toLowerCase());
      assert.equal(detected??null,type);
      if(detected){
        const rect={x:item.transform[4]+item.width+8,y:item.transform[5]-4,w:120,h:24};
        assert.ok(rect.x>=p.view[0] && rect.y>=p.view[1] && rect.x+rect.w<=p.view[2] && rect.y+rect.h<=p.view[3]);
        suggestions.push({type:detected,rect});
      }
    }
    assert.equal(suggestions.length,3);
    assert.ok(suggestions.every(s=>!('value' in s)));
    console.log('4 native label positions; 3 bounded suggestions; 1 negative fixture passed');
  } finally {await pdf.destroy();}
});
