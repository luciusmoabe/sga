// Tutorial guiado: lições curtas, por perfil, que levam a pessoa de tela em tela e destacam cada parte da interface.
//
// Regras do módulo:
//   - Só ensina: nunca grava nada no servidor. Os passos destacam, explicam e, no máximo, pedem um clique de navegação.
//   - Nenhum passo abre diálogo (um <dialog> modal deixaria o painel do tutorial inerte); a ficha da ação é explicada à parte.
//   - Se o destaque não existe (tela vazia, perfil sem aquela parte), o passo aparece sem destaque, no painel.
//   - O progresso fica só neste navegador (localStorage, com try/catch): quem limpar os dados do site recomeça.
//   - Texto de passo é HTML escrito aqui (confiável); qualquer valor que venha do sistema passa por `esc()`.
import { $, esc } from './ui.js';
import { est } from './estado.js';
import { areasDoPerfil, novaInterfaceLigada, temNovaInterface } from './nova-interface.js';
import { OTopo, doTopo, oTopo } from './vocab.js';

const PERFIS_COM_TUTORIAL = ['diretor', 'apoio', 'chefe', 'membro', 'consulta', 'administrador'];
export const temTutorial = (perfil) => PERFIS_COM_TUTORIAL.includes(perfil);

// ---------------------------------------------------------------- conteúdo
const visivel = (e) => !!e && e.getClientRects().length > 0;
/** Alvos do menu: a lateral no computador, as abas no celular. */
const menu = (rota) => [`.menu a[data-rota="${rota}"]`, `.abas-movel a[data-rota="${rota}"]`,
  // Versão nova: as telas viraram abas das áreas. A aba é o alvo; se ela não existe na tela atual, vale o item da área, que o menu já traz.
  `.abas-area a[href$="t=${rota}"]`, ...AREA_DA_TELA[rota] ? [`.menu a[data-rota="${AREA_DA_TELA[rota]}"]`, `.abas-movel a[data-rota="${AREA_DA_TELA[rota]}"]`] : []];
/** A área da versão nova a que cada tela pertence (para o destaque do menu). Vale para o chefe, o Diretor e o membro. */
const AREA_DA_TELA = { agenda: 'a-acoes', diario: 'a-acoes', 'minhas-acoes': 'a-acoes', direcionar: 'a-acoes', atualizacao: 'a-semana', equipe: 'a-equipe', gestao: 'a-equipe', historico: 'a-semana', acoes: 'a-acoes', prazos: 'a-acoes', painel: 'a-painel' };
const nova = () => !!est.user && temNovaInterface(est.user.perfil) && novaInterfaceLigada();
const eh = (...perfis) => perfis.includes(est.user?.perfil);

const PASSOS_COMUNS = () => [
  { rota: null, titulo: 'Bem-vindo ao Agilis', texto: 'Este tutorial leva você pelas telas que o seu perfil usa. <b>Ele só mostra: não grava nem altera nada</b>, então pode clicar sem medo. Use <b>Próximo</b> para avançar e <b>Sair</b> quando quiser; você retoma depois.' },
  { rota: null, alvo: ['.menu', '.abas-movel'], titulo: 'O menu', texto: 'Aqui ficam as telas disponíveis para <b>o seu perfil</b>. Os pequenos números ao lado mostram pendências (ações novas, pedidos de prazo). No computador, a <b>setinha no topo</b> recolhe o menu para dar mais espaço à tela; o sistema lembra a sua escolha. Embaixo ficam o seu nome e o seu perfil' + (est.user?.suplente ? ' (você aparece como <b>Suplente de seção</b>: vê os mesmos dados que o titular da seção)' : '') + '.' },
  { rota: null, alvo: menu('agenda'), clicar: true, titulo: 'Agora é com você', texto: nova() ? 'Clique em <b>Ações</b>, o item do menu onde a <b>Agenda</b> fica como aba.' : 'Clique em <b>Agenda</b> para abrir o calendário.' },
  { rota: '#/agenda', alvo: '#cal-grade', titulo: 'A Agenda', texto: 'Cada dia mostra o que vence nele: <b>círculo</b> = ação, <b>quadrado</b> = tarefa. A marca fica <b>vermelha</b> só quando aquela ação ou tarefa está atrasada. Clique num dia para ver os detalhes ao lado.' },
  { rota: '#/agenda', alvo: ['#cal-f-mostrar', '.cal-filtros-wrap'], titulo: 'Filtros da Agenda', texto: 'Escolha o que mostrar (tudo, só ações, só tarefas)' + (eh('chefe', 'membro', 'administrador') ? ' e use <b>Só o que é meu</b> para ver apenas o que está com você.' : ' e filtre por seção.') },
];

