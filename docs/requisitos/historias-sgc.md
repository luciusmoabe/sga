# Histórias de usuário do SGC / Agilis (retrato do comportamento atual)

Documento de requisitos, sem código. Descreve o que o sistema deve fazer **hoje**, segundo `CLAUDE.md`, `docs/regras-de-negocio.md`, `docs/regras-tecnicas.md`, `docs/glossario-proposta.md` e `docs/tutorial.md`, conferidos pontualmente em `server/` e `public/js/`. O que as fontes não dizem está nas perguntas em aberto, nunca como regra.

**Objetivo em uma frase:** permitir que o Diretor e os chefes de seção acompanhem, toda semana, ações, prazos, impedimentos e atualizações das unidades, e conduzam a reunião de terça-feira com uma visão confiável, respeitando perfis, visibilidade e histórico.

## Convenções

- Vocabulário do glossário: **atualização** (nunca "relato"), **informe**, **notificação** (celular), **sem movimento** (nunca "parada"), **pauta impressa**, **registro** e **diário**. Nomes de unidade e do topo ("Diretor", "Centro") vêm do vocabulário de cada empresa; aqui usa-se Diretor e Centro como nomes de referência.
- Datas de exemplo: terça 2026-09-22 (reunião, 10h); sexta 2026-09-18 (15h, lembrete); segunda 2026-09-21 (fechamento, 18h). O "agora" do sistema é controlável (`SGC_NOW`), o que torna os critérios verificáveis por teste.
- Prefixos das histórias: AP (ações e prazos), VA (validação), AS (atualização e semáforo), PG (painel e gestão), RA (reuniões), AG (agenda), DP (diário), AN (avisos e notificações), ME (estrutura, perfis, empresas e autenticação), CA (celular e acessibilidade).
- Cada critério é Dado / Quando / Então. Erros de API seguem `{ erro }` com 400, 403, 404, 409 ou 422.

## 1. Perfis

| Perfil | Resumo do que faz | Restrições que mais causam erro |
| --- | --- | --- |
| Diretor | Direciona ações, decide prazos, aceita ou devolve, conduz a reunião, gere estrutura e contas de Chefe e Apoio | Nunca vê ações internas; sempre existe um Diretor ativo |
| Apoio | Igual ao Diretor, exceto Estrutura (salvo `acesso_configuracao`) | Decide pedidos de prazo só dentro de reunião em andamento; não vê internas; não registra diário; não vê atualizações da equipe |
| Chefe (titular) | Age na própria seção e subordinadas; envia a atualização; cadastra equipe; valida o que delega | Só mexe na própria árvore |
| Chefe suplente | Mesmos poderes do titular na seção e herda `ver_outros_centros` e `acesso_configuracao` do titular | Não edita, não muda prazo nem exclui o que o titular criou (assimetria deliberada) |
| Membro | Lê a árvore da seção; age no que é atribuído a ele ou criado por ele | Não atribui, arquiva, redireciona, pede prazo, valida nem vê atualização, reuniões da organização ou estrutura |
| Consulta | Só lê ações e tarefas de todos os Centros | Sem internas, sem atualizações; qualquer rota fora da lista fechada responde 403 |
| Administrador | Tudo dentro da empresa, inclusive internas e contas; nasce só por comando de linha | Se vinculado à Diretoria Adjunta, age também como chefe dela |
| Plataforma | Cria e gerencia empresas | Não lê dados de negócio; só `/bootstrap` e `/plataforma/*` |

## 2. Dados pessoais envolvidos

- Nome, e-mail institucional e perfil das contas; senha tratada pelo provedor de autenticação (Supabase Auth); sessão HttpOnly guardada por hash.
- Assinaturas de notificação por aparelho (`push_assinaturas`), que saem com a conta.
- Autoria de ações, tempo, comentários, impedimentos, registros do diário, presença em reuniões e atualizações: dados de trabalho identificados por pessoa, que formam histórico e **bloqueiam a exclusão da conta** (Desativar preserva a autoria).
- Produtividade por pessoa: só Diretor, Administrador e chefe da unidade.
- Contagem de uso das telas (`uso_telas`): anônima, sem pessoa.
- Mensagens de notificação nunca levam dados das ações; a atualização congelada nunca contém ações internas.

---

## 3. Épico AP: Ações e prazos

**AP-01** Como chefe, quero criar uma ação com título, detalhamento, prazo, prioridade e esforço, para registrar o trabalho da seção.
- Dado um chefe autenticado, quando cria uma ação sem prazo, então o servidor recusa (400) e informa que o prazo é obrigatório.
- Dado um chefe, quando cria a ação com prazo, então ela nasce `a_fazer`, na própria seção, e ele é o autor.
- Dado um chefe, quando tenta criar ação em seção fora da própria árvore, então recebe 403.

**AP-02** Como Diretor ou Apoio, quero direcionar uma ação a "todos os Centros" ou a seções escolhidas, para cobrar o trabalho de várias seções de uma vez.
- Dado um direcionamento com prazo para 3 seções, quando é salvo, então são criadas 3 ações, uma por seção, ligadas à mesma diretriz, todas `nova` para a seção.
- Dado "todos os Centros", quando salvo, então a Diretoria Adjunta não recebe (não é Centro).
- Dado um direcionamento sem prazo, então é recusado.
- Dado que as seções alvo (ou subseções) têm ação em aberto com o mesmo prazo, quando o usuário confirma, então a tela mostra a lista e oferece "Direcionar mesmo assim"; o servidor não bloqueia.
- Dado o Diretor Adjunto (Administrador vinculado à Diretoria Adjunta), quando tenta direcionar para a própria seção, então é recusado.

**AP-03** Como Diretor, Apoio ou Administrador, quero acrescentar seções a um direcionamento já feito, para incluir quem faltou sem recriar a ação.
- Dado uma diretriz existente, quando acrescenta uma seção nova, então ela recebe a mesma ação (título, detalhamento, prioridade) e as seções que já tinham não mudam.
- Dado que o prazo da diretriz já passou, quando acrescenta, então um novo prazo é obrigatório.
- Dado "todos os Centros" que ganha seção, então a diretriz passa a `especificos`.

