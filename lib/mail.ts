export function base64(s:string){const bytes=new TextEncoder().encode(s);let binary='';for(const b of bytes)binary+=String.fromCharCode(b);return btoa(binary)}
export function buildMime(to:string,subject:string,body:string,resume:string,pdf?:string){
  if(!/^[^\s@<>;,\r\n]+@[^\s@<>;,\r\n]+\.[^\s@<>;,\r\n]+$/.test(to))throw new Error('Invalid recipient.');
  if(/[\r\n]/.test(subject)||subject.length>300)throw new Error('Invalid subject.');
  const boundary='applyflow-'+crypto.randomUUID();
  const wrap=(s:string)=>(base64(s).match(/.{1,76}/g)||[]).join('\r\n');
  const attachment=pdf?(pdf.match(/.{1,76}/g)||[]).join('\r\n'):wrap(resume);
  return [`To: ${to}`,`Subject: =?UTF-8?B?${base64(subject)}?=`,'MIME-Version: 1.0',`Content-Type: multipart/mixed; boundary="${boundary}"`,'',`--${boundary}`,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',wrap(body),`--${boundary}`,pdf?'Content-Type: application/pdf; name="Resume.pdf"':'Content-Type: text/plain; charset=UTF-8; name="Resume.txt"',`Content-Disposition: attachment; filename="Resume.${pdf?'pdf':'txt'}"`,'Content-Transfer-Encoding: base64','',attachment,`--${boundary}--`,''].join('\r\n');
}