function licoes() {
  const chefe = eh('chefe');
  const membro = eh('membro');
  const consulta = eh('consulta');
  const gestao = eh('diretor', 'apoio', 'administrador');
  const passosComeco = PASSOS_COMUNS();
  if (eh('diretor', 'apoio', 'chefe', 'administrador')) {
    passosComeco.push({ rota: null, alvo: ['.menu', '.abas-movel'], titulo: 'Notificações no celular', texto: 'Para receber o lembrete da atualização no celular, abra <b>Notificações no celular</b> (no menu; no celular, em <b>Mais</b>) e toque em <b>Ativar notificações neste aparelho</b>. A mensagem nunca traz dados das ações. No iPhone só funciona com o Agilis instalado na tela de início.' });
  }
  const L = [{ id: 'comeco', titulo: 'Conhecendo o Agilis', resumo: 'O menu, a Agenda e como o tutorial funciona.', passos: passosComeco }];

  // Versão nova: quem a liga ganha uma lição sobre as áreas do menu, as abas e o botão Nova ação.
  if (nova()) {
    const areaAcoes = eh('membro') ? '#/a-meudia' : '#/a-acoes';
    L.push({ id: 'versao-nova', titulo: 'A versão nova', resumo: 'As áreas do menu, as abas e o botão Nova ação.', passos: [
      { rota: null, alvo: ['.menu', '.abas-movel'], titulo: 'Poucas áreas', texto: 'O menu agora tem <b>poucas áreas</b>, e cada uma reúne as telas que antes ficavam soltas. O que você usava continua aqui, só que dentro da área certa.' },
      { rota: areaAcoes, alvo: '.abas-area', titulo: 'As telas viraram abas', texto: 'Dentro de cada área, as <b>abas</b> trazem as telas de sempre. Os endereços e os links antigos continuam funcionando e levam à aba certa.' },
      { rota: areaAcoes, alvo: ['#nova-acao-global'], titulo: 'Nova ação', texto: 'Há <b>um só botão</b> para criar ação. Ele pergunta para quem a ação é e abre o formulário certo' + (eh('diretor', 'apoio') ? ': para quem direciona, leva à aba <b>Direcionar</b>.' : '.') },
      { rota: areaAcoes, alvo: ['.cartao.acao', '#lista-acoes', '.filtros-acoes', '.abas-area'], titulo: 'A ficha da ação', texto: 'Ao abrir uma ação, a ficha mostra a <b>situação</b> com o <b>próximo passo sugerido</b>, as <b>tarefas</b> e uma <b>linha do tempo</b> única. O botão <b>Registrar</b> pergunta o que você quer registrar: andamento, impedimento, ponto de atenção ou comentário.' },
    ] });
  }

  if (chefe) {
    L.push(
      { id: 'inicio', titulo: 'Sua semana, no Início', resumo: 'O que falta fazer antes da reunião.', passos: [
        { rota: '#/inicio', alvo: ['.sua-semana', '.hoje-atualizacao'], titulo: 'Sua semana', texto: 'Este cartão lista <b>o que falta antes da reunião</b>: a atualização, ações atrasadas, ações novas, validações e o que vence antes da reunião (cada ação conta para a reunião em que será tratada, a da organização ou a da equipe, e o texto diz qual e quando). Cada item leva direto à tela que resolve.' },
        { rota: '#/inicio', alvo: ['.atencao-quadro', '.novas-quadro'], titulo: 'Quadros de atenção', texto: 'Quando houver, aparecem aqui <b>Chegaram para você</b> (ações novas, inclusive as que um chefe de cima atribuiu a você; a sigla mostra de qual seção vieram), <b>Aguardando sua validação</b> e <b>Precisa de atenção</b> (atrasadas, sem movimento há 7 dias ou com prazo até a reunião em que serão tratadas: a <b>da organização</b>, para o que o Diretor demandou, ou a <b>da equipe</b>, para o que você trata com ela; o alerta diz qual e quando), com botões rápidos de status e tempo.' },
        { rota: '#/inicio', alvo: '#trilho', titulo: 'A linha do tempo da semana', texto: 'Mostra a reunião, o lembrete (sexta, 15h) e o <b>fechamento: segunda, 18h</b>. Da sexta até a reunião, uma <b>faixa amarela</b> no alto das telas lembra a atualização, e fica vermelha depois do prazo.' },
      ] },
      { id: 'gestao', titulo: 'Painel de gestão', resumo: 'O painel para liderar a equipe da semana.', passos: [
        { rota: '#/gestao', alvo: '#gestao-radar', titulo: 'O que precisa de você hoje', texto: 'O <b>radar</b> reúne, por gravidade, o que pede a sua decisão: impedimento crítico, atrasos, validações, prazos chegando e ações sem movimento. Clique numa ação para abrir a ficha.' },
        { rota: '#/gestao', alvo: ['#gestao-fluxo', '#gestao-horizonte'], titulo: 'Fluxo e prazos', texto: 'Veja quanto está <b>a fazer, em andamento e bloqueado</b> e como se distribuem os prazos. Muita coisa começada e pouca terminada é sinal para priorizar.' },
        { rota: '#/gestao', alvo: '#gestao-semanas', titulo: 'Estamos entregando?', texto: 'As entregas das últimas 8 semanas mostram o <b>ritmo</b> da equipe e quantas saíram no prazo. Olhe a tendência, não uma semana isolada.' },
        { rota: '#/gestao', alvo: '#gestao-equipe', titulo: 'Carga da equipe', texto: 'Quem tem mais a resolver aparece primeiro, com sinais em texto (atrasada, sem movimento, carga alta). Serve para <b>distribuir melhor e conversar</b>, não para ranquear.' },
        { rota: '#/gestao', alvo: '#gestao-conversas', titulo: 'Conversas que valem a pena', texto: 'Sugestões geradas pelos números para a reunião da equipe e os 1:1: <b>apoiar</b> quem está travado, <b>alinhar</b> prioridades e <b>reconhecer</b> boas entregas.' },
      ] },
      { id: 'acoes', titulo: 'Trabalhando suas ações', resumo: 'Status, tempo, tarefas, impedimentos e novo prazo.', passos: [
        { rota: '#/minhas-acoes', alvo: '.ma-filtros', titulo: 'Achar uma ação', texto: '<b>Busque</b> por título, detalhe ou responsável (sem se preocupar com acentos) e use <b>Ordenar</b> para ver primeiro o prazo mais próximo, a prioridade ou o que está há mais tempo sem movimento. A ordem que você escolhe fica lembrada neste navegador.' },
        { rota: '#/minhas-acoes', alvo: ['.ma-atalhos', '.ma-filtros'], titulo: 'Atalhos de atenção', texto: 'Cada atalho mostra <b>quantas ações</b> estão atrasadas, vencem em 7 dias, sem movimento, com impedimento, aguardando validação, novas ou com pedido de prazo. Clique para filtrar; marcando mais de um, aparecem as que tenham <b>qualquer um</b> deles. <b>Limpar filtros</b> volta à lista inteira.' },
        { rota: '#/minhas-acoes', alvo: '.ma-visao', titulo: 'Lista ou quadro', texto: '<b>Lista</b> mostra cartões; <b>Quadro</b> mostra uma coluna por status (A fazer, Em andamento, Bloqueada e Concluída), com os mesmos filtros e a mesma busca. <b>Arraste</b> um cartão para outra coluna para mudar o status (valem as mesmas regras: concluir pede tempo) e para cima ou para baixo para <b>ordenar</b> dentro da coluna. No celular, <b>segure</b> o cartão e mova o dedo; no teclado, Alt + setas no título. A ordem e a escolha ficam neste navegador.' },
        { rota: '#/minhas-acoes', alvo: '.ma-alternar', titulo: 'Filtros', texto: 'O botão <b>Filtros</b> abre o painel com <b>Responsável</b> (comigo, sem responsável ou uma pessoa), <b>Origem</b> (o que o Diretor demandou, entidade externa, chefe acima, internas…), <b>Seção</b>, <b>Prazo</b> (inclusive <b>até a reunião da equipe ou da organização</b>), <b>Status</b> e <b>Prioridade</b>. Cada opção mostra quantas ações teria, considerando os outros filtros. O que estiver ativo vira uma <b>etiqueta</b> com ✕ para tirar, e o número no botão conta os filtros.' },
        { rota: '#/minhas-acoes', alvo: ['[data-registrar]', '.cartao.acao'], titulo: 'Registrar andamento', texto: 'Em cada ação, <b>+ Registrar andamento</b> abre o <b>diário de progresso</b>: escreva o que aconteceu, escolha a <b>tarefa</b> a que o registro se refere (ou "Geral da ação"), o tipo (andamento, entrega, impedimento ou observação), o tempo gasto e a data. Dá para <b>concluir a tarefa</b> no mesmo passo. O último registro aparece no cartão ("Último registro há 2 dias").' },
        { rota: '#/minhas-acoes', alvo: '.cartao.acao', titulo: 'O diário na ficha', texto: 'Em <b>Detalhes e histórico</b>, a seção <b>Diário de progresso</b> mostra a linha do tempo por dia, com a tarefa de cada registro. Filtre por tipo ou por tarefa; na lista de tarefas, "N registros no diário" leva direto aos dela, e <b>+ Registrar</b> já escolhe a tarefa. Registro não se edita: para corrigir, use <b>Retificar</b>; para apagar um registro, use <b>Excluir</b> (com confirmação). Excluir uma tarefa que tem registros no diário também os exclui, e a tela avisa antes. Os <b>comentários</b> continuam para conversar sobre a ação.' },
        { rota: '#/diario', alvo: ['.diario-tela-filtros', ...menu('diario')], titulo: 'Meu diário e Diário da seção', texto: 'No menu, <b>Diário</b> junta os registros por dia. <b>Meu diário</b> traz o que você registrou; <b>Diário da seção</b> (só para o chefe) traz o de toda a equipe, com filtro por <b>pessoa</b>, <b>ação</b> e <b>tipo</b>. Escolha o <b>período</b> (7 ou 30 dias, o mês ou datas livres) e use <b>Copiar resumo</b> para levar o texto à atualização, a um e-mail ou ao SEI. Clique na ação de um registro para abri-la.' },
        { rota: '#/minhas-acoes', alvo: '.abas-lista', titulo: 'Suas ações', texto: 'As abas separam <b>Todas ativas</b>, <b>Abertas</b>, <b>Concluídas</b> e <b>Arquivadas</b>. Para ver o que foi arquivado, abra <b>Arquivadas</b>; o botão <b>Desarquivar</b>, no cartão, traz a ação de volta.' },
        { rota: '#/minhas-acoes', alvo: '.cartao.acao', titulo: 'Cada cartão é uma ação', texto: 'Os selos mostram o que importa (atrasada, nova, aguardando validação). Por aqui você muda o <b>status</b> e registra o <b>tempo em minutos</b>. <b>Concluir exige tempo maior que zero.</b>' },
        { rota: '#/minhas-acoes', alvo: ['.ma-atalhos', '.cartao.acao'], titulo: 'Ação estratégica ★', texto: 'A <b>estrela</b> destaca as ações que mais importam. Você a marca (ou tira) na ficha da ação, nas ações da sua seção; o Diretor, o Apoio e o Administrador também marcam, e todos que enxergam a ação veem a estrela. Para listar só essas, use o atalho <b>★ Estratégicas</b>. É só uma marca: não muda o semáforo, o status nem o prazo.' },
        { rota: '#/minhas-acoes', alvo: ['[data-relatorio]', '.cartao.acao'], titulo: 'Relatório executivo (PDF)', texto: 'O botão <b>Relatório (PDF)</b>, no cartão ou na ficha, gera em segundos um documento de 1 a 2 páginas com o <b>cabeçalho da ata</b>: situação, resumo, o que pede atenção, tarefas, impedimentos e os últimos registros do diário. Serve para levar a ação a uma reunião ou anexar a um processo.' },
        { rota: '#/minhas-acoes', alvo: ['#btn-nova-acao', '.cartao.acao'], titulo: 'Duplicar, modelos e colar lista', texto: 'Na ficha, <b>Duplicar ação</b> copia título, detalhe, prioridade e tarefas (sem datas, responsável nem histórico). <b>Salvar como modelo</b> guarda esse esqueleto; em <b>Nova ação</b>, <b>Começar de um modelo</b> o preenche, e <b>Gerenciar modelos</b> mostra a lista, onde cada pessoa cria os seus modelos pessoais (e o chefe os da seção). <b>Colar lista</b> transforma um texto (e-mail, WhatsApp) em uma tarefa por linha: a que começa com ✅ já entra concluída. <b>Mover</b>, em cada tarefa, passa-a para outra ação.' },
        { rota: '#/minhas-acoes', alvo: '.cartao.acao', titulo: 'A ficha da ação', texto: 'Em <b>Detalhes e histórico</b> você cria <b>tarefas</b> (apoio, não mudam o status), registra <b>impedimentos</b> (quem trava a ação; ficam como histórico, não se apagam) e comenta. Em ação criada por outra pessoa, o prazo só muda pelo botão <b>Pedir novo prazo</b>.' },
        { rota: '#/minhas-acoes', alvo: ['#btn-nova-acao', '#nova-acao-global'], titulo: 'Criar uma ação', texto: 'Informe título, prazo, prioridade e, se quiser, o <b>responsável</b> entre os membros da sua seção. A ação chega para ele como "nova". Quando ele concluir, você <b>valida</b> ou <b>devolve</b> com o motivo.' },
      ] },
      ...(est.boot?.secao?.tem_subsecoes ? [{ id: 'direcionar', titulo: 'Direcionar às subseções', resumo: 'Demandar ações às subseções e aceitar o que elas concluem.', passos: [
        { rota: '#/direcionar', alvo: '#form-dir .escolha', titulo: 'Para quem', texto: 'Escolha <b>Todas as subseções</b> (as que ficam diretamente abaixo da sua seção) ou <b>Escolher subseções</b>. Cada uma recebe a sua própria ação, com acompanhamento individual.' },
        { rota: '#/direcionar', alvo: '#d-prazo', titulo: 'Prazo obrigatório', texto: 'Todo direcionamento tem prazo. Se as subseções já têm ações com o mesmo prazo, o sistema avisa antes de criar. A ação chega a elas como <b>nova</b>.' },
        { rota: '#/direcionar', alvo: '#form-dir + .cartao', titulo: 'Acompanhe', texto: 'Aqui você vê quem já abriu a ação (a <b>ciência</b> de cada subseção), o andamento e pode <b>Acrescentar seções</b> a um direcionamento já feito.' },
        { rota: '#/inicio', alvo: ['.validar-quadro', '.sua-semana', '.hoje-atualizacao'], titulo: 'Aceite ao concluir', texto: 'Quando a subseção conclui, a ação volta a você em <b>Aguardando sua validação</b>: <b>Aceitar e encerrar</b> ou <b>Devolver para ajuste</b>, dizendo o que falta. Quem recebeu não edita nem arquiva a ação; para mudar o prazo, pede novo prazo.' },
      ] }] : []),
      { id: 'atualizacao', titulo: 'Enviando a atualização semanal', resumo: 'O passo mais importante da semana.', passos: [
        { rota: '#/atualizacao', alvo: '.cabeca', titulo: 'Quando enviar', texto: 'O prazo é <b>segunda-feira, 18h</b>. Se passar, a seção aparece como pendente na reunião.' },
        { rota: '#/atualizacao', alvo: '#form-at', titulo: 'A atualização já vem pronta', texto: 'O sistema monta a atualização com as suas ações e impedimentos: o que foi feito, o que está atrasado, o que vence e o que trava. <b>Algo errado? Corrija na própria ação</b> e volte: a atualização se refaz.' },
        { rota: '#/atualizacao', alvo: '#obs', titulo: 'Observações e envio', texto: `Acrescente o que ${oTopo()} precisa saber e envie. O botão <b>Sugerir destaques do diário</b> traz para o campo os registros da semana (entregas primeiro; ações internas ficam de fora), e você revê o texto antes de enviar. Se algo mudar depois, a tela avisa que a atualização está <b>desatualizado</b>: envie de novo (cria nova versão; o histórico fica em <b>Histórico</b>).` },
      ] },
      { id: 'equipe', titulo: 'Sua equipe e as reuniões', resumo: 'Membros, combinados e atas.', passos: [
        { rota: '#/equipe', alvo: '#conteudo .cabeca', titulo: 'Minha equipe', texto: 'Cadastre os membros da seção, escolha quem é <b>Membro</b> ou <b>Suplente</b> (o suplente tem os mesmos poderes que você), desative quem sair (a pessoa continua nos registros, com o nome) e redefina senhas. <b>Excluir</b> só vale para quem nunca deixou histórico, como um cadastro feito por engano.' },
        { rota: '#/combinados', alvo: '#conteudo .cabeca', titulo: 'Combinados', texto: 'Os acordos lembrados na abertura das reuniões. Você consulta aqui o que está valendo.' },
        { rota: '#/atas', alvo: ['.seletor-instancia', '#conteudo .cabeca'], titulo: 'Reuniões e atas', texto: 'As atas enviadas ficam aqui. Quem participou pode <b>sugerir revisão</b>. O seletor <b>Organização / Minha equipe</b> no alto troca a instância: em <b>Minha equipe</b> ficam as reuniões que você faz com a sua própria equipe.' },
        { rota: '#/atas', alvo: ['.seletor-instancia', '#conteudo .cabeca'], titulo: 'Reunião da equipe', texto: 'Em <b>Minha equipe</b> você inicia a reunião, marca a presença, apresenta <b>uma seção subordinada por vez</b> (a sua não é apresentada), registra decisões, informes e novas ações e, ao encerrar, revisa e envia a ata, com o cabeçalho que você definir em <b>Configuração da reunião</b>. É independente da reunião do Diretor. <b>Combinados</b>, <b>Atualização</b> e <b>Configuração da reunião</b> também têm o mesmo seletor.' },
      ] },
    );
  }

  if (membro) {
    L.push(
      { id: 'acoes', titulo: 'Suas ações', resumo: 'O que é seu e como executar.', passos: [
        { rota: '#/minhas-acoes', alvo: '.segmento', titulo: 'Minhas e da seção', texto: '<b>Minhas</b> traz o que foi atribuído a você ou criado por você. <b>Da seção (só leitura)</b> mostra o resto, sem alteração. Ação que o chefe atribuir a você chega aqui como <b>nova</b>, mesmo vinda de uma seção acima da sua.' },
        { rota: '#/minhas-acoes', alvo: ['.ma-filtros'], titulo: 'Busca e atalhos', texto: 'Use a <b>busca</b>, os <b>atalhos de atenção</b> (atrasadas, vencem em 7 dias, novas…) e o botão <b>Filtros</b> (prazo, prioridade, status, origem…) para achar o que precisa de você; <b>Ordenar</b> muda a ordem da lista.' },
        { rota: '#/minhas-acoes', alvo: '.cartao.acao', titulo: 'Executando', texto: 'Na ficha da ação você muda status e prioridade, registra o <b>tempo em minutos</b> (concluir exige tempo maior que zero), cria e marca <b>tarefas</b>, registra impedimentos e comenta. Use <b>+ Registrar andamento</b> para anotar o que fez no <b>diário de progresso</b>, apontando a tarefa; quem só tem uma tarefa na ação registra sobre ela. Em <b>Meu diário</b> (menu) você revê tudo o que registrou, por dia, e copia o resumo. Se o seu chefe valida o que você conclui, ele pode devolver com um motivo: leia nos comentários.' },
        { rota: '#/minhas-acoes', titulo: 'O que não é seu', texto: 'Em ação de outra pessoa você só marca a tarefa que é sua e comenta onde tem tarefa. Relatos, reuniões e contas são com o seu chefe.' },
      ] },
      { id: 'agenda', titulo: 'Sua Agenda', resumo: 'Tarefas e ações por dia.', passos: [
        { rota: '#/agenda', alvo: '#cal-f-escopo', titulo: 'Só o que é meu', texto: 'Escolha <b>Só o que é meu</b> para ver suas tarefas e as ações que você executa. Dá para marcar a tarefa como feita direto no calendário.' },
        { rota: '#/atas', alvo: '#conteudo .cabeca', titulo: 'Atas', texto: 'As atas das reuniões da equipe, enviadas, em que você esteve presente.' },
      ] },
    );
  }

  if (consulta) {
    L.push({ id: 'acoes', titulo: 'Acompanhando as ações', resumo: 'Leitura de todas as ações.', passos: [
      { rota: '#/acoes-centros', alvo: '#conteudo .cabeca', titulo: 'Ações das unidades', texto: 'Aqui você lê as ações de todas as unidades, sem as internas. Abra uma ação para ver o histórico completo. <b>Nenhum botão de alteração aparece</b>: o seu perfil é só de leitura.' },
    ] });
  }

  if (gestao) {
    const topo = OTopo();
    L.push(
      { id: 'painel', titulo: 'O Painel da semana', resumo: 'Qual unidade pede atenção primeiro.', passos: [
        { rota: '#/painel', alvo: '#trilho', titulo: 'A semana', texto: 'A linha do tempo mostra a reunião, o lembrete e o fechamento (segunda, 18h). A barra abaixo soma as unidades por situação.' },
        { rota: '#/painel', alvo: '.grade', titulo: 'Um cartão por unidade', texto: 'Em <b>ordem de necessidade</b>: as críticas primeiro. Cada cartão traz o <b>motivo principal</b> (impedimento crítico, atraso, atualização pendente…) e quatro números fixos: atrasadas, vencem em 2 dias, pedidos de prazo e sem movimento há 7+ dias. Clique no cartão para ver o detalhe.' },
        { rota: '#/painel', alvo: ['.cabeca'], titulo: 'Cor, forma e texto', texto: '<b>● Crítico</b>: ação atrasada ou impedimento crítico. <b>▲ Atenção</b>: atualização não enviada ou prazo em até 2 dias. <b>✓ Em dia</b>: o resto. Nunca só pela cor.' },
      ] },
      { id: 'direcionar', titulo: 'Direcionando ações', resumo: 'Pedir um trabalho às seções.', passos: [
        { rota: '#/direcionar', alvo: '#d-titulo', titulo: 'O que precisa ser feito', texto: 'Escreva a ação com clareza. O detalhamento é opcional.' },
        { rota: '#/direcionar', alvo: '#alvos', titulo: 'Para quem', texto: 'Para todas as unidades de uma vez ou só para as seções escolhidas. Se elas já tiverem ações com o mesmo prazo, o sistema avisa antes de criar.' },
        { rota: '#/direcionar', alvo: '#d-prazo', titulo: 'Prazo obrigatório', texto: 'Toda ação direcionada tem prazo. Depois, em <b>Últimas ações direcionadas</b>, você vê quem já abriu a ação e pode <b>Acrescentar seções</b>. Os direcionamentos que os chefes fazem às próprias subseções não aparecem nesta lista.' },
      ] },
      { id: 'acompanhar', titulo: 'Acompanhando e decidindo', resumo: 'Lista de ações, pedidos de prazo e aceite.', passos: [
        { rota: '#/acoes', alvo: '.filtros-acoes', titulo: 'Todas as ações', texto: 'Filtre por seção, situação, origem e status, ou busque por texto. Uma ação enviada a várias seções aparece <b>agrupada</b>. Na ficha de cada ação, o <b>Diário de progresso</b> mostra o andamento registrado por quem executa (você lê, não registra).' },
        { rota: '#/acoes', alvo: ['#f-estr', '.filtros-acoes'], titulo: 'Ação estratégica ★', texto: 'A estrela marca as ações que mais importam. Você (e o Apoio, o Administrador e o chefe, na própria seção) a marca na ficha da ação; cada mudança deixa um comentário. No filtro <b>Destaque</b> escolha <b>Só estratégicas</b>. A ficha também tem o botão <b>Relatório executivo (PDF)</b>, com a situação, o que pede atenção e os últimos registros do diário.' },
        { rota: '#/prazos', alvo: '#conteudo .cabeca', titulo: 'Pedidos de novo prazo', texto: `Cada pedido traz o prazo atual, o proposto e a justificativa. ${topo} decide: <b>Aprovar</b> ou <b>Recusar</b>. O Apoio só decide dentro de uma reunião em andamento.` },
        { rota: '#/acoes', alvo: '#lista-acoes', titulo: 'Aceite', texto: `Ações concluídas que ${doTopo()} demandou esperam o <b>aceite</b> (ou a devolução, com motivo). Se foram delegadas a um membro, o chefe valida primeiro.` },
      ] },
      { id: 'reuniao', titulo: 'Conduzindo a reunião', resumo: 'Do Iniciar reunião à ata enviada.', passos: [
        { rota: '#/reuniao', alvo: '#iniciar-reuniao', titulo: 'Antes de começar', texto: 'Conecte o notebook à TV por HDMI. A conferência mostra seções sem atualização, pedidos de prazo e combinados. <b>A reunião só é criada ao clicar em Iniciar reunião</b>; recarregar a página não abre outra.' },
        { rota: '#/reuniao', titulo: 'Durante a reunião (Modo TV)', texto: 'Letras grandes e <b>setas do teclado</b> (→ avança, ← volta): combinados → visão geral → uma tela por seção. Em cada seção você lê a atualização, edita ações, <b>decide pedidos de prazo</b>, <b>registra decisões</b>, cria <b>novas ações</b>, anota informações e marca a <b>presença</b>.' },
        { rota: '#/reuniao', titulo: 'Encerrar e enviar a ata', texto: '<b>Encerrar reunião</b> gera a ata em rascunho. Em <b>Reuniões e atas</b> você revisa o texto, baixa o PDF e <b>envia</b> a ata aos chefes. Plano B se a TV falhar: <b>Pauta impressa</b> da pauta, no Painel.' },
        { rota: '#/reunioes', alvo: '#conteudo .cabeca', titulo: 'Reuniões e atas', texto: 'Aqui ficam as reuniões. Depois de enviada, a ata ainda pode ser editada pela gestão.' },
      ] },
      { id: 'organizacao', titulo: 'Combinados, avisos e configuração', resumo: 'Acordos, mensagens e estrutura.', passos: [
        { rota: '#/combinados', alvo: '#conteudo .cabeca', titulo: 'Combinados', texto: 'Crie, edite e reordene. Para tirar um combinado, <b>arquive</b>: nunca se exclui, porque cada reunião guarda uma cópia do que estava valendo. Acima de 7 ativos, o sistema avisa.' },
        ...(eh('diretor', 'administrador') ? [
          { rota: '#/avisos', alvo: '#conteudo .cabeca', titulo: 'Quadro de avisos', texto: 'Uma mensagem com início e fim, exibida em destaque no Início dos chefes. Só uma aparece por vez: a vigente mais recente.' },
          { rota: '#/estrutura', alvo: '#conteudo .cabeca', titulo: 'Configuração', texto: 'Organize as seções, as pessoas e acessos, a rotina da reunião, o cabeçalho da ata e os nomes das unidades. Conta com ações, tarefas ou qualquer histórico não é excluída: use <b>Desativar</b>.' },
        ] : [
          { rota: '#/configuracao', alvo: '#conteudo .cabeca', titulo: 'Configuração da ata', texto: 'Aqui você configura o cabeçalho e a rotina da ata das reuniões.' },
        ]),
        ...(eh('diretor', 'administrador') ? [{ rota: '#/uso', alvo: '#conteudo .cabeca', titulo: 'Uso das telas', texto: 'Mostra quantas vezes cada tela foi aberta, por perfil e por versão, e quais ninguém abriu. A contagem é <b>anônima</b>: não diz quem abriu. Serve para decidir o que simplificar.' }] : []),
        { rota: '#/produtividade', alvo: '#conteudo .cabeca', titulo: 'Produtividade', texto: 'Indicadores das <b>unidades</b>, sempre comparados com o período anterior. Não use um indicador sozinho nem compare unidades de natureza diferente.' },
      ] },
    );
  }
  return L;
}