**AP-04** Como chefe com subseções ativas, quero direcionar ações às minhas subseções, para distribuir trabalho dentro da minha árvore.
- Dado um chefe cuja seção tem subseções ativas, então o item "Direcionar ação" aparece; sem subseções, não aparece.
- Dado "todas as subseções", então valem as diretamente abaixo da seção; ao escolher, vale qualquer subseção da árvore, nunca a própria seção nem outro Centro.
- Dado o direcionamento salvo, então cada subseção recebe uma ação `nova` e quem direcionou já nasce ciente.
- Dado o Diretor ou o Apoio, então não veem esses direcionamentos em "Últimas ações direcionadas".

**AP-05** Como responsável pela ação, quero mudar o status só por transições permitidas, para manter o fluxo coerente.
- Dado `a_fazer`, quando pede `em_andamento`, então muda; quando pede `concluida` ou `bloqueada`, então recusa.
- Dado `em_andamento`, quando pede `bloqueada`, `concluida` ou `a_fazer`, então muda (concluir sujeito a AP-06).
- Dado `bloqueada`, quando pede `em_andamento`, então muda; qualquer outro destino é recusado.
- Dado `concluida`, quando pede `em_andamento`, então reabre; qualquer outro destino é recusado.
- Dado a primeira ida a `em_andamento`, então grava `iniciada_em`.

**AP-06** Como responsável, quero que concluir exija tempo registrado, para que toda entrega tenha esforço medido.
- Dado uma ação em andamento sem tempo, quando tenta concluir, então recebe 422.
- Dado tempo total maior que 0 minutos, quando conclui, então passa a `concluida` e os impedimentos abertos são resolvidos.
- Dado uma ação concluída, quando alguém tenta lançar tempo ou registro no diário, então recebe 409; reabrir libera de novo.
- Dado uma ação que volta a `a_fazer`, então todo o tempo é excluído e um comentário informa a quantidade excluída; a tela mostra quanto antes de confirmar.
- Dado tarefas ou registros, então eles não substituem o tempo nem mudam a regra de concluir.

**AP-07** Como chefe ou membro executor, quero registrar e resolver impedimentos, para sinalizar o que trava a ação.
- Dado uma ação em andamento, quando registro impedimento, então ele nasce aberto; `critico` e `apoio` são opcionais.
- Dado uma ação que não está em andamento, quando uso "bloquear", então é recusado; "retomar" volta `bloqueada` a `em_andamento`.
- Dado um impedimento, quando tento editá-lo ou excluí-lo, então não há rota para isso (só resolver e registrar outro).
- Dado Diretor, Apoio ou Administrador, então também registram e resolvem, exceto em ações internas (Diretor e Apoio não as veem).
- Dado a ação excluída, então os impedimentos dela são apagados.

**AP-08** Como quem executa, quero registrar pontos de atenção, para destacar o que merece cuidado sem travar a ação.
- Dado um ponto ativo, quando inativo ou reativo, então grava situação, quem e quando; descrição não é editada nem excluída.
- Dado um ponto de atenção, então não muda status, semáforo nem a regra de concluir.
- Dado ação arquivada ou encerrada, então não recebe nem altera pontos.

**AP-09** Como quem executa, quero decompor a ação em tarefas com data e responsável, para organizar o trabalho.
- Dado tarefas, então são listadas por data, as sem data no fim.
- Dado tarefa com data passada e não feita, então vem marcada atrasada (só destaque; não muda semáforo nem status).
- Dado um responsável de tarefa fora da seção da ação, seções acima ou subseções, então o servidor recusa.
- Dado o membro dono da tarefa em ação de outra pessoa, quando marca como feita, então é permitido; editar ou excluir não.
- Dado Diretor ou Apoio, então só veem tarefas.
- Dado uma ação encerrada pelo Diretor, então tarefas ficam bloqueadas.

**AP-10** Como chefe ou membro, quero pedir novo prazo de ação criada por outra pessoa, para renegociar com quem demandou.
- Dado uma ação criada por outra pessoa, quando tento mudar o prazo direto, então é recusado; só por pedido.
- Dado o pedido com justificativa, quando o Diretor decide, então o prazo muda e `acao_prazos` grava anterior, novo, quem e quando.
- Dado o Apoio, quando decide fora de reunião em andamento, então é recusado.
- Dado o autor, quando edita o prazo, então vale direto enquanto a ação está em curso e o histórico grava `origem = edicao`.
- Dado o membro, então não pede prazo.

**AP-11** Como autor, quero editar, mudar o prazo e excluir minha ação dentro de limites, para corrigir sem apagar histórico.
- Dado uma ação ainda não apresentada em reunião, quando o autor edita título ou detalhamento, então vale e um comentário "Ação editada" registra a mudança.
- Dado uma ação apresentada, então título e detalhamento não são editados, salvo a descrição única de ação sem detalhamento.
- Dado uma ação concluída ou apresentada, então ninguém a exclui, nem o Administrador.
- Dado a ação demandada por chefe, então quem recebe não edita, não muda o prazo nem arquiva ou exclui.
- Dado o suplente, então não edita as ações criadas pelo titular, mas o titular edita as do suplente.

**AP-12** Como chefe ou gestão, quero redirecionar uma ação a outra seção, para corrigir o destino sem perder histórico.
- Dado uma ação em curso, quando a gestão redireciona a qualquer seção ativa, então o histórico acompanha e um comentário registra origem, destino e motivo.
- Dado um chefe, então redireciona só para a própria seção ou subseções.
- Dado ação concluída, encerrada ou arquivada, ou seção que já recebeu a mesma diretriz, então é recusado.
- Dado o membro, então não redireciona.

**AP-13** Como chefe, quero ver o que chegou para minha seção e saber que foi visto, para não perder ação nova.
- Dado uma ação vinda de fora (diretriz, seção acrescentada, criada pela gestão, redirecionamento), então fica `nova` para os chefes que enxergam a seção até que cada um a abra.
- Dado a primeira abertura, então grava a ciência (`acao_vistas`) sem contar como movimentação.
- Dado a gestão, então vê a ciência por seção em "Últimas ações direcionadas".
- Dado conta com ciência registrada, então não é excluída (Desativar).

