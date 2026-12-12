// Mariana & Lucas — respostas do convite.
// 1. Abra uma planilha na conta que receberá as confirmações.
// 2. Em Extensões > Apps Script, cole este arquivo e execute configurarPlanilha.
// 3. Implante como aplicativo da Web: executar como você; acesso a qualquer pessoa.
// 4. Cole a URL terminada em /exec em formulario, no config.js do site.
// Este script usa uma aba própria e não altera listas antigas.

const NOME_ABA = 'Respostas do convite';
const MAX_PESSOAS = 20;
const CABECALHO = ['Recebido em', 'Nome', 'Resposta', 'Número de pessoas', 'Mensagem aos noivos', 'Identificador'];

function configurarPlanilha() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet();
  if (!planilha) throw new Error('Abra o script a partir da planilha que receberá as respostas.');
  PropertiesService.getScriptProperties().setProperty('PLANILHA_ID', planilha.getId());
  let aba = planilha.getSheetByName(NOME_ABA);
  if (!aba) aba = planilha.insertSheet(NOME_ABA);
  if (aba.getLastRow() === 0) {
    aba.appendRow(CABECALHO);
    aba.getRange(1, 1, 1, CABECALHO.length).setBackground('#222222').setFontColor('#ffffff').setFontWeight('bold');
    aba.setFrozenRows(1);
    aba.setColumnWidth(1, 180);
    aba.setColumnWidth(2, 280);
    aba.setColumnWidth(3, 160);
    aba.setColumnWidth(4, 150);
    aba.setColumnWidth(5, 400);
    aba.setColumnWidth(6, 310);
    aba.getRange('A:A').setNumberFormat('dd/MM/yyyy HH:mm:ss');
    aba.getRange('E:E').setWrap(true);
  } else {
    const header = aba.getRange(1, 1, 1, CABECALHO.length).getValues()[0];
    const normalizedHeader = header.map((value, i) => i === 1 && value === 'Nome completo' ? 'Nome' : value);
    if (normalizedHeader.join('|') !== CABECALHO.join('|')) throw new Error('A aba já existe com outro formato. Use uma nova planilha para preservar os dados.');
    if (header[1] === 'Nome completo') aba.getRange(1, 2).setValue('Nome');
  }
  planilha.setSpreadsheetTimeZone('America/Sao_Paulo');
}

function respostaJson_(objeto) {
  return ContentService.createTextOutput(JSON.stringify(objeto)).setMimeType(ContentService.MimeType.JSON);
}

function textoSeguro_(valor) {
  // Evita que textos de convidados sejam interpretados como fórmulas na planilha.
  return /^[\s\u0000-\u001f]*[=+@-]/.test(valor) ? "'" + valor : valor;
}

function doPost(evento) {
  const lock = LockService.getScriptLock();
  try {
    if (!evento || !evento.postData || evento.postData.contents.length > 12000) return respostaJson_({ ok: false });
    const data = JSON.parse(evento.postData.contents);
    const nome = typeof data.nome === 'string' ? data.nome.trim().replace(/\s+/g, ' ') : '';
    const presenca = data.presenca;
    const pessoas = Number(data.pessoas);
    const mensagem = typeof data.mensagem === 'string' ? data.mensagem.trim() : '';
    const chave = typeof data.chave === 'string' ? data.chave : '';
    if (nome.length === 0 || nome.length > 120) return respostaJson_({ ok: false });
    if (!['sim', 'nao'].includes(presenca) || mensagem.length > 1200) return respostaJson_({ ok: false });
    if (!Number.isInteger(pessoas) || (presenca === 'sim' ? pessoas < 1 || pessoas > MAX_PESSOAS : pessoas !== 0)) return respostaJson_({ ok: false });
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(chave)) return respostaJson_({ ok: false });

    lock.waitLock(10000);
    const id = PropertiesService.getScriptProperties().getProperty('PLANILHA_ID');
    if (!id) return respostaJson_({ ok: false });
    const aba = SpreadsheetApp.openById(id).getSheetByName(NOME_ABA);
    if (!aba) return respostaJson_({ ok: false });
    const last = aba.getLastRow();
    if (last > 1) {
      const anterior = aba.getRange(2, 6, last - 1, 1).createTextFinder(chave).matchEntireCell(true).findNext();
      if (anterior) {
        const row = aba.getRange(anterior.getRow(), 1, 1, CABECALHO.length).getValues()[0];
        const mesmoNome = row[1] === nome || row[1] === textoSeguro_(nome);
        const mesmaMensagem = row[4] === mensagem || row[4] === textoSeguro_(mensagem);
        const mesmoConteudo = mesmoNome && row[2] === (presenca === 'sim' ? 'Estarei lá' : 'Não poderei ir') && Number(row[3]) === pessoas && mesmaMensagem;
        if (mesmoConteudo) return respostaJson_({ ok: true, chave: chave, presenca: presenca, registradoEm: new Date(row[0]).toISOString() });
        // Alterações da mesma resposta usam a mesma chave, sem duplicar o convidado.
        const atualizadoEm = new Date();
        aba.getRange(anterior.getRow(), 1, 1, CABECALHO.length).setValues([[atualizadoEm, textoSeguro_(nome), presenca === 'sim' ? 'Estarei lá' : 'Não poderei ir', pessoas, textoSeguro_(mensagem), chave]]);
        SpreadsheetApp.flush();
        return respostaJson_({ ok: true, chave: chave, presenca: presenca, registradoEm: atualizadoEm.toISOString() });
      }
    }
    const agora = new Date();
    aba.appendRow([agora, textoSeguro_(nome), presenca === 'sim' ? 'Estarei lá' : 'Não poderei ir', pessoas, textoSeguro_(mensagem), chave]);
    SpreadsheetApp.flush();
    return respostaJson_({ ok: true, chave: chave, presenca: presenca, registradoEm: agora.toISOString() });
  } catch (_) {
    return respostaJson_({ ok: false });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}
