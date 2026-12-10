// Texto do Guia do Usuário (capítulos, figuras e legendas). O gerador é `scripts/guia/gerar.mjs` (`npm run guia`).
// Cada figura `fig('nome', 'legenda')` corresponde a uma captura de tela de `gerar.mjs` (lista `TELAS`): ao criar uma figura
// nova, acrescente a captura lá. O texto é HTML simples; os valores citados (horários, regras) seguem CLAUDE.md.

/** Monta os capítulos. `dirImagens` é o diretório (relativo ao HTML) onde ficam as capturas. */
export function conteudo(dirImagens) {
  let n = 0;
  const fig = (f, leg, cls = '') => `<figure class="${cls}"><img src="${dirImagens}/${f}.png" alt=""><figcaption><b>Figura ${++n}.</b> ${leg}</figcaption></figure>`;
  const dica = (t) => `<div class="box dica"><b>Dica</b>${t}</div>`;
  const aviso = (t) => `<div class="box aviso"><b>Importante</b>${t}</div>`;
  const passos = (...p) => `<ol class="passos">${p.map(x => `<li>${x}</li>`).join('')}</ol>`;
  const caps = [];
  const cap = (id, titulo, corpo) => { caps.push([id, titulo]); return `<section class="cap" id="${id}"><div class="num">${String(caps.length).padStart(2, '0')}</div><h1>${titulo}</h1>${corpo}</section>`; };

  const corpo = [
  cap('intro', 'Conhecendo o Agilis', `
  <p>O <b>Agilis</b> é o sistema que uma organização usa para acompanhar, semana a semana, o trabalho das suas unidades (Centros, Coordenações, Diretorias e seções em geral). Ele reúne em um só lugar o que foi pedido, o que está em andamento, o que está atrasado ou travado e o que foi decidido na reunião periódica, que por padrão acontece às terças-feiras.</p>
  <p>Os nomes das unidades (Centro, Coordenação…) e do perfil mais alto (por padrão, Diretor) <b>variam de uma organização para outra</b>. Este guia usa os nomes padrão; os dias e horários citados (reunião na terça, 10h; lembrete na sexta, 15h; fechamento na segunda, 18h) também são os padrão e podem ser configurados.</p>
  <h2>O ritmo da semana</h2>
  <table><tr><th style="width:24%">Quando</th><th>O que acontece</th><th style="width:22%">Quem</th></tr>
  <tr><td>Durante a semana</td><td>Ações são direcionadas às seções e executadas: status, tempo, tarefas e impedimentos são atualizados.</td><td>Diretor, Apoio e chefes</td></tr>
  <tr><td>Sexta, 15h</td><td>Começa o aviso da atualização semanal: faixa no sistema e, para quem ativou, notificação no celular.</td><td>Chefes</td></tr>
  <tr><td>Até segunda, 18h</td><td>Cada chefe confere a atualização montada pelo sistema e o envia (<i>atualização semanal</i>).</td><td>Chefes</td></tr>
  <tr><td>Dia da reunião (padrão: terça, 10h)</td><td>Reunião conduzida no <b>Modo Reunião</b>, na TV da sala.</td><td>Diretor ou Apoio</td></tr>
  <tr><td>Ao encerrar</td><td>O sistema gera a ata em rascunho, que é revisada e enviada.</td><td>Diretor ou Apoio</td></tr></table>
  <h2>O semáforo</h2>
  <p>Cada unidade recebe uma situação, sempre indicada por <b>cor, forma e texto</b> (nunca só pela cor):</p>
  <table><tr><th style="width:24%">Situação</th><th>Quando</th></tr>
  <tr><td><span class="sem v">● Crítico</span></td><td>Há ação atrasada, ou impedimento crítico aberto em ação em curso.</td></tr>
  <tr><td><span class="sem a">▲ Atenção</span></td><td>A atualização semanal não foi enviada, ou há ação vencendo em até 2 dias.</td></tr>
  <tr><td><span class="sem g">✓ Em dia</span></td><td>Todo o resto.</td></tr></table>
  <h2>Perfis de acesso</h2>
  <table><tr><th style="width:24%">Perfil</th><th>O que faz</th></tr>
  <tr><td>Diretor</td><td>Direciona ações, decide prazos, conduz a reunião, administra estrutura e contas.</td></tr>
  <tr><td>Apoio do Diretor</td><td>O mesmo que o Diretor, exceto Estrutura; só decide prazos dentro de reunião em andamento.</td></tr>
  <tr><td>Chefe de seção</td><td>Age na própria seção e nas subseções; envia a atualização semanal; cadastra a equipe; direciona ações às subseções. Pode ter um <i>suplente</i>, que vê os mesmos dados.</td></tr>
  <tr><td>Membro da equipe</td><td>Vê a seção e age apenas no que é atribuído a ele ou criado por ele.</td></tr>
  <tr><td>Consulta</td><td>Somente lê as ações dos Centros.</td></tr>
  <tr><td>Administrador</td><td>Acesso total na empresa, inclusive contas, perfis e estrutura.</td></tr>
  <tr><td>Plataforma</td><td>Cria e administra as empresas; não vê dados de negócio.</td></tr></table>
  ${aviso('As imagens deste guia usam <b>dados fictícios</b>, de demonstração. Os nomes de telas e de tipos de unidade (Centro, Coordenação…) podem variar de uma organização para outra.')}`),

  cap('acesso', 'Entrando e se orientando', `
  <h2>Entrar no sistema</h2>
  ${passos('Abra o endereço do Agilis no navegador.', 'Informe o <b>e-mail</b> e a <b>senha</b> da sua conta.', 'Se a conta foi criada por outra pessoa, o sistema pede que você <b>defina uma nova senha</b> no primeiro acesso.')}
  ${fig('01-entrada', 'Tela de entrada. <i>Nesta captura, o ambiente de demonstração mostra os perfis para escolha; em uso real, a entrada pede e-mail e senha.</i>')}
  <h2>A tela e o menu</h2>
  <p>No computador, o menu fica à esquerda e as telas disponíveis dependem do seu perfil. No alto há a <b>linha do tempo da semana</b>, que mostra a reunião de terça, o lembrete, o fechamento (segunda, 18h) e quanto falta para o prazo. Pequenos números vermelhos no menu indicam pendências (pedidos de prazo, ações novas ou a validar).</p>
  ${fig('02-painel', 'O menu à esquerda, a linha do tempo da semana no alto e, abaixo, a tela escolhida (aqui, o Painel da semana).')}
  <p>As telas ficam <b>agrupadas por assunto</b>. No computador, a <b>setinha</b> ao lado da logo <b>recolhe</b> o menu para uma coluna de ícones, que dá mais espaço à tela: passe o mouse sobre um ícone para ver o nome. Clique de novo (ou no círculo com as suas iniciais, embaixo) para expandir. O sistema lembra a sua escolha neste navegador. Embaixo do menu ficam o seu nome e o seu perfil; quem é suplente aparece como <b>Suplente de seção</b>.</p>
  ${fig('34-menu-recolhido', 'O menu recolhido: só os ícones, com o nome ao passar o mouse.')}
  <h2>A versão nova (opcional)</h2>
  <p>O chefe, o Diretor, o Apoio, o Administrador e o membro podem ligar a <b>versão nova</b> com o botão <b>Experimentar a versão nova</b> (<b>no alto do menu</b>, abaixo da logo; no celular, em <b>Mais</b>). Ela <b>continua sendo uma opção</b>: nada muda para ninguém até a migração definitiva ser combinada e voltar quando quiserem, com <b>Voltar à versão atual</b>. A escolha vale para você, neste navegador. No lugar de muitos itens de menu, ficam poucas <b>áreas</b>, e cada tela de antes vira uma <b>aba</b> da sua área. As regras e os dados são os mesmos, e os links antigos continuam valendo.</p>
  <ul>
    <li><b>Chefe:</b> <i>Hoje</i>, <i>Ações</i>, <i>Semana</i> e <i>Equipe</i>.</li>
    <li><b>Diretor e Apoio:</b> <i>Painel</i> (com o que pede a sua decisão antes da reunião e o botão <b>Iniciar reunião</b>), <i>Ações</i>, <i>Reunião</i> e <i>Configuração</i>.</li>
    <li><b>Membro:</b> <i>Meu dia</i> e <i>Atas</i>.</li>
    <li><b>Administrador:</b> a gestão inteira e, se está numa Diretoria Adjunta, também <i>Minha seção</i> (Início, Minhas ações, Atualização e Minha equipe).</li>
  </ul>
  ${fig('36-nova-hoje', 'A versão nova do chefe: quatro áreas no menu e, em Hoje, a atualização da semana, o que precisa de você e como está a equipe.')}
  ${fig('38-nova-painel', 'A versão nova do Diretor: o Painel com o que pede a decisão antes da reunião e o botão Iniciar reunião.')}
  ${fig('39-nova-semana', 'Cada tela de antes vira uma aba da sua área (aqui, a Semana do chefe).')}
  <p>Há <b>um só botão Nova ação</b>, nas áreas de ações: ele pergunta para quem é a ação e abre o formulário certo. A <b>ficha da ação</b> mostra a situação com o <b>próximo passo sugerido</b>, as tarefas e uma só <b>linha do tempo</b>; o botão <b>Registrar</b> pergunta o que você quer registrar (andamento, impedimento, ponto de atenção ou comentário).</p>
  ${fig('37-nova-ficha', 'A ficha da ação na versão nova: situação com o próximo passo, tarefas e uma só linha do tempo.')}
  <h3>Regras que valem para todos</h3>
  <ul>
    <li><b>Aprovação em cadeia:</b> numa <b>demanda do Diretor</b> concluída por alguém da subseção, cada chefe do caminho aprova na sua vez, do mais próximo de quem executou para cima, e só depois o Diretor aceita. A ficha mostra "Aguardando a aprovação do chefe de …" e a etapa; só o chefe que está na vez vê o botão <b>Aprovar</b>.</li>
    <li><b>Ação concluída não recebe mais tempo nem registro no diário.</b> Para continuar a registrar, reabra a ação.</li>
    <li><b>Uso das telas:</b> o Diretor e o Administrador veem, em <i>Uso das telas</i>, quantas vezes cada tela foi aberta, por perfil e por versão, e quais ninguém abriu. A contagem é anônima: não mostra quem abriu.</li>
  </ul>
  <h2>Tutorial guiado</h2>
  <p>O botão <b>Tutorial</b> (na barra lateral; no celular, em <b>Mais</b>) abre lições curtas para o seu perfil. O sistema leva você de tela em tela, <b>destaca</b> cada parte da interface e explica, passo a passo. Ele <b>só ensina</b>: nada do que você vê ali altera dados, então pode clicar sem medo.</p>
  ${passos('Na primeira vez, o sistema oferece o tutorial. Clique em <b>Começar</b> (ou em <b>Agora não</b>: o botão <b>Tutorial</b> continua disponível).', 'Escolha uma lição na lista. As já concluídas ficam marcadas.', 'Use <b>Próximo</b> e <b>Voltar</b>; <b>Esc</b> ou <b>Sair</b> fecham o tutorial quando quiser.')}
  ${fig('35-tutorial', 'Uma lição do tutorial: a parte da tela é destacada e o painel explica.')}
  <h2>Notificações no celular</h2>
  <p>Para receber no próprio celular o lembrete da atualização semanal, use <b>Notificações no celular</b> (no menu lateral ou em <b>Mais</b>, no celular). Quem recebe: Diretor, Apoio, Chefe e Administrador.</p>
  ${passos('Toque em <b>Notificações no celular</b> e depois em <b>Ativar notificações neste aparelho</b>.', 'Permita as notificações quando o navegador perguntar.', 'Toque em <b>Enviar um aviso de teste</b> para conferir que chega.')}
  ${fig('29-avisos-celular', 'Ativando as notificações neste aparelho.')}
  <ul><li>Os avisos chegam na <b>sexta, 15h</b> (lembrete) e na <b>segunda, 12h</b> (últimas horas); o Diretor recebe na <b>segunda, 18h</b> o resumo de quem não enviou.</li>
  <li>A mensagem nunca traz dados das ações, só o texto do lembrete. Tocar nela abre a tela certa.</li>
  <li>No <b>iPhone</b>, os avisos só funcionam com o Agilis instalado: toque em Compartilhar, depois em "Adicionar à Tela de Início", e abra o Agilis pelo ícone novo.</li>
  <li>Se você bloquear as notificações, só você desfaz: nas configurações do navegador ou do aparelho. Ao <b>sair</b> da conta, os avisos daquele aparelho param para você (importante em aparelho compartilhado).</li></ul>
  <h2>No celular</h2>
  <p>Até 760 px de largura o sistema vira um aplicativo: a barra inferior traz as telas principais e <b>Mais</b> abre o menu completo e a conta. Pelo navegador, use <b>Instalar aplicativo</b> para colocá-lo na tela inicial.</p>
  <div class="duas">${fig('30-cel-inicio', 'Início do chefe no celular.', 'cel')}${fig('31-cel-acoes', 'Minhas ações no celular.', 'cel')}</div>
  <h2>Compartilhar uma ação</h2>
  <p>Na ficha de qualquer ação há o botão <b>Copiar link da ação</b>. O endereço copiado abre aquela ação direto para quem tem acesso a ela (depois de entrar, se for preciso). Recarregar a página mantém a ação aberta.</p>`),

  cap('chefe', 'Guia do Chefe de seção', `
  <p>O chefe acompanha a própria seção e as subseções. Seu dia a dia gira em torno de quatro telas: <b>Início</b>, <b>Minhas ações</b>, <b>Minha atualização</b> e <b>Agenda</b>.</p>
  <h2>Início e "Sua semana"</h2>
  <p>O cartão <b>Sua semana</b> lista o que falta antes da reunião e leva direto ao que resolve cada item:</p>
  <ul><li><b>Atualização:</b> enviar a atualização da semana (com o prazo e quanto falta).</li><li><b>Atrasadas:</b> ações atrasadas para resolver.</li><li><b>Novas:</b> ações que chegaram e você ainda não abriu (quem direcionou fica sabendo que você viu).</li><li><b>Validações:</b> ações concluídas pela sua equipe, para você validar.</li><li><b>Vencem antes da reunião:</b> ações com prazo antes da reunião.</li></ul>
  <p>O título mostra quantos itens já estão em dia. O cartão ganha uma borda amarela quando faltam menos de 24 horas para o fechamento e vermelha depois do prazo regular. Abaixo, os quadros <i>Chegaram para você</i> e <i>Precisa de atenção</i> (atrasadas, sem andamento há 7 dias ou com prazo até a reunião, com botões rápidos de status e tempo) e o aviso vigente do Diretor, quando houver.</p>
  ${fig('20-chefe-inicio', 'Início do chefe de seção, com o cartão "Sua semana".')}
  <p>O prazo de cada ação é comparado com a <b>reunião em que ela será tratada</b>, e o alerta diz qual e quando (por exemplo, "até a reunião da equipe (terça, 17/11)"). O que o Diretor demandou vale para a <b>reunião da organização</b>, quem quer que execute; o que você trata com a sua equipe (ações internas, atribuídas a outra pessoa, de uma subseção ou direcionadas às subseções) vale para a <b>reunião da equipe</b>; a demanda do Diretor delegada à equipe vale para a que vier primeiro. A atualização semanal ao Diretor não muda: leva todas as ações da seção.</p>
  <h3>A faixa de aviso</h3>
  <p>Enquanto a atualização da sua seção não for enviada, uma <b>faixa amarela</b> aparece no alto das telas de trabalho, da sexta, às 15h, até a reunião. Depois do prazo regular ela fica <b>vermelha</b>. Tem o botão para registrar a atualização e some assim que você envia.</p>
  ${fig('21-chefe-faixa', 'Faixa de aviso no alto de "Minhas ações".')}
  <h2>Painel de gestão</h2>
  <p>É o painel para <b>liderar a equipe da semana</b>, só de leitura (nada ali grava dados). Responde, nesta ordem: o que precisa de você hoje, como anda o fluxo, se a equipe está entregando, como está a carga de cada pessoa e que conversas valem a pena.</p>
  <ul><li>O <b>radar</b> reúne, por gravidade, impedimento crítico, atrasos, validações, atualização pendente, prazos chegando, ações sem movimento, ações sem responsável e pedidos de prazo. Clique numa ação para abrir a ficha.</li>
  <li>O <b>fluxo</b> mostra quantas ações estão a fazer, em andamento e bloqueadas; os <b>prazos</b> mostram como as ações em curso se distribuem.</li>
  <li>As <b>entregas por semana</b> cobrem as últimas 8 semanas, com as que saíram no prazo.</li>
  <li>A <b>carga da equipe</b> mostra, por pessoa, o que está em aberto, atrasado e sem movimento, as entregas e as horas dos últimos 28 dias, com sinais em texto (atrasada, sem movimento, carga alta).</li>
  <li>Em <b>Conversas que valem a pena</b>, o sistema sugere <b>apoiar</b> quem está travado, <b>alinhar</b> prioridades e <b>reconhecer</b> boas entregas.</li></ul>
  ${aviso('A carga alta (mais de 3 ações em andamento ou mais de 6 em aberto) é uma sugestão de gestão, não uma regra. Os números servem para conversar com a equipe, <b>não para ranquear</b>.')}
  ${fig('32-chefe-gestao', 'Painel de gestão: radar do dia, fluxo, prazos, entregas por semana, carga da equipe e conversas.')}
  <h2>Minhas ações</h2>
  <p>Lista as ações da seção, com abas <i>Todas ativas</i>, <i>Abertas</i>, <i>Concluídas</i> e <i>Arquivadas</i> (em <i>Arquivadas</i> está o que foi arquivado; <b>Desarquivar</b>, no cartão, traz a ação de volta). Em cada cartão você muda o <b>status</b>, registra o <b>tempo</b> e acessa os detalhes. Os selos mostram o que mais importa (atrasada, nova, aguardando validação, prioridade, demandada pelo Diretor…); quando há mais de quatro, o resto fica atrás de um "+N".</p>
  <h3>Achar uma ação: busca, atalhos e ordem</h3>
  <p>Acima da lista, a <b>busca</b> procura nas palavras do título, do detalhe, do responsável e da seção (sem diferenciar acentos nem maiúsculas; várias palavras refinam). Os <b>atalhos de atenção</b> mostram, com a contagem, quantas ações estão <i>atrasadas</i>, <i>vencem em 7 dias</i>, <i>sem movimento há 7+ dias</i>, <i>com impedimento</i>, <i>aguardando validação</i>, <i>novas</i> ou <i>com pedido de prazo</i>; só aparecem os que têm ações, e marcando mais de um você vê as que tenham <b>qualquer um</b> deles. <b>Ordenar</b> muda a ordem (padrão, prazo, prioridade, mais tempo sem movimento ou mais recentes) e fica lembrada neste navegador. O botão <b>Filtros</b> abre o painel com <b>Responsável</b> (comigo, sem responsável ou uma pessoa), <b>Origem</b> (o que o Diretor demandou, entidade externa, chefe acima, o que você direcionou às subseções, internas, criadas por você), <b>Seção</b> (quando há subseções), <b>Prazo</b> (hoje, <i>até a reunião da equipe</i> ou <i>da organização</i>, neste mês ou entre duas datas), <b>Status</b> e <b>Prioridade</b>. Cada opção mostra <b>quantas ações teria</b>, considerando os outros filtros, e opção sem ação some. O que estiver ativo vira uma <b>etiqueta</b> com ✕, e o número no botão conta os filtros. As abas passam a mostrar a contagem do que está filtrado, e <b>Limpar filtros</b> volta à lista inteira. No celular, a busca e os atalhos ficam à vista; a ordenação e os filtros ficam atrás do botão <b>Filtros</b>.</p>
  <h3>Ver em lista ou em quadro</h3>
  <p>No alto de <i>Minhas ações</i>, o seletor <b>Lista | Quadro</b> muda a forma de ver as mesmas ações. O <b>Quadro</b> tem uma coluna por status (<i>A fazer</i>, <i>Em andamento</i>, <i>Bloqueada</i> e <i>Concluída</i>) e respeita a busca, os atalhos, os filtros e o <i>Ocultar concluídas</i>. <b>Arraste</b> um cartão para outra coluna para mudar o status (valem as mesmas regras: concluir sem tempo registrado abre a ficha, e voltar para <i>A fazer</i> pede confirmação e apaga o tempo) e para cima ou para baixo para <b>ordenar</b> os cartões dentro da coluna. No celular, <b>segure</b> o cartão por um instante e mova o dedo; no teclado, use <b>Alt + setas</b> no título do cartão (↑↓ ordem, ←→ coluna). Quem não executa a ação pode reordenar, mas não muda o status. A escolha e a ordem ficam guardadas só neste navegador.</p>
  <h3>Diário de progresso</h3>
  <p>Em cada ação, <b>+ Registrar andamento</b> abre o diário, onde você anota o que aconteceu <b>apontando a tarefa</b> a que o registro se refere.</p>
  ${passos('Clique em <b>+ Registrar andamento</b> (no cartão, na ficha ou na própria tarefa, que já vem escolhida).', 'Escreva o que aconteceu e escolha a <b>tarefa</b> (ou "Geral da ação") e o <b>tipo</b>: andamento, entrega, impedimento ou observação.', 'Se quiser, informe o <b>tempo gasto</b> (ele também entra no tempo da ação), a <b>data do trabalho</b>, uma <b>referência</b> (nº do SEI ou link) e marque <b>Concluir a tarefa escolhida</b>.', 'Clique em <b>Registrar no diário</b>. A data, a hora e o seu nome entram sozinhos.')}
  <p>O último registro aparece no cartão ("Último registro há 2 dias"). Na ficha (<b>Detalhes e histórico</b>), a seção <b>Diário de progresso</b> mostra a linha do tempo por dia, com a tarefa de cada registro; filtre por tipo ou por tarefa, e em <b>Tarefas</b> o botão "N registros no diário" leva direto aos dela.</p>
  ${dica('Registro <b>não se edita</b>: para corrigir, use <b>Retificar</b>, que registra a correção e marca o anterior como retificado. Para apagar um registro, use <b>Excluir</b> (pede confirmação; quem fez o registro ou quem executa a ação pode excluir). Ao excluir uma <b>tarefa</b> que tem registros no diário, o sistema avisa quantos são e, confirmando, exclui também esses registros. No menu, <b>Diário</b> reúne os registros por dia: <b>Meu diário</b> traz o que você registrou e, para o chefe, <b>Diário da seção</b> traz o de toda a equipe, com filtros por pessoa, ação e tipo, escolha do período e o botão <b>Copiar resumo</b>. O tipo <i>Impedimento</i> só documenta; para travar a ação de verdade, use <b>Impedimento</b>. Os <b>comentários</b> continuam para conversar sobre a ação. O Diretor e o Apoio leem o diário, mas não registram.')}
  <h3>Status e tempo</h3>
  <table><tr><th style="width:24%">Status</th><th>Significado</th></tr>
  <tr><td>A fazer</td><td>Ainda não começou. Voltar para este status <b>apaga todo o tempo registrado</b> (o sistema pede confirmação mostrando quanto será apagado) e a ação recomeça do zero.</td></tr>
  <tr><td>Em andamento</td><td>Em execução.</td></tr>
  <tr><td>Bloqueada</td><td>Só vale com a ação em andamento; indica impedimento. Use <i>retomar</i> para voltar.</td></tr>
  <tr><td>Concluída</td><td>Exige <b>tempo registrado maior que zero</b>. Os impedimentos abertos são resolvidos automaticamente.</td></tr></table>
  ${aviso('O tempo é informado em <b>minutos</b>. Sem tempo registrado, o sistema não permite concluir a ação.')}
  <h3>Ficha da ação</h3>
  <p>O botão <b>Detalhes e histórico</b> abre a ficha completa: origem, responsável, prioridade, esforço, prazo, tempo, <b>tarefas</b>, <b>impedimentos</b> e comentários. <b>Impedimentos</b> e <b>Comentários</b> são seções que se recolhem; Impedimentos abre sozinha quando há algum aberto. Tarefas servem de apoio e não alteram o status. Impedimentos são histórico: não se edita nem exclui; para corrigir, resolva e registre outro. <b>Copiar link da ação</b> gera o endereço para compartilhar.</p>
  ${fig('26-ficha-acao', 'Ficha da ação, com tarefas, impedimentos e comentários.')}
  <h3>Pedir novo prazo</h3>
  <p>O prazo de uma ação criada por outra pessoa só muda por <b>pedido</b>. Use <b>Pedir novo prazo</b>, informe a nova data e o motivo, e aguarde a decisão do Diretor.</p>
  ${fig('27-pedir-prazo', 'Pedido de novo prazo.')}
  <h3>Criar uma ação</h3>
  ${passos('Em <b>Minhas ações</b>, clique em <b>+ Nova ação</b>.', 'Informe título, detalhamento, prazo e prioridade.', 'Se quiser, escolha o <b>responsável</b> entre os membros da seção e informe o esforço estimado.', 'Clique para salvar.')}
  ${fig('28-nova-acao', 'Formulário de nova ação.')}
  <h3>Ação estratégica (★)</h3>
  <p>A <b>estrela</b> destaca as ações que mais importam para a gestão. O chefe a marca (ou tira) na ficha da ação, pelo botão <b>Marcar como estratégica</b>, <b>nas ações da própria seção</b>; o Diretor, o Apoio e o Administrador também marcam. Todo perfil que vê a ação vê a estrela (no cartão, na ficha e nas listas), mas o Membro e a Consulta só leem. Cada mudança deixa um comentário na ação. Para listar só essas, use o atalho <b>★ Estratégicas</b>, em <i>Minhas ações</i>.</p>
  ${aviso('A estrela é <b>só uma marca</b>: não muda o semáforo, o status, o prazo nem a validação.')}
  <h3>Relatório executivo da ação (PDF)</h3>
  <p>O botão <b>Relatório (PDF)</b>, no cartão da ação em <i>Minhas ações</i>, e <b>Relatório executivo (PDF)</b>, na ficha, geram um documento de 1 a 2 páginas, no mesmo papel e <b>cabeçalho da ata</b>: situação (escrita por extenso; a cor só reforça), resumo, o que pede atenção ou decisão, ficha, tarefas, impedimentos e pontos de atenção ativos e os 5 últimos registros do diário. Não leva comentários. Está disponível para o Diretor, o Apoio, o Chefe e o Administrador.</p>
  <h3>Duplicar, modelos e colar lista</h3>
  <ul><li><b>Duplicar ação</b> (na ficha; chefe, membro e Administrador, nas ações que executam) cria uma nova ação com o título, o detalhe, a prioridade e as tarefas da original. <b>Só as descrições andam</b>: datas, responsável, tempo, diário e comentários não são copiados.</li>
  <li><b>Salvar como modelo</b> (chefe e Administrador) guarda esse esqueleto. Em <b>+ Nova ação</b>, <b>Começar de um modelo</b> preenche o formulário (e as tarefas podem ser ajustadas antes de criar); <b>Gerenciar modelos</b> abre a lista.</li>
  <li><b>Colar lista</b> (na seção Tarefas da ficha) transforma um texto colado, de e-mail, WhatsApp ou anotações, em <b>uma tarefa por linha</b>, até 100 de uma vez. Marcadores e emojis saem; a linha que começa com ✅ (ou ☑, ✔) entra já <b>concluída</b>, as demais entram abertas. Datas e responsáveis não são lidos do texto.</li>
  <li><b>Mover</b>, ao lado de cada tarefa, passa-a para outra ação. A tarefa que já tem registros no diário não se move.</li></ul>
  <p>Você ainda pode <b>redirecionar</b> a ação para a própria seção ou subseções, <b>atribuir um responsável</b> e <b>validar</b> ou <b>devolver</b> (com o motivo) o que um membro concluiu.</p>
  <h2>Direcionar às subseções</h2>
  <p>Se a sua seção tem subseções, o item <b>Direcionar ação</b> aparece no menu. Funciona como o direcionamento do Diretor, só que para as subseções: cada uma recebe a <b>sua própria ação</b>, com acompanhamento individual.</p>
  ${passos('Abra <b>Direcionar ação</b> e escreva o que precisa ser feito.', 'Em <b>Para quem</b>, escolha <b>Todas as subseções</b> (as que ficam diretamente abaixo da sua seção) ou <b>Escolher subseções</b> (qualquer uma da sua árvore).', 'Informe o <b>prazo</b> (obrigatório), a prioridade e, se quiser, o esforço. Se as subseções já têm ações com o mesmo prazo, o sistema avisa antes de criar.', 'Clique em <b>Direcionar ação</b>.')}
  ${fig('33-chefe-direcionar', 'Direcionar ação às subseções, com os últimos direcionamentos e a ciência de cada uma.')}
  <p>À direita, <b>Últimas ações direcionadas</b> mostram o andamento e <b>quais subseções já abriram a ação</b>; <b>Acrescentar seções</b> inclui outra subseção no mesmo direcionamento. A ação chega à subseção como <b>nova</b>.</p>
  <h3>Aceite ao concluir</h3>
  <p>Quando a subseção conclui, a ação volta a você, no Início, em <b>Aguardando sua validação</b>: <b>Aceitar e encerrar</b> ou <b>Devolver para ajuste</b>, dizendo o que falta (a ação volta a "em andamento"). Se a subseção atribuiu a ação a um membro, o chefe dela valida primeiro e só depois você aceita. O Diretor não aceita essas ações. Quem recebeu não edita nem arquiva a ação; para mudar o prazo, pede novo prazo.</p>
  <h2>Minha atualização semanal</h2>
  <p>A atualização é <b>montado pelo sistema</b> a partir das suas ações e impedimentos: o que foi feito, o que está atrasado, o que está programado e o que trava. Você confere, acrescenta observações e envia até a <b>segunda, 18h</b>.</p>
  ${fig('22-chefe-atualizacao', 'Minha atualização: a atualização montada automaticamente e o campo de observações.')}
  ${passos('Abra <b>Minha atualização</b>.', 'Confira cada bloco; se algo estiver errado, corrija na ação (status, prazo, impedimento) e volte.', 'Escreva as observações (o botão <b>Sugerir destaques do diário</b> traz os registros da semana, entregas primeiro e sem ações internas; revise o texto) e envie a atualização. Você volta ao Início.')}
  ${dica('Se algo mudar depois do envio, a tela avisa que a atualização está <b>desatualizado</b>. Enviar de novo cria uma nova versão; o histórico é mantido. A atualização enviada nunca mostra o detalhe de ações internas, apenas contagens.')}
  <h2>Minha equipe</h2>
  <p>Cadastre os membros da seção, desative ou reative e redefina senhas. Ações atribuídas a quem for desativado continuam com o nome da pessoa, para você reatribuir.</p>
  <p><b>Excluir</b> serve para um cadastro feito por engano: só vale para quem <b>nunca deixou histórico</b>. Quem já tem ações, tarefas, tempo ou comentários não é excluído, e o sistema orienta a usar <b>Desativar</b>, que preserva o nome nos registros. Suplentes e chefes de subseção também saem por Desativar.</p>
  ${fig('23-chefe-equipe', 'Minha equipe.')}
  <h2>Agenda</h2>
  <p>Calendário do mês com as ações da seção (pelo prazo, com círculo) e as tarefas (pela data, com quadrado). A marca fica vermelha só se aquela ação ou tarefa está atrasada. Use o filtro <i>De quem</i> → <b>Só o que é meu</b> para ver apenas as suas tarefas e as ações da sua própria seção.</p>
  ${fig('25-chefe-agenda', 'Agenda do chefe.')}
  <h2>Histórico, Combinados e Atas</h2>
  <p>O <b>Histórico</b> guarda as atualizações enviadas, da mais recente à mais antiga. Em <b>Combinados</b> e <b>Atas</b> você consulta o que foi definido nas reuniões. Participantes registrados podem <b>sugerir revisões</b> a uma ata publicada.</p>
  <p><b>Uma tela, duas instâncias.</b> <i>Combinados</i>, <i>Reuniões e atas</i>, <i>Atualização</i> e <i>Configuração da reunião</i> são a mesma tela para a organização e para a sua equipe: um seletor <b>Organização / Minha equipe</b> no alto troca de uma para a outra (ele só aparece para quem tem as duas). Em <i>Configuração da reunião</i> você define a rotina e o cabeçalho das atas da sua equipe; sem cabeçalho próprio, vale o da seção mais próxima acima ou o da instituição. Veja <b>Reunião da equipe</b>, no capítulo da reunião.</p>
  ${fig('24-chefe-historico', 'Histórico de atualizações enviadas.')}
  ${dica('Se a sua seção tem <b>suplente</b>, ele tem os mesmos poderes e responde na sua ausência. Ele vê os mesmos dados que você (inclusive a leitura das ações de todos os Centros e a Configuração, quando você tem esse acesso) e aparece no menu como <b>Suplente de seção</b>. Só não edita nem exclui as ações que você criou.')}`),

  cap('membro', 'Guia do Membro da equipe', `
  <p>O membro enxerga todas as ações e tarefas da sua seção, mas <b>age apenas no que é dele</b>: ações atribuídas a ele ou criadas por ele.</p>
  <table><tr><th style="width:50%">Você pode</th><th>Você não pode</th></tr>
  <tr><td>Mudar status, prioridade e tempo das suas ações<br>Criar, editar e marcar tarefas<br>Registrar impedimentos e comentar<br>Criar ações para si<br>Duplicar ação que executa<br>Marcar como feita a tarefa que é sua em ação de outra pessoa</td><td>Atribuir, arquivar ou redirecionar ações<br>Pedir novo prazo<br>Validar ou excluir o que não criou<br>Acessar relatos, reuniões, atas, estrutura e contas<br>Receber as notificações no celular<br>Marcar a estrela de ação estratégica (só vê)</td></tr></table>
  <p>Em <b>Minhas ações</b> há duas abas: <b>Minhas</b> e <b>Da seção, só leitura</b>. A <b>Agenda</b> mostra suas tarefas e as ações que você executa (use o filtro <i>Só o que é meu</i>). Quando o chefe atribui uma ação, ela chega marcada como <b>nova</b>, mesmo que a ação seja de uma seção acima da sua.</p>
  ${aviso('Se a ação passa por validação, ao concluí-la ela aguarda o chefe. Se o chefe devolver, o motivo aparece nos comentários.')}`),

  cap('diretor', 'Guia do Diretor e do Apoio', `
  <h2>Painel da semana</h2>
  <p>Mostra uma ficha por unidade, em <b>ordem de necessidade</b> (críticas primeiro). Em cada ficha:</p>
  <ul><li>o <b>motivo principal</b> da situação, em destaque, na ordem de gravidade: impedimento crítico, ação atrasada (com <i>há quantos dias está a pior</i>), atualização pendente, prazo chegando ou "Sem pendências";</li>
  <li><b>quatro números</b> sempre no mesmo lugar: atrasadas, vencem em 2 dias, pedidos de prazo e sem movimento há 7 dias ou mais (zero fica apagado; acima de zero ganha cor e continua com o rótulo escrito);</li>
  <li>em letra pequena, o horário da atualização e o tempo registrado na semana.</li></ul>
  <p>A barra no topo soma o total por situação. Use <b>Semana atual</b> e as setas para navegar entre semanas e <b>Pauta impressa</b> como plano B. O cartão inteiro é clicável.</p>
  ${fig('02b-painel-sem-menu', 'Painel da semana.')}
  <p>Ao abrir uma unidade você vê o detalhe: relato, ações abertas e recentes, tempo registrado e semanas anteriores.</p>
  ${fig('03-detalhe-secao', 'Detalhe de uma unidade.')}
  ${dica('Ações <b>internas</b> de subseções não aparecem para o Diretor nem para o Apoio, apenas contagens no resumo.')}
  <h2>Direcionar ação</h2>
  ${passos('Em <b>Direcionar ação</b>, escreva <b>o que precisa ser feito</b> e, se quiser, os detalhes.', 'Escolha <b>Para quem</b>: <i>Todos os Centros</i> ou <i>Escolher seções</i>.', 'Defina o <b>prazo</b> (obrigatório), a prioridade e, opcionalmente, o esforço estimado.', 'Clique em <b>Direcionar ação</b>. Se as seções já tiverem ações com o mesmo prazo, o sistema avisa e você escolhe <i>Direcionar mesmo assim</i> ou volta para revisar.')}
  ${fig('04-direcionar', 'Direcionar ação, com as últimas ações direcionadas ao lado.')}
  <p>À direita, <b>Últimas ações direcionadas</b> mostram o andamento e quais seções já viram a ação. O botão <b>Acrescentar seções</b> inclui outras seções no mesmo direcionamento.</p>
  <p>Os direcionamentos que os chefes fazem às próprias subseções <b>não aparecem</b> nesta lista, e quem os aceita é o chefe que demandou, não o Diretor.</p>
  <h2>Ações</h2>
  <p>Lista todas as ações, com filtros por seção, situação, origem, status e busca por texto. Uma diretriz enviada a várias seções aparece <b>agrupada</b>: uma linha com o total de seções, o prazo e a contagem por situação (a opção <i>Agrupar por diretriz</i> pode ser desligada). Clique no grupo para abrir as seções.</p>
  ${fig('05-acoes-agrupadas', 'Lista de ações com a diretriz agrupada.')}
  ${fig('05b-acoes-expandida', 'O grupo aberto: uma linha por seção, com o status de cada uma.')}
  <p>Ações concluídas que você demandou aguardam o seu <b>aceite</b> (ou devolução com motivo). Quando a demanda foi concluída por alguém de uma subseção, cada chefe do caminho aprova antes, na sua vez.</p>
  <p><b>Ação estratégica (★).</b> O Diretor, o Apoio e o Administrador marcam a estrela na ficha da ação; no filtro <b>Destaque</b>, escolha <i>★ Só estratégicas</i> para listar apenas essas. Cada mudança deixa um comentário, e a estrela não altera semáforo, status nem prazo.</p>
  <p><b>Relatório executivo (PDF).</b> Na ficha, o botão <b>Relatório executivo (PDF)</b> gera um documento de 1 a 2 páginas com o cabeçalho da ata: situação, resumo, o que pede atenção ou decisão, tarefas, impedimentos e os últimos registros do diário (ações internas não aparecem para o Diretor).</p>
  <h2>Pedidos de novo prazo</h2>
  <p>Cada pedido mostra a ação, o prazo atual e o proposto e a justificativa. Escolha <b>Aprovar novo prazo</b> ou <b>Recusar</b>. O <i>Apoio</i> só decide dentro de uma reunião em andamento.</p>
  ${fig('06-prazos', 'Pedidos de novo prazo pendentes.')}
  <h2>Agenda</h2>
  <p>Calendário do mês com as ações (pelo prazo, marcadas com círculo) e as tarefas (pela data, com quadrado). A marca fica vermelha só se aquela ação ou tarefa está atrasada. Clique em um dia para ver o painel à direita; os filtros <i>Mostrar</i> e <i>Seção</i> refinam a vista.</p>
  ${fig('10-agenda', 'Agenda de todas as seções.')}
  <h2>Produtividade</h2>
  <p>Indicadores das <b>unidades</b> (não de pessoas isoladas), sempre comparados ao período anterior de mesma duração: <b>entregas</b>, <b>pontualidade</b>, <b>retrabalho</b>, <b>tempo de ciclo</b>, <b>dedicação</b> registrada e <b>carga de hoje</b>.</p>
  ${fig('09-produtividade', 'Produtividade das unidades.')}
  ${aviso('Não compare unidades de natureza diferente nem use um indicador isolado para avaliar. A visão por pessoa é restrita ao Diretor, ao Administrador e ao chefe da própria unidade.')}
  <h2>Combinados</h2>
  <p>São os acordos de convivência lembrados na abertura da reunião. Você pode criar, editar, reordenar, desativar e <b>arquivar</b>, mas <b>nunca excluir</b>: cada reunião guarda uma cópia do que estava valendo. O sistema avisa quando há mais de 7 ativos e permite escolher quando aparecem (<i>sempre</i>, <i>primeira do mês</i> ou <i>quando mudarem</i>).</p>
  ${fig('07-combinados', 'Combinados da reunião.')}
  <h2>Quadro de avisos</h2>
  <p>O Diretor (e o Administrador) publica uma mensagem com início e fim, exibida em destaque no Início dos chefes. Só um aviso aparece por vez: o vigente mais recente.</p>
  ${fig('11-avisos', 'Quadro de avisos.')}
  <h2>Configuração (Estrutura)</h2>
  <p>O Diretor organiza as <b>seções</b> (Centros, Coordenações, Subseções e a Diretoria Adjunta), as <b>pessoas e acessos</b>, a rotina da <b>reunião semanal</b>, o <b>cabeçalho da ata</b> e os <b>nomes das unidades</b>. O Apoio acessa apenas a configuração da ata. Uma conta que já tem ações, tarefas ou qualquer outro histórico <b>não é excluída</b>: use <b>Desativar</b>, que preserva a autoria dos registros.</p>
  ${fig('12-estrutura', 'Configuração: organização das seções.')}`),

  cap('reuniao', 'Conduzindo a reunião de terça', `
  <h2>Antes da reunião</h2>
  ${passos('Conecte o notebook à TV por HDMI e abra o Agilis.', 'No menu, escolha <b>Iniciar reunião</b>. A tela de <b>conferência</b> mostra seções sem atualização, pedidos de prazo pendentes e os combinados.', 'Resolva o que for possível (por exemplo, decida os pedidos de prazo) e clique em <b>Iniciar reunião</b>.')}
  ${fig('40-reuniao-conferencia', 'Conferência antes de iniciar. Com a reunião em andamento, o botão passa a ser <i>Retomar reunião</i>.')}
  ${aviso('A reunião só é criada ao clicar em <b>Iniciar reunião</b>. Recarregar a página ou voltar no navegador <b>não</b> abre outra; uma reunião em andamento é retomada por <b>Retomar reunião</b>.')}
  <h2>Modo Reunião (TV)</h2>
  <p>A tela usa letras grandes e navega pelas <b>setas do teclado</b> (→ avança, ← volta). A sequência é: combinados, <b>visão geral</b> das seções em ordem de necessidade e <b>uma tela por seção</b>.</p>
  ${fig('41-reuniao-visao-geral', 'Visão geral: uma ficha por seção, da mais crítica para a mais tranquila.')}
  <p>Na tela de cada seção você vê o <b>relato</b> (feito, próximo, impedimentos, apoio necessário) e, ao lado, as <b>ações e decisões</b>. Tudo é editado ao vivo, sem sair da reunião:</p>
  <ul><li>abra uma ação para ver ou alterar o detalhe;</li><li><b>Registrar decisão</b> e <b>Nova ação</b>, direto no cartão da seção;</li><li><b>Presença</b>: marque quem participou (titulares e suplentes); a ordem da seleção é guardada;</li><li><b>Registrar informe</b>: comunicados e contexto que não são ação nem decisão;</li><li>aprove ou recuse pedidos de prazo na hora.</li></ul>
  ${fig('42-reuniao-secao', 'Tela de uma seção durante a reunião.')}
  <h2>Encerrando e publicando a ata</h2>
  ${passos('Clique em <b>Encerrar reunião</b>. O sistema gera a <b>ata em rascunho</b> e marca as ações apresentadas.', 'Em <b>Reuniões e atas</b>, abra a reunião e revise o texto com a barra de formatação (negrito, itálico, listas).', 'Clique em <b>Baixar PDF</b> se quiser uma cópia (papel A4).', 'Clique em <b>Enviar ata</b> para liberar a leitura aos chefes.')}
  ${fig('08-reunioes', 'Reuniões e atas.')}
  ${dica('Depois de enviada, a ata ainda pode ser editada pela gestão. <b>Reabrir</b> a reunião só é possível enquanto a ata é rascunho. A ata não lista combinados no texto: eles ficam guardados à parte na reunião.')}
  <p>Plano B: se a TV falhar, use a <b>Pauta impressa</b> da pauta, no Painel.</p>
  <h2>Reunião da equipe (chefes)</h2>
  <p>O chefe da seção (titular ou suplente, e o chefe de cada subseção para a própria equipe) também pode reunir a sua equipe, com a <b>mesma estrutura</b> da reunião do Diretor e <b>independente</b> dela. Em <b>Reuniões e atas</b>, troque o seletor do alto para <b>Minha equipe</b>.</p>
  ${passos('Em <b>Minha equipe</b>, clique em <b>Iniciar reunião</b>. Os participantes vêm da sua árvore (membros, suplentes e chefes das subseções); uma reunião em andamento é retomada, nunca duplicada.', 'No <b>Modo Reunião</b> (tela cheia, setas do teclado) a visão geral traz <b>uma ficha por seção subordinada</b>, em ordem de necessidade; <b>quem apresenta são as seções, não as pessoas</b>, e a sua própria seção não é apresentada. Cada ficha soma as subseções abaixo dela.', 'Marque a <b>presença</b>, registre <b>decisões</b>, <b>informes</b> e <b>novas ações</b> (criadas na sua seção e redirecionadas à subordinada) e defina a data da próxima reunião.', 'Clique em <b>Encerrar reunião</b>: a ata nasce em rascunho. Revise, <b>envie</b> e, se precisar, reabra (só em rascunho) ou exclua.')}
  ${dica('A ata enviada da equipe é lida por quem esteve presente, pelo chefe de uma seção <b>acima</b> e pelo Administrador; o Diretor e o Apoio não a leem. Não há combinados, pedidos de prazo nem revisão da ata por sugestões na reunião da equipe: esses são da reunião do Diretor. O cabeçalho da ata da equipe se define em <b>Configuração da reunião</b> (instância Minha equipe).')}`),

  cap('outros', 'Consulta, Administrador e Plataforma', `
  <h2>Perfil Consulta</h2>
  <p>Em <b>Ações dos Centros</b> você lê as ações de todos os Centros (sem as internas e sem atualizações) e usa a <b>Agenda</b>. Nenhum botão de alteração aparece. Chefes também podem receber essa permissão do Diretor ou do Administrador.</p>
  <h2>Administrador</h2>
  <p>Faz tudo o que Diretor, Apoio e Chefe fazem, em qualquer seção, e gerencia contas, perfis e estrutura. Pode excluir uma versão do histórico de atualizações (para corrigir um envio de teste ou por engano). A exclusão de contas segue a mesma regra do Diretor: só quem nunca deixou histórico; as demais, Desativar. O Administrador vinculado à <b>Diretoria Adjunta</b> usa a tela <b>Início da seção</b>, como um chefe.</p>
  <h2>Plataforma</h2>
  <p>Na tela <b>Empresas</b>, o perfil Plataforma cria uma empresa com o seu primeiro Diretor, edita nome e sigla, oculta a empresa da lista de entrada e a desativa ou reativa (desativar encerra as sessões). Não acessa dados de negócio.</p>`),

  cap('glossario', 'Glossário', `
  <p>Os termos mais usados no Agilis. Os nomes de tipo de unidade e do topo (Centro, Coordenação, Diretor…) são os padrão e podem variar na sua organização.</p>
  <h2>Organização e pessoas</h2>
  <table class="faq"><tr><th style="width:26%">Termo</th><th>Significado</th></tr><tr><td><b>Agilis</b></td><td>Sistema que uma organização usa para acompanhar, semana a semana, o trabalho das suas unidades e conduzir a reunião periódica com dados atualizados.</td></tr><tr><td><b>Organização (empresa)</b></td><td>O órgão ou a empresa atendida. Cada organização tem estrutura, pessoas, ações e nomes próprios, separados das demais.</td></tr><tr><td><b>Vocabulário</b></td><td>Os nomes que cada organização dá aos tipos de unidade e ao topo (por exemplo, Centro, Coordenação, Diretor). Este guia usa os nomes padrão; na sua organização eles podem ser outros.</td></tr><tr><td><b>Topo</b></td><td>O perfil mais alto da organização (por padrão, o Diretor). Direciona ações, decide pedidos de prazo e conduz a reunião.</td></tr><tr><td><b>Seção</b></td><td>Qualquer unidade da estrutura: Diretoria Adjunta, Centro, Coordenação ou Subseção. A estrutura é uma árvore, com níveis configuráveis.</td></tr><tr><td><b>Unidade de acompanhamento</b></td><td>A seção que vira cartão no Painel e ficha na reunião: Diretoria Adjunta, Centro ou Coordenação.</td></tr><tr><td><b>Subseção</b></td><td>Seção abaixo de outra. Nunca vira cartão: a situação dela soma no cartão da seção acima.</td></tr><tr><td><b>Diretoria Adjunta</b></td><td>Seção de primeiro nível, sem chefe, que substitui o topo nas ausências. Seus membros têm o perfil Administrador.</td></tr><tr><td><b>Diretor</b></td><td>O topo, por padrão. Direciona ações, aceita o que demandou, decide prazos, conduz a reunião e administra a estrutura e as contas.</td></tr><tr><td><b>Apoio</b></td><td>Perfil que auxilia o Diretor: faz o mesmo, exceto a Estrutura, e só decide prazos dentro de uma reunião em andamento.</td></tr><tr><td><b>Chefe de seção</b></td><td>Responsável por uma seção: acompanha as ações dela e das subseções, envia a atualização semanal e cuida da equipe.</td></tr><tr><td><b>Suplente</b></td><td>Segundo chefe da mesma seção, com os mesmos poderes do titular (menos editar ou excluir o que o titular criou).</td></tr><tr><td><b>Membro da equipe</b></td><td>Perfil que vê a seção, mas age só no que é atribuído a ele ou criado por ele.</td></tr><tr><td><b>Consulta</b></td><td>Perfil somente de leitura das ações dos Centros.</td></tr><tr><td><b>Administrador</b></td><td>Acesso total na organização, inclusive contas, perfis e estrutura.</td></tr><tr><td><b>Plataforma</b></td><td>Perfil que cria e administra as organizações no sistema; não vê dados de negócio.</td></tr></table>
  <h2>A semana e a reunião</h2>
  <table class="faq"><tr><th style="width:26%">Termo</th><th>Significado</th></tr><tr><td><b>Semana</b></td><td>O ciclo de acompanhamento, que termina na reunião. Por padrão, da terça-feira à segunda-feira seguinte.</td></tr><tr><td><b>Fechamento</b></td><td>O prazo regular da atualização semanal: o dia anterior à reunião, às 18h (por padrão, segunda-feira). Depois dele ainda é possível corrigir, mas a unidade pode aparecer como pendente.</td></tr><tr><td><b>Linha do tempo da reunião</b></td><td>Faixa no alto das telas que mostra a reunião anterior, o lembrete, o fechamento e a próxima reunião, e quanto falta para o prazo.</td></tr><tr><td><b>Atualização semanal</b></td><td>O que o chefe envia antes da reunião: o que foi feito, o que está atrasado, o que está programado e o que trava. O sistema monta, o chefe confere e acrescenta observações. Cada reenvio cria uma nova versão, e o histórico fica guardado.</td></tr><tr><td><b>Atualização desatualizada</b></td><td>Aviso de que algo mudou nas ações depois do envio. Basta enviar de novo.</td></tr><tr><td><b>Reunião da organização</b></td><td>A reunião periódica do topo com os chefes, conduzida no Modo Reunião (por padrão, terça-feira, 10h).</td></tr><tr><td><b>Reunião da equipe</b></td><td>A reunião que o chefe faz com a própria equipe, com a mesma estrutura da reunião da organização e independente dela.</td></tr><tr><td><b>Conferência</b></td><td>A tela antes de iniciar a reunião: mostra seções sem atualização, pedidos de prazo pendentes e combinados.</td></tr><tr><td><b>Modo Reunião</b></td><td>A tela de apresentação para a TV, com letras grandes, navegada pelas setas do teclado: combinados, visão geral e uma tela por seção.</td></tr><tr><td><b>Pauta</b></td><td>O que será tratado na reunião, montado antes dela.</td></tr><tr><td><b>Pauta impressa</b></td><td>A versão em papel da pauta, a partir do Painel. É o plano B se a TV falhar.</td></tr><tr><td><b>Presença</b></td><td>O registro de quem participou da reunião; entra na ata.</td></tr><tr><td><b>Decisão</b></td><td>O que se decide durante a reunião. Fica registrada na própria reunião.</td></tr><tr><td><b>Informe</b></td><td>Comunicado dado durante a reunião, que não é ação nem decisão.</td></tr><tr><td><b>Combinado</b></td><td>Acordo de convivência lembrado na abertura da reunião. Pode ser arquivado, nunca excluído.</td></tr><tr><td><b>Ata</b></td><td>O registro escrito da reunião, gerado ao encerrá-la. Nasce como rascunho, é revisada e depois enviada. Pode ser baixada em PDF.</td></tr><tr><td><b>Sugestão de revisão</b></td><td>Proposta de correção, inclusão ou supressão que quem participou faz numa ata enviada.</td></tr><tr><td><b>Aviso</b></td><td>Mensagem do topo, com início e fim, exibida em destaque no Início dos chefes.</td></tr><tr><td><b>Notificação</b></td><td>O alerta que chega ao celular, como o lembrete da atualização (sexta, 15h, por padrão). Nunca traz dados das ações.</td></tr></table>
  <h2>Ações</h2>
  <table class="faq"><tr><th style="width:26%">Termo</th><th>Significado</th></tr><tr><td><b>Ação</b></td><td>O que precisa ser feito, com prazo, prioridade, status, responsável, tempo, tarefas e impedimentos.</td></tr><tr><td><b>Responsável</b></td><td>Quem executa a ação. Uma pessoa por ação.</td></tr><tr><td><b>Direcionar</b></td><td>Enviar uma ação a outra seção. O topo direciona aos Centros; o chefe, às suas subseções.</td></tr><tr><td><b>Diretriz</b></td><td>O conjunto de ações criado por um direcionamento a várias seções. Na lista, aparece agrupado.</td></tr><tr><td><b>Demandada por</b></td><td>A origem da ação: o topo, uma entidade externa, um chefe acima ou a própria seção.</td></tr><tr><td><b>Ação nova</b></td><td>Ação recebida que a pessoa ainda não abriu. Ao abrir, quem direcionou fica sabendo que ela viu (ciência).</td></tr><tr><td><b>Ação interna</b></td><td>Ação de subseção que fica só na seção; o Diretor e o Apoio não a veem, só contagens.</td></tr><tr><td><b>Ação estratégica (★)</b></td><td>Ação destacada com uma estrela por quem decide o que mais importa. Não muda semáforo, status nem prazo.</td></tr><tr><td><b>Status</b></td><td>A fase da ação: A fazer, Em andamento, Bloqueada ou Concluída. Concluir exige tempo maior que zero.</td></tr><tr><td><b>Prioridade</b></td><td>O grau de importância da ação: baixa, média, alta ou urgente.</td></tr><tr><td><b>Prazo</b></td><td>A data limite da ação. Em ação criada por outra pessoa, só muda por pedido de novo prazo.</td></tr><tr><td><b>Pedido de novo prazo</b></td><td>Solicitação ao autor da ação para mudar o prazo, com a justificativa; o topo aprova ou recusa.</td></tr><tr><td><b>Esforço</b></td><td>Estimativa de tamanho da ação (pequena, média ou grande), usada nos indicadores.</td></tr><tr><td><b>Tempo registrado</b></td><td>Minutos dedicados à ação. É informado em minutos; voltar a ação para A fazer apaga o tempo.</td></tr><tr><td><b>Tarefa</b></td><td>Passo de apoio dentro de uma ação, com data e responsável opcionais. Não muda o status.</td></tr><tr><td><b>Impedimento</b></td><td>Algo que trava ou ameaça a ação. Fica aberto até ser resolvido; o crítico deixa a unidade vermelha. É histórico: não se edita nem se exclui.</td></tr><tr><td><b>Apoio necessário</b></td><td>O que o chefe pede a quem está acima para destravar um impedimento.</td></tr><tr><td><b>Ponto de atenção</b></td><td>Alerta ou observação sobre a ação que não a trava. É só informativo: não muda semáforo nem status. Fica ativo ou inativo.</td></tr><tr><td><b>Diário de progresso</b></td><td>Linha do tempo por dia do que foi feito na ação, apontando a tarefa, o tipo (andamento, entrega, impedimento ou observação) e o tempo.</td></tr><tr><td><b>Retificar</b></td><td>Corrigir um registro do diário sem apagá-lo: o novo registro corrige e o anterior fica marcado como retificado.</td></tr><tr><td><b>Comentário</b></td><td>Mensagem para conversar sobre a ação. Fica no histórico.</td></tr><tr><td><b>Sem movimento</b></td><td>Ação em curso sem nenhuma movimentação há 7 dias ou mais. É só informativo.</td></tr><tr><td><b>Arquivar</b></td><td>Tirar uma ação da lista sem excluí-la. As arquivadas ficam numa aba própria e podem ser desarquivadas.</td></tr><tr><td><b>Validar e devolver</b></td><td>O chefe valida o que um membro concluiu ou o devolve, com o motivo. A ação volta a Em andamento.</td></tr><tr><td><b>Aceite</b></td><td>A confirmação do topo (ou do chefe que demandou) de que a ação concluída está encerrada, ou a devolução com motivo.</td></tr><tr><td><b>Aprovação em cadeia</b></td><td>Em uma demanda do Diretor concluída numa subseção, cada chefe do caminho aprova na sua vez, do mais próximo de quem executou para cima. Só depois o Diretor aceita.</td></tr><tr><td><b>Duplicar ação</b></td><td>Criar uma ação nova a partir de outra, copiando só título, detalhe, prioridade e tarefas.</td></tr><tr><td><b>Modelo de ação</b></td><td>Esqueleto de ação guardado para reaproveitar em Nova ação. Guarda só as descrições.</td></tr><tr><td><b>Colar lista</b></td><td>Transformar um texto colado em uma tarefa por linha; a linha que começa com ✅ entra concluída.</td></tr><tr><td><b>Relatório executivo</b></td><td>PDF de 1 a 2 páginas de uma ação, com o cabeçalho da ata, a situação, o que pede atenção, as tarefas, os impedimentos e os últimos registros do diário.</td></tr></table>
  <h2>Acompanhamento e telas</h2>
  <table class="faq"><tr><th style="width:26%">Termo</th><th>Significado</th></tr><tr><td><b>Semáforo</b></td><td>A situação da unidade, sempre por cor, forma e texto: Crítico (ação atrasada ou impedimento crítico), Atenção (atualização não enviada ou prazo em até 2 dias) e Em dia. Vale a pior situação das subseções.</td></tr><tr><td><b>Painel da semana</b></td><td>A tela do topo com um cartão por unidade, em ordem de necessidade, e o motivo principal de cada situação.</td></tr><tr><td><b>Painel de gestão</b></td><td>Tela de leitura do chefe para liderar a equipe: o que precisa dele hoje, fluxo, entregas por semana, carga da equipe e conversas sugeridas.</td></tr><tr><td><b>Início e Sua semana</b></td><td>A tela do chefe com o que falta fazer antes da reunião.</td></tr><tr><td><b>Agenda</b></td><td>Calendário do mês com as ações (círculo, pelo prazo) e as tarefas (quadrado, pela data).</td></tr><tr><td><b>Produtividade</b></td><td>Indicadores das unidades, sempre comparados ao período anterior: entregas, pontualidade, retrabalho, tempo de ciclo, dedicação e carga.</td></tr><tr><td><b>Carga da equipe</b></td><td>Quanto cada pessoa tem em aberto, atrasado e sem movimento. Serve para conversar e distribuir melhor, não para ranquear.</td></tr><tr><td><b>Uso das telas</b></td><td>Contagem anônima de quantas vezes cada tela foi aberta, por perfil e por versão.</td></tr><tr><td><b>Versão nova</b></td><td>Organização opcional do menu em poucas áreas com abas. Liga e desliga por pessoa.</td></tr><tr><td><b>Tutorial</b></td><td>Lições curtas que destacam cada parte da tela e explicam. Só ensinam: não alteram dados.</td></tr><tr><td><b>Seletor Organização / Minha equipe</b></td><td>Troca, nas telas de combinados, reuniões e atas, atualização e configuração da reunião, entre a instância da organização e a da equipe.</td></tr></table>`),

  cap('duvidas', 'Dúvidas frequentes', `
  <table class="faq"><tr><th style="width:36%">Pergunta</th><th>Resposta</th></tr>
  <tr><td>Não consigo concluir a ação.</td><td>Registre o tempo gasto (em minutos, maior que zero) antes de concluir.</td></tr>
  <tr><td>Quero mudar o prazo de uma ação que recebi.</td><td>Use <i>Pedir novo prazo</i>; o Diretor decide. O autor da ação altera o prazo direto pela edição.</td></tr>
  <tr><td>Enviei a atualização e algo mudou.</td><td>Envie novamente: cria nova versão e o histórico é mantido.</td></tr>
  <tr><td>Passou das 18h de segunda.</td><td>Ainda é possível enviar correção, mas a unidade pode ter aparecido como pendente.</td></tr>
  <tr><td>A faixa amarela não some.</td><td>Ela some quando a atualização da sua seção é enviada. Envie pela tela <i>Minha atualização</i>.</td></tr>
  <tr><td>Não recebo as notificações no celular.</td><td>Confira se ativou em <i>Notificações no celular</i> neste aparelho, se as notificações não estão bloqueadas e, no iPhone, se abriu o Agilis pelo ícone instalado. Sair da conta desliga os avisos do aparelho.</td></tr>
  <tr><td>Perdi o tempo registrado.</td><td>Voltar a ação para <i>A fazer</i> apaga o tempo registrado e deixa um comentário com o total excluído.</td></tr>
  <tr><td>Por que não vejo as ações de outra seção?</td><td>O chefe só vê a própria árvore. Chefes com permissão e o perfil Consulta leem as ações dos Centros, apenas em leitura.</td></tr>
  <tr><td>Como vejo as ações arquivadas?</td><td>O chefe abre <i>Minhas ações</i> e a aba <b>Arquivadas</b>; <b>Desarquivar</b> traz a ação de volta. O Diretor e o Apoio ainda não têm essa aba.</td></tr>
  <tr><td>Não consigo excluir um membro.</td><td>Só se exclui quem nunca deixou histórico (ações, tarefas, tempo, comentários…). Nos demais casos, use <b>Desativar</b>: a pessoa perde o acesso e o nome continua nos registros.</td></tr>
  <tr><td>O alerta fala em "reunião da equipe" e em "reunião da organização". Qual vale?</td><td>A da reunião em que a ação será tratada: a <b>da organização</b> para o que o Diretor demandou, a <b>da equipe</b> para o que você trata com ela. O alerta sempre diz qual e quando.</td></tr>
  <tr><td>Por que apareço como "Suplente de seção"?</td><td>Porque a sua conta é a de suplente do chefe da seção: você vê os mesmos dados dele e responde na ausência dele.</td></tr>
  <tr><td>Como registro o que fiz em uma tarefa?</td><td>Na ação, use <b>+ Registrar andamento</b> (ou o <b>+ Registrar</b> da própria tarefa, na ficha) (a ação toda) ou, para uma tarefa, o <b>+ Registrar</b> da própria tarefa. O registro entra no <b>Diário de progresso</b>, com a data, a hora e o seu nome.</td></tr>
  <tr><td>Posso excluir um registro do diário?</td><td>Pode. Use <b>Excluir</b> no registro (o sistema pede confirmação) ou, se preferir manter o histórico, <b>Retificar</b>: o novo registro corrige e o anterior fica marcado como retificado.</td></tr>
  <tr><td>Para que serve a estrela nas ações?</td><td>Marca as ações estratégicas. Diretor, Apoio, Administrador e o chefe (na própria seção) marcam; todos que veem a ação veem a estrela. Use o atalho <b>★ Estratégicas</b> ou o filtro <b>Destaque</b>. Não muda semáforo, status nem prazo.</td></tr>
  <tr><td>Como gero o relatório de uma ação?</td><td>Clique em <b>Relatório (PDF)</b> no cartão da ação ou em <b>Relatório executivo (PDF)</b> na ficha. Disponível para Diretor, Apoio, Chefe e Administrador.</td></tr>
  <tr><td>Tenho uma lista de tarefas pronta em um e-mail ou mensagem.</td><td>Na ficha da ação, use <b>Colar lista</b>: cada linha vira uma tarefa, e a linha que começa com ✅ entra já concluída.</td></tr>
  <tr><td>Quero criar uma ação parecida com outra.</td><td>Use <b>Duplicar ação</b> na ficha, ou <b>Salvar como modelo</b> e, depois, <b>Começar de um modelo</b> em <b>+ Nova ação</b>. Só as descrições são copiadas.</td></tr>
  <tr><td>Como reúno a minha própria equipe?</td><td>Em <b>Reuniões e atas</b>, troque o seletor para <b>Minha equipe</b> e clique em <b>Iniciar reunião</b>. É independente da reunião do Diretor.</td></tr>
  <tr><td>Posso excluir um combinado?</td><td>Não: apenas arquivar, para preservar o histórico das reuniões.</td></tr>
  <tr><td>Posso apagar um impedimento?</td><td>Não. Resolva-o e, se preciso, registre outro.</td></tr>
  <tr><td>Esqueci a senha.</td><td>Peça ao chefe (para membros) ou ao Diretor/Administrador para redefinir; no próximo acesso você define uma nova.</td></tr></table>
  <div class="fim">Agilis · Guia do Usuário</div>`),
  ].join('\n');
  return { corpo, caps };
}