**AP-14** Como chefe, quero saber quais ações estão sem movimento, para cobrar quem está parado.
- Dado ação em curso sem gravação há 7 dias ou mais, então vem marcada "sem movimento".
- Dado qualquer gravação em `/api/acoes/:id/...` bem-sucedida, então renova `movimentada_em`.
- Dado a marca, então não muda semáforo, status nem prazo.

**AP-15** Como chefe de subseção, quero ações internas, para tratar assuntos que não devem subir ao Diretor.
- Dado uma ação interna, então Diretor e Apoio nunca a veem (nem listagem, detalhe, relato, painel ou diário), só contagens.
- Dado a atualização congelada, então nunca contém ações internas.
- Dado a Consulta, então não vê internas.
- Dado chefe e membro da árvore, e Administrador, então as veem.

**AP-16** Como autor, quero marcar demanda de entidade externa, para destacar a origem sem exigir aceite do Diretor.
- Dado a marca, então o nome é obrigatório (até 120 caracteres); sem nome, é recusado.
- Dado a marca, então a ação fica visível ao Diretor (nunca interna), com selo, e não muda semáforo.
- Dado ação vinda de diretriz, então a marca não pode ser mudada.
- Dado o Diretor, então filtra por origem "entidade externa".

**AP-17** Como chefe, quero atribuir um responsável único, para saber quem executa.
- Dado ação em curso, quando o chefe escolhe responsável entre chefes e membros da seção e subseções, então grava e comenta "Responsável: X → Y"; outro nome é recusado.
- Dado ação atribuída a uma pessoa, então ela a vê e executa mesmo se a ação estiver numa seção fora da árvore dela.
- Dado que a gestão tenta atribuir, então não pode.
- Dado a atribuição, então a ação chega `nova` para o responsável.

**AP-18** Como chefe ou membro, quero buscar e filtrar Minhas ações, para achar o que precisa de mim.
- Dado a busca, então todas as palavras devem casar, sem acento, em título, detalhe, responsável e seção.
- Dado os atalhos de atenção, então mostram contagem e só aparecem os que têm ações; vários atalhos formam união.
- Dado o painel Filtros, então cada opção traz a contagem considerando os outros filtros e some se estiver zerada, salvo se escolhida.
- Dado a ordenação, então a escolha persiste no navegador.

### Perguntas em aberto (AP)
1. "Em curso" (usado em semáforo, prazo e atraso) inclui `a_fazer`, `em_andamento` e `bloqueada`? Confirmar.
2. De `bloqueada`, o responsável pode ir direto a `concluida` ou `a_fazer`? A tabela atual diz que não. É intencional?
3. O membro pode criar ações para si? Tutorial e regras citam "criado por ele", mas a política de rotas do Membro não foi conferida.
4. Ação reaberta (`concluida` para `em_andamento`) mantém tempo e `iniciada_em`? Não está dito.
5. Tempo lançado ao registrar no diário também conta no total; há limite de tempo por registro ou por dia?
6. Quem arquiva e desarquiva (chefe, gestão)? O arquivamento é permitido para ação em curso?
7. Limite de títulos, detalhamento e comentários além do que o servidor já valida não está documentado.

---

## 4. Épico VA: Validação e aprovação em cadeia

**VA-01** Como chefe, quero validar ou devolver a ação que atribuí a um membro, para garantir a qualidade antes de dar por pronta.
- Dado uma ação atribuída por chefe a um membro e concluída, então fica `aguardando_validacao = chefe`.
- Dado o chefe (titular ou suplente), quando valida, então fica pronta; quando devolve com motivo, então volta e o motivo é gravado, e `devolucoes` soma 1.
- Dado devolução sem motivo, então é recusada.
- Dado o membro, então não valida.

**VA-02** Como Diretor, quero aceitar ou devolver as ações que demandei, para fechar o ciclo da demanda.
- Dado ação demandada pelo Diretor (diretriz ou "Demanda do Diretor") e concluída, então o Diretor aceita ou devolve com motivo.
- Dado ação criada pela própria seção, interna, ou de demanda externa sozinha, então fica pronta ao concluir e o Diretor não aceita nem devolve.

**VA-03** Como Diretor, quero aceitar só depois da validação do chefe, quando as duas valem.
- Dado ação demandada pelo Diretor e delegada a membro, quando o membro conclui, então primeiro o chefe valida; antes disso o Diretor não aceita.
- Dado a devolução pelo Diretor, então recomeça a validação do chefe.

**VA-04** Como Diretor, quero que cada chefe entre quem executou e a seção da ação aprove em ordem, para ter confiança de que o trabalho foi revisto em toda a linha.
- Dado demanda do Diretor ao Centro, atribuída por ele a um membro da subseção, e concluída, então a cadeia é fotografada: primeiro o chefe da subseção, depois o do Centro, depois o Diretor.
- Dado que um chefe fora da vez tenta validar, então recebe 403; o Administrador age em qualquer nível.
- Dado a devolução em qualquer nível, então a cadeia é apagada e recomeça.
- Dado o chefe da vez, então enxerga a ação mesmo que ela esteja numa seção acima da dele, e ela entra na contagem "aguardando sua validação" só dele.
- Dado o chefe da seção executando ele mesmo, então não há cadeia e o Diretor aceita direto.
- Dado ação concluída antes da migração, sem linhas de cadeia, então segue a regra antiga.
- Dado nível sem chefe cadastrado, então o nível é ignorado.

**VA-05** Como chefe que direcionou à subseção, quero aceitar ou devolver o que demandei, para fechar o ciclo na minha seção.
- Dado ação direcionada por chefe e concluída, então fica `aguardando_validacao = demandante` e só o titular ou suplente da seção demandante aceita ou devolve.
- Dado a subseção que atribuiu a um membro, então a validação do chefe da subseção vem antes do aceite do demandante.
- Dado o Diretor, então não aceita nem devolve essas ações.

**VA-06** Como responsável, quero que mudar status, reabrir ou trocar o responsável recomece a validação, para que o aceite reflita o estado atual.
- Dado ação validada, quando é reaberta ou muda o responsável, então a validação do chefe recomeça e as linhas da cadeia são refeitas.