// ---------------------------------------------------------------- progresso (só neste navegador)
const chave = () => `agilis:tutorial:${est.user?.id}`;
const ler = () => { try { return JSON.parse(localStorage.getItem(chave()) || '{}'); } catch { return {}; } };
const gravar = (dados) => { try { localStorage.setItem(chave(), JSON.stringify(dados)); } catch { /* sem armazenamento: o tutorial funciona, só não lembra */ } };
const feitas = () => new Set(ler().feitas || []);
const marcarFeita = (id) => { const d = ler(); d.feitas = [...new Set([...(d.feitas || []), id])]; gravar(d); };
const marcarConvite = () => { const d = ler(); d.convidado = true; gravar(d); };

// ---------------------------------------------------------------- painel
let painel = null, foco = null, lista = [], licao = null, passoI = 0, alvoEl = null, abertoPor = null, espera = null, relogio = null;
let ouvintes = [];

const caminho = (h) => (h || '').split('?')[0];
/** Com a versão nova ligada, o endereço de uma tela atual vira o da mesma tela dentro da sua área (a casca faz esse redirecionamento sozinha). */
const enderecoNaVersaoNova = (r) => {
  const nome = (r || '').replace(/^#\//, '').split('?')[0].split('/')[0];
  if (nome === 'inicio' && est.user.perfil === 'chefe') return '#/a-hoje';
  const area = areasDoPerfil(est.user.perfil, { acessoConfiguracao: !!est.user.acesso_configuracao, daDiretoriaAdjunta: est.user.perfil === 'administrador' && est.boot?.secao?.tipo === 'diretoria_adjunta' }).find((x) => x.id === nome || x.abas.some((b) => b.rota === nome));
  if (!area) return null;
  return area.id === nome || area.abas.length < 2 ? `#/${area.id}` : `#/${area.id}?t=${nome}`;
};
const naRota = (r) => {
  if (!r) return true;
  const dest = nova() ? enderecoNaVersaoNova(r) : null;
  if (!dest) return caminho(location.hash) === caminho(r);
  const [cam, qs] = dest.split('?');
  const t = new URLSearchParams(qs || '').get('t');
  return caminho(location.hash) === cam && (!t || new URLSearchParams(location.hash.split('?')[1] || '').get('t') === t);
};
const celular = () => window.matchMedia?.('(max-width: 760px)').matches;
const achar = (alvo) => {
  for (const s of [].concat(alvo || [])) { const e = typeof s === 'function' ? s() : document.querySelector(s); if (visivel(e)) return e; }
  return null;
};

function garantirPainel() {
  if (painel) return painel;
  painel = document.createElement('section');
  painel.className = 'tut';
  painel.tabIndex = -1;
  painel.setAttribute('role', 'dialog');
  painel.setAttribute('aria-modal', 'false');
  painel.setAttribute('aria-labelledby', 'tut-titulo');
  painel.setAttribute('aria-describedby', 'tut-corpo');
  foco = document.createElement('div');
  foco.className = 'tut-foco';
  foco.setAttribute('aria-hidden', 'true');
  document.body.append(foco, painel);
  const aoTeclar = (ev) => { if (ev.key === 'Escape' && !document.querySelector('dialog[open]')) fechar(); };
  const aoClicar = (ev) => {
    const p = licao?.passos[passoI];
    if (p?.clicar && alvoEl && alvoEl.contains(ev.target)) setTimeout(() => { if (licao?.passos[passoI] === p) proximo(); }, 250);
  };
  const reposicionar = () => { if (alvoEl) posicionar(); };
  document.addEventListener('keydown', aoTeclar);
  document.addEventListener('click', aoClicar, true);
  window.addEventListener('resize', reposicionar);
  window.addEventListener('scroll', reposicionar, true);
  window.addEventListener('hashchange', aoMudarRota);
  ouvintes = [['keydown', aoTeclar, document], ['click', aoClicar, document, true], ['resize', reposicionar, window], ['scroll', reposicionar, window, true], ['hashchange', aoMudarRota, window]];
  relogio = setInterval(reposicionar, 400); // a tela pode se reorganizar sozinha (dados chegando, filtros)
  painel.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-tut]');
    if (!b) return;
    const a = b.dataset.tut;
    if (a === 'proximo') proximo(); else if (a === 'voltar') voltar(); else if (a === 'sair') fechar();
    else if (a === 'lista') abrirLista(); else if (a === 'licao') iniciar(b.dataset.id);
    else if (a === 'ir') irParaRota();
  });
  return painel;
}

