// Crie uma planilha NOVA na conta Dabi Visual. Abra Extensões > Apps Script.
// Execute configurarPlanilha uma vez antes de implantar o aplicativo da Web.
function configurarPlanilha() {
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  if(!ss) throw new Error('Abra o script a partir da nova planilha.');
  PropertiesService.getScriptProperties().setProperty('PLANILHA_ID',ss.getId());
  let sh=ss.getSheetByName('Lista de presença');
  if(!sh) sh=ss.insertSheet('Lista de presença');
  if(sh.getLastRow()===0){sh.appendRow(['Nome(s) conforme o convite','Confirmado em','Identificador']);sh.getRange('A1:C1').setBackground('#222222').setFontColor('#ffffff').setFontWeight('bold');sh.setFrozenRows(1);sh.setColumnWidth(1,330);sh.setColumnWidth(2,180);sh.setColumnWidth(3,290);sh.getRange('B:B').setNumberFormat('dd/mm/yyyy hh:mm:ss');}
  ss.setSpreadsheetTimeZone('America/Sao_Paulo');
}
function json(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}
function doPost(e){
  const lock=LockService.getScriptLock();
  try{
    const data=JSON.parse(e.postData.contents);const nome=String(data.nome||'').trim(),chave=String(data.chave||'');
    if(!nome||nome.length>120||!(/^[0-9a-f-]{36}$/i.test(chave)))return json({ok:false});
    lock.waitLock(10000);
    const sh=SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('PLANILHA_ID')).getSheetByName('Lista de presença');
    const last=sh.getLastRow();
    if(last>1 && sh.getRange(2,3,last-1,1).createTextFinder(chave).matchEntireCell(true).findNext())return json({ok:true,chave:chave});
    sh.appendRow([/^[=+@-]/.test(nome)?"'"+nome:nome,new Date(),chave]);
    return json({ok:true,chave:chave});
  }catch(err){return json({ok:false});}finally{if(lock.hasLock())lock.releaseLock();}
}