### Perguntas em aberto (VA)
1. Se um chefe da cadeia é desativado ou trocado depois da fotografia, quem aprova em seu lugar? (O suplente aprova; sem suplente, não está dito.)
2. A ação direcionada por chefe a várias subseções encadeadas (neto) tem cadeia de aprovação intermediária ou só a validação de quem atribuiu a membro?
3. Há prazo máximo para o chefe aprovar, com lembrete ou escalonamento? Hoje não existe.
4. O Administrador que valida "em qualquer etapa" fica identificado no histórico como Administrador? Confirmar para auditoria.

---

## 5. Épico AS: Atualização semanal e semáforo

**AS-01** Como todos os perfis, quero que a semana vá de terça a segunda, com fechamento na segunda às 18h, para que prazos e relatos usem a mesma régua.
- Dado `SGC_NOW` = terça 2026-09-22 09:30 e reunião às 10h, então a referência é 22/09.
- Dado terça depois das 12h (hora de corte configurável), então a referência passa para a terça seguinte (29/09).
- Dado reunião adiada, então a "semana" é a data da reunião e o fechamento continua na véspera, 18h.
- Dado periodicidade quinzenal, então as janelas de concluídas e programadas usam o intervalo.
- Dado reunião em andamento, então não é possível mudar a data da reunião.
- Dado o código das regras, então não usa `new Date()` direto, só `agora()`, e o fuso é America/Bahia.

**AS-02** Como Diretor, quero um semáforo por seção, para ver de longe onde agir.
- Dado ação atrasada (prazo anterior a hoje e não concluída) ou impedimento crítico aberto em ação em curso, então vermelho.
- Dado atualização não enviada, ou ação vencendo em até 2 dias, e nenhuma condição vermelha, então amarelo.
- Dado nenhuma das condições, então verde.
- Dado tarefa atrasada, ponto de atenção, ação sem movimento ou esforço, então não alteram a cor.
- Dado a interface, então cor sempre acompanha forma e texto (Crítico, Atenção, Em dia).

**AS-03** Como Diretor, quero que a cor do cartão considere as subseções, para não esconder problema embaixo.
- Dado um Centro verde e uma subseção vermelha, então o cartão do Centro é vermelho (vale a pior).
- Dado a subseção, então nunca é cartão e soma no cartão acima; a Diretoria Adjunta não herda as ações dos Centros abaixo dela.
- Dado ação interna de subseção em atraso, então conta para a cor, mas só contagem aparece ao Diretor.

**AS-04** Como chefe, quero que a atualização venha montada pelo servidor, para não digitar o que o sistema já sabe.
- Dado a reunião de 22/09, então concluídas = de 15/09 a 21/09; programadas = de 22/09 a 29/09; atrasadas = prazo anterior a hoje e não concluídas; impedimentos = os abertos em ações em curso.
- Dado "vencem antes da reunião", então aparece só na tela do chefe, fora da cópia congelada.
- Dado uma ação alterada depois do envio, então a tela mostra "desatualizada".

**AS-05** Como chefe, quero enviar a atualização com observações, para informar a reunião.
- Dado o envio, então o servidor recalcula, congela a cópia versionada (`secao + semana + versao`) e mantém o histórico das versões.
- Dado o corpo do envio, então só `semana` e `observacoes` (até 600 caracteres) são aceitos; listas do cliente não prevalecem.
- Dado a cópia congelada, então nunca contém ações internas, só contagens.
- Dado novo envio, então cria nova versão; o semáforo deixa de contar "não enviada" para a semana.

**AS-06** Como chefe, quero poder corrigir a atualização depois do fechamento, para não ficar travado por erro.
- Dado segunda 18h01, quando o chefe envia, então o servidor aceita (não há trava automática); a seção, porém, ficou amarela até o envio.

**AS-07** Como Administrador, quero excluir uma versão da atualização, para corrigir envio de teste ou por engano.
- Dado uma versão, quando excluída, então a anterior volta a valer; se era a única, a seção volta a pendente.
- Dado outro perfil, então recebe 403.

**AS-08** Como chefe, quero ver o que falta antes da reunião, para agir a tempo.
- Dado o card "Sua semana", então lista atualização, atrasadas, ações novas, validações e vencimentos antes da reunião, com `urgente` (menos de 24 h para o fechamento) e `encerrado` (prazo regular passou).
- Dado sexta 15h até a reunião, e atualização não enviada, então a faixa de aviso aparece nas telas com trilho (exceto Início e Atualização); só chefe e Administrador com seção.
- Dado a reunião de cada ação, então o alerta diz qual reunião e qual data, conforme a origem da cobrança (Diretor ou entidade externa para a organização; equipe para a equipe; as duas, a mais próxima).

**AS-09** Como chefe que reúne a equipe, quero a atualização das seções subordinadas, para preparar minha reunião.
- Dado seção com chefe acima, então relata para a reunião dele, com fechamento na véspera, 18h, e agenda própria.
- Dado essa atualização, então leva também as ações internas (o chefe acima as enxerga).
- Dado passado o fechamento sem envio, então a seção fica em atenção no Modo Reunião da equipe.

### Perguntas em aberto (AS)
1. Os limiares do semáforo (2 dias; critério de crítico) estão marcados como "ainda a validar com o Diretor". Foram validados?
2. A ausência de trava após segunda 18h e a falta de fechamento automático são definitivas ou serão substituídas pelo fechamento automático listado na fase 2?
3. Há ressalva sobre o corte "terça depois das 12h": vale para todas as empresas ou só configuração padrão?
4. A "atualização não enviada" é por semana da reunião ou por data de fechamento? Em reunião quinzenal, a semana intermediária fica amarela?
5. Impedimento crítico de ação não em curso (concluída ou arquivada) nunca deixa vermelho: confirmar.

---

## 6. Épico PG: Painel, gestão e produtividade

