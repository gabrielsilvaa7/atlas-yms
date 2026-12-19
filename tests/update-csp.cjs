// Execute depois de modificar o script do index.html.
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const file=require('node:path').join(__dirname,'../index.html');
const html=fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if(scripts.length!==1)throw Error('Revise a política de scripts');
const hash=createHash('sha256').update(scripts[0][1]).digest('base64');
const output=html.replace(/script-src 'sha256-[^']+'/, "script-src 'sha256-"+hash+"'");
if(!output.includes("script-src 'sha256-"+hash+"'"))throw Error('Política ausente');
if(process.argv.includes('--check')){
 if(output!==html)throw Error('Atualize o hash CSP antes de publicar');
}else fs.writeFileSync(file,output);