function fechar() {
  clearInterval(relogio); clearTimeout(espera);
  for (const [tipo, fn, alvo, cap] of ouvintes) alvo.removeEventListener(tipo, fn, cap);
  ouvintes = [];
  painel?.remove(); foco?.remove();
  painel = foco = alvoEl = licao = null;
  if (abertoPor?.isConnected) abertoPor.focus?.();
  abertoPor = null;
}

function desenhar({ titulo, corpo, rodape, modo }) {
  painel.dataset.modo = modo || 'passo';
  painel.innerHTML = `<div class="tut-cab"><span class="tut-rotulo">Tutorial guiado</span><button type="button" class="tut-x" data-tut="sair" aria-label="Sair do tutorial">×</button></div>
    <h2 id="tut-titulo" class="tut-titulo">${titulo}</h2><div id="tut-corpo" class="tut-corpo">${corpo}</div><div class="tut-rodape">${rodape}</div>`;
  painel.focus({ preventScroll: true });
}

function abrirLista() {
  lista = licoes();
  licao = null; alvoEl = null;
  foco.classList.remove('visivel');
  const ok = feitas();
  const concluidas = lista.filter((l) => ok.has(l.id)).length;
  desenhar({
    modo: 'lista',
    titulo: 'Escolha uma lição',
    corpo: `<p class="tut-sub">${concluidas} de ${lista.length} concluídas. Cada lição leva poucos minutos e não altera nenhum dado.</p>
      <ol class="tut-licoes">${lista.map((l) => `<li><button type="button" data-tut="licao" data-id="${esc(l.id)}"><span class="tut-marca${ok.has(l.id) ? ' feita' : ''}" aria-hidden="true">${ok.has(l.id) ? '✓' : ''}</span><span><b>${esc(l.titulo)}</b><small>${esc(l.resumo)}${ok.has(l.id) ? ' · concluída' : ''}</small></span></button></li>`).join('')}</ol>`,
    rodape: '<button type="button" class="btn btn-fantasma btn-mini" data-tut="sair">Fechar</button>',
  });
  posicionar();
}