**PG-01** Como Diretor ou Apoio, quero o Painel da semana em ordem de necessidade, para decidir onde olhar primeiro.
- Dado as unidades de acompanhamento, então cada uma é um cartão, críticas primeiro, com o motivo principal (impedimento crítico, atraso, atualização pendente, prazo chegando, sem pendências).
- Dado os quatro números fixos (atrasadas, vencem em 2 dias, pedidos de prazo, sem movimento 7+), então zero fica apagado.
- Dado seção fora da reunião, então continua no Painel com a marca "fora da reunião".
- Dado `pior_atraso_dias`, então só a contagem de dias aparece, nunca o título de ação interna.
- Dado a pauta impressa, então existe como plano B.

**PG-02** Como chefe, quero o Painel de gestão, para saber o que precisa de mim hoje.
- Dado o painel, então é só leitura e responde as cinco perguntas na ordem: o que precisa do chefe, fluxo e horizonte, entregas por semana (8 janelas de 7 dias), carga por pessoa e pontos de conversa.
- Dado "carga alta", então os limites (3 em andamento, 6 em aberto) são sugestão de gestão, não regra.
- Dado a leitura por pessoa, então serve para conversar, não para ranquear.
- Dado o membro, Consulta, Diretor e Apoio, então não têm essa tela.

**PG-03** Como Diretor, Apoio, Administrador ou chefe, quero a produtividade das unidades, para comparar com o período anterior.
- Dado o período de N dias, então compara com o anterior de mesma duração: entregas (pontos 1, 2, 3; sem estimativa vale 2), pontualidade, retrabalho, tempo de ciclo, dedicação e carga.
- Dado quem consulta, então só soma ações que ele enxerga; Diretor e Apoio recebem apenas a contagem de ocultas.
- Dado a visão por pessoa, então só Diretor, Administrador e o chefe da unidade; Apoio, membro e Consulta recebem 403.

**PG-04** Como Diretor ou Administrador, quero saber quais telas são usadas, para decidir o que simplificar, sem identificar pessoas.
- Dado uma abertura de tela, então o servidor soma 1 por empresa, dia, tela, perfil e versão, sem guardar a pessoa.
- Dado nome de tela fora do padrão, então 400.
- Dado `GET /api/uso`, então só Diretor e Administrador; período padrão de 28 dias, no máximo 366.
- Dado a Plataforma, então não conta.

### Perguntas em aberto (PG)
1. O Apoio deve ver o Painel de gestão do chefe? As fontes dizem que é só do chefe.
2. O que acontece com as unidades quando o período de comparação não tem dados (primeira semana)?
3. Quem define os limites de carga por pessoa, e podem mudar por empresa?
4. Há a retenção ou descarte para os dados de uso?

---

## 7. Épico RA: Reuniões, atas e combinados

**RA-01** Como Diretor ou Apoio, quero iniciar ou retomar a reunião, para conduzi-la na TV.
- Dado nenhuma reunião em andamento, quando clica em "Iniciar reunião", então cria uma `em_andamento` com a conferência (seções sem atualização, pedidos de prazo, combinados).
- Dado uma reunião em andamento, quando recarrega ou inicia de novo, então volta como "Retomar reunião", sem abrir outra.
- Dado o membro e a Consulta, então não iniciam.

**RA-02** Como Diretor, quero o Modo Reunião, para apresentar cada seção na TV.
- Dado as setas do teclado, então a ordem é combinados, visão geral, uma tela por seção (somente as seções na reunião).
- Dado o cartão, então ação e decisão são editadas ao vivo; a ficha abre o mesmo diálogo do resto do sistema.
- Dado o semáforo, então tem forma e texto, não só cor.
- Dado ação interna, então não aparece.

**RA-03** Como Diretor, Apoio ou Administrador, quero registrar decisões, informes e presença, para compor a ata.
- Dado reunião em andamento, então decisão pode ser criada, editada e excluída; fora de `em_andamento`, é recusado.
- Dado o informe e a presença, então entram na ata ao encerrar.

**RA-04** Como Diretor, quero encerrar a reunião e gerar a ata, para formalizar o que foi tratado.
- Dado `em_andamento`, quando encerra, então fica `rascunho` com a ata gerada; as ações dos cartões ficam marcadas como apresentadas (a data da primeira reunião não muda se reabrir e encerrar de novo).
- Dado a ata, então inclui impedimentos críticos em aberto, mas não os combinados.
- Dado `rascunho`, quando reabre, então volta; de `enviada`, não reabre.

**RA-05** Como Diretor, Apoio ou Administrador, quero editar, enviar e excluir a ata, para entregá-la aos chefes.
- Dado rascunho, quando "Enviar ata", então fica `enviada`; a ata pode ser editada também depois de enviada.
- Dado reunião encerrada, quando exclui, então apaga as decisões e desvincula ações e pedidos, que permanecem.
- Dado a marcação leve (`**negrito**`, `*itálico*`, listas), então o texto é escapado antes e nunca vira HTML.
- Dado "Baixar PDF", então o PDF é gerado no navegador em A4, margens de 2,5 cm à esquerda e 2 cm nas demais, com numeração e data no rodapé.

**RA-06** Como Diretor, quero registrar combinados que valem por mais de uma reunião, para acompanhá-los até cumprir.
- Dado um combinado, então pode ser criado, editado e reordenado, mas nunca excluído, só arquivado.
- Dado mais de 7 ativos, então a tela avisa.
- Dado a frequência (`sempre`, `primeira_do_mes`, `quando_mudarem`), então a abertura da reunião obedece.
- Dado a reunião, então guarda cópia (`combinados_snapshot`).

**RA-07** Como chefe, quero sugerir revisão da ata enviada, para corrigir o que foi registrado.
- Dado ata enviada e chefe que participou, quando sugere, então a sugestão fica pendente; o Diretor decide e a revisão é versionada.

**RA-08** Como chefe, quero conduzir a reunião da minha equipe com a mesma estrutura, para ter ritmo próprio.
- Dado chefe com equipe, quando inicia, então cria reunião da seção com os participantes da árvore (uma em andamento por seção); seção sem equipe é recusada.
- Dado o Modo Reunião da equipe, então apresentam as seções subordinadas, nunca a do próprio chefe.
- Dado encerrar, então gera ata em rascunho; só o chefe conduz.
- Dado a ata enviada, então leem quem esteve presente, o chefe de seção acima e o Administrador; Diretor e Apoio não leem.
- Dado combinados, agenda e cabeçalho da seção, então existem em nível de seção, e valem os da instituição se a seção não definiu.

**RA-09** Como Diretor, quero configurar rotina e cabeçalho da ata, para a reunião refletir como o órgão trabalha.
- Dado dia, hora, periodicidade (7 ou 14) e data da próxima reunião, então as janelas da atualização usam o intervalo.
- Dado o chefe, então configura a instância equipe; o Diretor, a organização.
- Dado o cabeçalho e os brasões, então valem por empresa; sem brasão salvo, só a Empresa 1 usa o da PMBA.

**RA-10** Como Diretor ou Administrador, quero tirar uma seção da reunião, para não poluir a pauta.
- Dado `na_reuniao = 0`, então a seção e suas subseções saem dos cartões, da pauta e da ata, mas continuam no Painel.

### Perguntas em aberto (RA)
1. O "envio real da ata" (e-mail) está na fase 2; hoje "Enviar ata" apenas muda a situação e libera a leitura no sistema? Confirmar.
2. Quem pode reabrir uma reunião encerrada há muito tempo, e há prazo?
3. O Apoio pode excluir a ata? As fontes dizem que Diretor, Apoio e Administrador podem.
4. Como fica a reunião da equipe se o chefe estiver ausente: o suplente conduz? (O suplente tem os mesmos poderes.)
5. Presença e sugestões estão descritas em `REUNIOES.md`, que não foi lido para este retrato.
6. Lembretes por push da reunião da equipe não existem: ficarão fora do escopo?

---

## 8. Épico AG: Agenda

**AG-01** Como qualquer perfil (inclusive Consulta), quero uma agenda mensal, para ver prazos por dia.
- Dado o mês, então cada dia é um botão com descrição por extenso, navegável por setas.
- Dado a marca, então círculo = ação, quadrado = tarefa, e só fica vermelha se a própria ação ou tarefa está atrasada.
- Dado clique no dia, então o painel mostra ações (pelo prazo) e tarefas (pela data); "Tarefas sem data" fica recolhida no fim.
- Dado a faixa "N itens atrasados", então abre a lista das atrasadas.

**AG-02** Como chefe, membro ou Administrador com seção, quero "Só o que é meu", para focar no que é meu.
- Dado "Só o que é meu", então mostra as tarefas atribuídas a mim em qualquer ação e as ações da própria seção (para o chefe, sem as de subseções ou de outras seções); para o membro, as ações que ele executa.
- Dado Diretor, Apoio, Administrador sem seção e Consulta, então não têm "Só o que é meu" e podem filtrar por seção.
- Dado "Só o que é meu" ativo, então o filtro Seção fica desativado.
- Dado tarefa atribuída a mim em ação de outra seção, então aparece só como informação, sem abrir a ação (`acao_visivel: false`).

**AG-03** Como quem pode marcar a tarefa, quero marcá-la direto na agenda, para ganhar tempo.
- Dado `pode_marcar` verdadeiro (chefe, Administrador, membro dono da tarefa ou da ação), então a marca grava; senão, o controle não aparece.
- Dado clique na ação, então abre a ficha comum.

### Perguntas em aberto (AG)
1. Há como limite de itens por dia ou paginação para meses com muita carga? Não descrito.
2. O estado (mês, dia, filtros) só em memória é definitivo, ou deve persistir?

---

## 9. Épico DP: Diário de progresso

**DP-01** Como quem executa a ação, quero registrar andamento, para deixar uma linha do tempo do trabalho.
- Dado o registro, então leva texto (até 1000 caracteres), tipo (andamento, entrega, impedimento, observação), data do trabalho (até 60 dias atrás, nunca futura) e, opcionalmente, referência, tarefa, tempo e "concluir a tarefa".
- Dado o registro com tempo, então o tempo entra também no total da ação, na data do trabalho.
- Dado o registro, então renova `movimentada_em` e não muda status, semáforo nem regra de concluir.
- Dado o tipo "impedimento", então só documenta: não cria impedimento nem bloqueia.
- Dado o membro com só uma tarefa, então registra apenas sobre a tarefa dele, sem tempo.

**DP-02** Como autor, quero retificar um registro, para corrigir sem apagar.
- Dado um registro, então não há edição; a retificação cria outro, e o anterior fica marcado.

**DP-03** Como autor ou quem executa, quero excluir um registro com confirmação, para remover o que foi lançado por engano.
- Dado o autor ou quem executa, então exclui com confirmação; o tempo lançado junto permanece no total.
- Dado Diretor e Apoio, então não excluem.
- Dado ação encerrada ou arquivada, então não exclui.
- Dado ação concluída, então a exclusão do próprio registro continua valendo.

**DP-04** Como Diretor ou Apoio, quero ler o diário na ficha, sem poder registrar, para acompanhar sem interferir.
- Dado ação não interna, então o diário é lido; ação interna, não.
- Dado a ação concluída, encerrada ou arquivada, então `pode_registrar_diario` é falso e o registro responde 409.

**DP-05** Como chefe, quero excluir uma tarefa sabendo o impacto, para não perder registros sem aviso.
- Dado uma tarefa com registros, quando excluo, então a tela informa a quantidade e pede confirmação; os registros que a apontam são excluídos.

**DP-06** Como chefe ou membro, quero "Meu diário" e "Diário da seção", para revisar o que foi feito por dia.
- Dado o período padrão de 7 dias (máximo 92; fora disso 400) e até 500 registros (marca `truncado`), então lista por dia com filtros por pessoa, ação e tipo e "Copiar resumo".
- Dado o membro, então só tem o dele; o escopo da seção responde 403.
- Dado Diretor, Apoio e Consulta, então não têm a tela.

**DP-07** Como chefe, quero sugestões de destaques na atualização, para ganhar tempo.
- Dado "Sugerir destaques do diário", então o texto montado inclui entregas, impedimentos, andamentos e observações da janela da semana, nunca de ação interna não compartilhada; o chefe revê e edita.

**DP-08** Como chefe, quero um lembrete suave de ação sem registro, para não esquecer de documentar.
- Dado ação em andamento sem registro há 7 dias ou mais, então o Início informa; sem push, e-mail ou efeito em semáforo, status ou "sem movimento".