export function abrirTutorial(botao) {
  if (!est.user || !temTutorial(est.user.perfil)) return;
  if (painel) { painel.focus({ preventScroll: true }); return; }
  abertoPor = botao || document.activeElement;
  garantirPainel();
  abrirLista();
}

function iniciar(id) {
  licao = lista.find((l) => l.id === id);
  if (!licao) return abrirLista();
  passoI = 0;
  mostrar();
}

const proximo = () => { if (!licao) return; if (passoI >= licao.passos.length - 1) return concluir(); passoI += 1; mostrar(); };
const voltar = () => { if (licao && passoI > 0) { passoI -= 1; mostrar(); } };

function concluir() {
  marcarFeita(licao.id);
  const i = lista.indexOf(licao);
  const ok = feitas();
  const seguinte = lista.slice(i + 1).concat(lista.slice(0, i)).find((l) => !ok.has(l.id));
  const tudo = lista.every((l) => ok.has(l.id));
  alvoEl = null; foco.classList.remove('visivel');
  desenhar({
    modo: 'fim',
    titulo: tudo ? 'Tutorial concluído 🎉' : 'Lição concluída ✓',
    corpo: tudo ? '<p>Você viu todas as lições do seu perfil. O tutorial fica sempre disponível no botão <b>Tutorial</b>, se quiser rever alguma.</p>'
      : `<p>Você terminou <b>${esc(licao.titulo)}</b>.</p>${seguinte ? `<p class="tut-sub">Próxima sugerida: <b>${esc(seguinte.titulo)}</b>.</p>` : ''}`,
    rodape: `${seguinte ? `<button type="button" class="btn btn-primario btn-mini" data-tut="licao" data-id="${esc(seguinte.id)}">Próxima lição</button>` : ''}<button type="button" class="btn btn-sec btn-mini" data-tut="lista">Ver as lições</button><button type="button" class="btn btn-fantasma btn-mini" data-tut="sair">Sair</button>`,
  });
  licao = null; posicionar();
}