### Perguntas em aberto (DP)
1. Registro em ação interna com "compartilhada": o que significa "ação interna não compartilhada"? As fontes só citam o termo.
2. O membro pode ver o diário de colegas na ficha da ação da seção (leitura)? Não descrito.
3. O limite de 60 dias para trás é definitivo?

---

## 10. Épico AN: Avisos e notificações

**AN-01** Como Diretor ou Administrador, quero publicar um aviso com período, para comunicar algo importante aos chefes.
- Dado um aviso, então exige `data_fim`, nunca no passado; `data_inicio` opcional.
- Dado vários avisos, então aparece no máximo um: o vigente de maior id, no Início do chefe e da Diretoria Adjunta.
- Dado o Apoio, então não cria, edita nem exclui; a exclusão é definitiva.
- Dado qualquer perfil, então `GET /api/avisos/atual` responde.

**AN-02** Como Diretor, Apoio, Chefe ou Administrador, quero ativar notificações no celular, para receber lembretes.
- Dado o aparelho, quando ativo, então a assinatura é guardada; sai com a conta.
- Dado iPhone, então só funciona com o app instalado.
- Dado a notificação, então nunca leva dados das ações.

**AN-03** Como chefe, quero lembretes antes do fechamento, para não perder o prazo.
- Dado `lembrete` (4 dias antes da reunião, 15h, sexta), então chefes sem atualização recebem.
- Dado `ultimas_horas` (véspera, 12h), então chefes que ainda não enviaram recebem.
- Dado `fechamento` (véspera, 18h), então o topo da empresa recebe o resumo de quem ficou pendente.
- Dado cada pessoa e tipo, então recebe uma vez por semana (`lembretes_enviados`).
- Dado `SGC_LEMBRETES_CANAL` vazio ou `ensaio`, ou `?ensaio=1`, então só calcula, sem enviar.

**AN-04** Como chefe, quero ver o lembrete com o app aberto, para não depender de agendador.
- Dado o app aberto, então verifica ao entrar, a cada 5 minutos e ao voltar para a aba; mostra faixa e, se permitido, notificação do aparelho, na mesma regra de uma vez por semana (`modo = app`).

**AN-05** Como operador, quero a rota interna de lembretes protegida, para disparar por agendador externo.
- Dado ausência de `SGC_CRON_SECRET`, então a rota não existe.
- Dado `Authorization: Bearer` inválido, então recusa.

### Perguntas em aberto (AN)
1. Sem e-mail é decisão do proprietário; a fase 2 ainda prevê e-mail (sexta 15h e envio da ata)? Reconciliar.
2. "Aviso" como banner e "notificação" no celular estão separados no glossário; a notificação "Chegou uma ação nova" existe? Não descrito.
3. O Membro e a Consulta recebem notificação? A lista de perfis com aviso não inclui Membro.

---

## 11. Épico ME: Estrutura, perfis, multiempresa e autenticação

**ME-01** Como usuário, quero entrar com e-mail e senha, para acessar só o que é do meu órgão.
- Dado conta ativa de empresa ativa, então o login cria sessão HttpOnly; o servidor descobre o órgão pela conta.
- Dado conta ou órgão inativo, então responde como senha errada.
- Dado tentativas repetidas, então há limite de tentativas; escritas exigem CSRF.
- Dado produção, então `x-user-id` nunca vale; o modo demonstração só fora de produção.
- Dado identidade, então nunca se vincula por e-mail, nem se confia em perfil enviado pelo cliente.

**ME-02** Como pessoa com senha definida por terceiros, quero ser forçada a trocar no primeiro acesso, para que só eu a conheça.
- Dado `trocar_senha`, então o sistema exige nova senha antes de continuar.

**ME-03** Como Diretor ou Administrador, quero gerir contas, para dar acesso certo a cada pessoa.
- Dado o Diretor, então cria Chefe e Apoio; o Administrador também cria Diretor e contas Consulta.
- Dado o último Diretor ativo, então não pode ser desativado, removido ou rebaixado.
- Dado Administrador e Plataforma, então só nascem por `admin:criar` e `plataforma:criar`; a API não os cria nem promove.
- Dado conta com histórico (ações, tempo, comentários, registros, ciência, responsável por tarefa), então não é excluída; só Desativar.
- Dado excluir conta sem histórico, então apaga também a conta de login remota.

**ME-04** Como Diretor ou Administrador, quero cadastrar suplente e liberar acessos, para dar continuidade e visibilidade.
- Dado um suplente, então é um segundo Chefe da mesma seção, não muda `chefe_id`, herda `ver_outros_centros` e `acesso_configuracao` do titular, mas só se o titular estiver ativo.
- Dado a interface, então mostra "Suplente de seção".
- Dado `ver_outros_centros` (só chefe), então o chefe lê as ações de todos os Centros, só leitura e sem internas.
- Dado `acesso_configuracao` (só Apoio e Chefe), então abre Seções, Reunião, Ata e Nomes das unidades, mas não contas e perfis.

**ME-05** Como chefe, quero cadastrar e gerir minha equipe, para dar acesso ao que é meu.
- Dado "Minha equipe", então cadastra membros e define Membro ou Suplente da própria seção (nunca titular, nunca na Diretoria Adjunta).
- Dado desativar, então preserva as ações com o nome da pessoa; redefinir senha não troca o e-mail.
- Dado excluir membro, então só quem nunca deixou histórico; senão, 409 orientando Desativar.

**ME-06** Como Consulta, quero ler as ações de todos os Centros, para acompanhar sem alterar.
- Dado a Consulta, então só chamam `GET` de bootstrap, ações, ação e tarefas, além de entrar, sair e trocar a senha; qualquer outra rota responde 403.
- Dado o detalhe, então vem `somente_leitura` sem nenhum controle.

**ME-07** Como Administrador, quero estruturar as seções em árvore, para refletir o organograma.
- Dado níveis configuráveis (2 a 6, padrão 3), então não é possível reduzir abaixo da profundidade atual.
- Dado o tipo, então Centro e Coordenação ficam no primeiro nível ou sob a Diretoria Adjunta (no máximo uma, sem chefe, só no primeiro nível); Subseção, sob qualquer seção.
- Dado a unidade de acompanhamento, então são Diretoria Adjunta, Centro e Coordenação; a Subseção nunca é cartão.

**ME-08** Como Administrador vinculado à Diretoria Adjunta, quero agir como chefe dela, para enviar a atualização da seção.
- Dado o vínculo, então "Início da seção" é a tela inicial, o acesso total continua e a atualização usa a seção dele.

**ME-09** Como operador da plataforma, quero criar empresas isoladas, para atender mais de um órgão.
- Dado a Plataforma, então só `/bootstrap` e `/plataforma/*` respondem; cria empresa e primeiro Diretor com senha provisória e troca obrigatória.
- Dado empresa desativada, então derruba as sessões.
- Dado qualquer consulta de tabela raiz, então filtra por `empresaAtual()`, vinda da conta, nunca do cliente.
- Dado seção, pai, chefe, responsável ou reunião de outra empresa, então a gravação é recusada.
- Dado a 2ª empresa, então só após a migração 23 (chaves únicas por empresa).

**ME-10** Como empresa, quero vocabulário próprio, para que o sistema use nossos nomes.
- Dado o vocabulário, então textos de tela e mensagens usam os nomes dos tipos e do topo (`oTopo()` ou `{topo:o}`), sem "Diretor" ou "Centro" fixos.
- Dado tipos opcionais (Coordenação de primeiro nível, Diretoria Adjunta), então formulários checam `usaTipo`.

### Perguntas em aberto (ME)
1. Qual o procedimento e a política para a Plataforma restaurar acesso (conta do Diretor bloqueada)?
2. Há política de senha, expiração de sessão e tempo de inatividade? As fontes remetem a `AUTENTICACAO.md`, que não foi lido.
3. O padrão `empresa_id = 1` ainda existe: qual o prazo para remoção?
4. Há exclusão de dados pessoais a pedido do titular (LGPD) quando a conta tem histórico? Hoje só Desativar.
5. O Membro tem um suplente? (Não: o suplente é um Chefe a mais.) Confirmar que não se deseja papel intermediário.

---

## 12. Épico CA: Celular e acessibilidade

**CA-01** Como chefe ou membro, quero usar o sistema no celular, para atualizar ações em movimento.
- Dado largura de até 760 px, então a lateral some; surgem barra de topo e abas inferiores (chefe: Início, Ações, Atualização, Agenda; gestão: Painel, Agenda, Ações, Prazos) e a folha "Mais".
- Dado diálogos, então viram folhas com rodapé fixo; alvos de toque de 44 px ou mais; campos de 16 px.
- Dado a tabela de ações, então vira lista com rótulos; a ação principal fica numa barra fixa acima das abas.
- Dado o computador, então nada disso aparece.

**CA-02** Como usuário, quero instalar o aplicativo, para acessá-lo como app.
- Dado `beforeinstallprompt`, então o botão "Instalar aplicativo" aparece; o service worker não faz cache.

**CA-03** Como usuário de leitor de tela ou teclado, quero telas sem barreiras, para usar sem mouse.
- Dado cada uma das 25 telas auditadas, então o axe não aponta violações.
- Dado texto secundário e cores do semáforo, então contraste mínimo de 4,5:1.
- Dado o semáforo, então sempre cor, forma e texto.

**CA-04** Como usuário no computador, quero recolher o menu, para ganhar espaço.
- Dado o botão `#menu-recolher` (`aria-expanded`), então o menu vira coluna de 68 px com ícones; o rótulo continua para leitor de tela; a escolha persiste no navegador.

**CA-05** Como usuário, quero um tutorial guiado, para aprender sem gravar dados.
- Dado o tutorial, então cada passo leva à rota e destaca o elemento; nunca grava dados nem abre diálogo modal; Esc fecha.
- Dado todos os perfis exceto Plataforma, então têm o botão; progresso só no navegador.

**CA-06** Como usuário, quero que o texto digitado nunca execute como página, para proteger a todos.
- Dado uma carga de HTML em qualquer campo de texto, então toda tela a exibe como texto (`esc()`).

**CA-07** Como Diretor, quero o Modo Reunião legível na TV, para ler à distância.
- Dado 1920x1080, então letras grandes e paleta escura própria com contraste legível na ficha e nos formulários.

### Perguntas em aberto (CA)
1. A "versão nova" (áreas e abas, único botão Nova ação) está em experimento: entra no escopo de requisitos ou só a versão atual?
2. Há requisitos de desempenho (ex.: tempo de resposta das rotas com N ações)? Há `npm run medir`, mas sem meta documentada.
3. O alvo de navegadores e versões suportadas não está definido.

---

## 13. Resumo de histórias por épico

| Épico | Histórias |
| --- | --- |
| AP Ações e prazos | 18 |
| VA Validação e aprovação em cadeia | 6 |
| AS Atualização e semáforo | 9 |
| PG Painel, gestão e produtividade | 4 |
| RA Reuniões, atas e combinados | 10 |
| AG Agenda | 3 |
| DP Diário de progresso | 8 |
| AN Avisos e notificações | 5 |
| ME Estrutura, perfis, empresas e autenticação | 10 |
| CA Celular e acessibilidade | 7 |
| **Total** | **80** |

## 14. Perguntas transversais prioritárias

1. Validar com o Diretor os limiares do semáforo (2 dias; critério de crítico), hoje marcados como "ainda a validar".
2. Definir se o fechamento da segunda 18h continuará sem trava e se o fechamento automático entra no escopo.
3. Confirmar a tabela de transições (sem `a_fazer` direto para `concluida`, sem `bloqueada` para `concluida`).
4. Definir o tratamento de chefe da cadeia de aprovação ausente, desativado ou trocado depois da fotografia.
5. Reconciliar "sem e-mail" com a fase 2 (lembrete e envio da ata por e-mail).
6. Definir política de dados pessoais (retenção, exclusão a pedido, base legal) para diário, produtividade por pessoa e histórico bloqueando exclusão.
7. Decidir se a "versão nova" faz parte dos requisitos atuais.