function irParaRota() { const p = licao?.passos[passoI]; if (p?.rota) { location.hash = p.rota; } }

/** Mostra o passo atual: vai para a tela certa, espera o destaque existir (até 4 s) e então desenha. */
function mostrar() {
  clearTimeout(espera);
  const p = licao.passos[passoI];
  const antes = licao;
  const vai = !!p.rota && !naRota(p.rota);
  if (vai) location.hash = p.rota;
  const inicio = Date.now();
  const tentar = () => {
    if (licao !== antes || licao.passos[passoI] !== p) return;
    if (document.body.classList.contains('carregando')) { espera = setTimeout(tentar, 120); return; }
    const el = achar(p.alvo);
    if (el || !p.alvo || Date.now() - inicio > 4000) { alvoEl = el; desenharPasso(p); return; }
    espera = setTimeout(tentar, 120);
  };
  if (vai) espera = setTimeout(tentar, 250); // dá tempo de a tela nova começar a montar (a antiga ainda tem os mesmos seletores)
  else tentar();
}

function desenharPasso(p) {
  const total = licao.passos.length;
  const ultimo = passoI === total - 1;
  const forado = !naRota(p.rota);
  desenhar({
    modo: 'passo',
    titulo: esc(p.titulo),
    corpo: `<p class="tut-licao">${esc(licao.titulo)} · passo ${passoI + 1} de ${total}</p>
      <div class="tut-barra" aria-hidden="true"><i style="width:${Math.round(((passoI + 1) / total) * 100)}%"></i></div>
      <p>${p.texto}</p>${p.alvo && !alvoEl && !forado ? '<p class="tut-sub">Nesta tela ainda não há nada para destacar aqui, mas o que foi explicado vale quando aparecer.</p>' : ''}
      ${forado ? '<p class="tut-sub">Você saiu da tela desta lição.</p>' : ''}${p.clicar ? '<p class="tut-sub">Você também pode usar <b>Próximo</b>.</p>' : ''}`,
    rodape: `<button type="button" class="btn btn-fantasma btn-mini" data-tut="lista">Lições</button>
      ${passoI > 0 ? '<button type="button" class="btn btn-sec btn-mini" data-tut="voltar">Voltar</button>' : ''}
      ${forado ? '<button type="button" class="btn btn-sec btn-mini" data-tut="ir">Ir para a tela</button>' : ''}
      <button type="button" class="btn btn-primario btn-mini" data-tut="proximo">${ultimo ? 'Concluir lição' : 'Próximo'}</button>`,
  });
  if (alvoEl) alvoEl.scrollIntoView({ block: 'center', inline: 'nearest' });
  posicionar();
}

/** O usuário navegou por conta própria: se o destaque sumiu, o passo continua no painel, sem destaque. */
function aoMudarRota() {
  if (!painel || !licao) return;
  const p = licao.passos[passoI];
  if (naRota(p.rota)) { clearTimeout(espera); mostrar(); } else { alvoEl = null; desenharPasso(p); }
}

const cruza = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
function posicionar() {
  if (!painel) return;
  const p = licao?.passos[passoI];
  if (p?.alvo && naRota(p.rota) && (!alvoEl || !alvoEl.isConnected || !visivel(alvoEl))) alvoEl = achar(p.alvo); // a tela foi remontada
  else if (alvoEl && !visivel(alvoEl)) alvoEl = null;
  const r = alvoEl?.getBoundingClientRect();
  if (r) {
    const m = 6;
    Object.assign(foco.style, { left: `${r.left - m}px`, top: `${r.top - m}px`, width: `${r.width + 2 * m}px`, height: `${r.height + 2 * m}px` });
    foco.classList.add('visivel');
  } else foco.classList.remove('visivel');
  // Posição do painel: o primeiro canto que não cobre o destaque.
  const cantos = celular() ? ['baixo', 'cima'] : ['direita-baixo', 'esquerda-baixo', 'direita-cima', 'esquerda-cima'];
  const livre = !r ? (painel.dataset.modo === 'passo' && !celular() ? 'centro' : cantos[0]) : null;
  if (livre) { painel.dataset.pos = livre; return; }
  for (const c of cantos) {
    painel.dataset.pos = c;
    if (!cruza(painel.getBoundingClientRect(), r)) return;
  }
}

/** Convite de primeira vez: aparece uma vez por pessoa (neste navegador), sem bloquear nada. */
let convidouNaSessao = null;
export function convidarSeNovo() {
  if (!est.user || !temTutorial(est.user.perfil) || painel || convidouNaSessao === est.user.id) return;
  convidouNaSessao = est.user.id;
  if (ler().convidado || feitas().size) return;
  marcarConvite();
  abertoPor = null;
  garantirPainel();
  desenhar({
    modo: 'convite',
    titulo: 'Primeira vez por aqui?',
    corpo: '<p>Faça o <b>tutorial guiado</b>: lições curtas, de poucos minutos, que mostram o Agilis na prática. Nada que você fizer ali altera dados.</p><p class="tut-sub">Depois, ele fica no botão <b>Tutorial</b>.</p>',
    rodape: '<button type="button" class="btn btn-primario btn-mini" data-tut="lista">Começar</button><button type="button" class="btn btn-fantasma btn-mini" data-tut="sair">Agora não</button>',
  });
  foco.classList.remove('visivel');
  painel.dataset.pos = celular() ? 'baixo' : 'direita-baixo';
}
