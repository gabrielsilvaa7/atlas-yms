# Atlas YMS 1.24

O ATLAS registra a localização dos contêineres, organiza a fila do operador e acompanha as confirmações entre pátio e docas. A interface usa GitHub Pages. A API é um aplicativo da Web no Apps Script, vinculado a uma planilha privada do Google Sheets.

## Nível inicial da planta na versão 1.24

O Mapa do Pátio abre no nível 1 pelo menu e pela fila do operador. Limpar filtros também retorna ao nível 1. A busca por posições disponíveis e a atualização de dados mantêm o nível selecionado, inclusive a opção Todos os níveis. Quando o nível em exibição está cheio, a tela de alocação indica outro nível com vaga. A API permanece na versão 1.22.

## Planta de posições na versão 1.23

- A planta usa as mesmas coordenadas, inclinações e dimensões da vista superior do Pátio 3D. O centro da área de manobra fica livre. Cada pilha mostra o endereço e a cor do tipo de contêiner. Toque em uma posição ocupada para consultar o número e os detalhes, inclusive durante a escolha de uma posição pelo operador.
- O ícone de quatro cantos abre a planta em tela cheia. Use o mesmo botão ou Esc para sair. O seletor de nível permanece disponível. Em dispositivos sem suporte à tela cheia nativa, a planta ocupa a janela do navegador.
- Para selecionar por toque, use a lupa ou toque na miniatura sobre o setor desejado. No zoom, o lado menor de cada posição mede pelo menos 44 pixels CSS. As mesmas regras de ocupação, reserva, apoio e confirmação continuam válidas.
- Esta versão atualiza apenas a interface. Mantenha a API 1.22 e o esquema 16. A instalação não requer migração nem alteração das posições.

## Descarga e alocação na versão 1.22

- A fábrica e as docas 1 a 6 aceitam descarga integral. Em Movimentações, o administrador ou solicitante do pátio seleciona o contêiner com carga e confere o local na confirmação. O registro conserva o endereço e o histórico da carga. A baixa no SAP continua separada.
- Todas as docas podem receber contêineres carregados. O transbordo continua exclusivo da origem carregada na doca 3 para VIX ou operador logístico vazio na doca 4. Permanecem as restrições de entrada de vazios e os bloqueios por ocupação, reserva ou solicitação pendente.
- Cada nível tem 77 pilhas e os filtros conservam seus lugares. É possível ampliar e navegar pela miniatura quando a planta ultrapassa a largura da tela. O operador confirma o endereço completo antes de iniciar.
- A atualização da versão 1.21 mantém o esquema 16 e os endereços existentes. Preserve a implantação anterior, publique o servidor 1.22 na mesma URL e atualize o site. Essa atualização dispensa migração, renumeração e funções de configuração.

## Migração de instalações anteriores à versão 1.21

1. Prepare o novo `index.html`. A interface ainda pode ler o relatório antigo do esquema 15. Para liberar a descarga em todas as docas, publique a API 1.22 antes de atualizar o site.
2. Teste primeiro com uma cópia isolada e usuários de teste. Aponte apenas o cliente de homologação para a API de teste e confirme o ID da planilha de teste nas propriedades. Não copie credenciais da produção.
3. Para a troca, pause as movimentações, termine as execuções em andamento e confira as posições. Faça uma cópia privada da planilha e preserve o projeto, a versão publicada e suas propriedades com o administrador. Registre a última revisão da aba `MOVIMENTACOES`. A exportação JSON da tela serve para consulta e não restaura o projeto.
4. Na planilha oficial, abra **Extensões → Apps Script**. Substitua o conteúdo do arquivo do servidor por [backend/Code.gs](backend/Code.gs) no mesmo projeto e salve. **Não execute setup, setupAdmin nem recoverAdmin em uma atualização**. Mantenha o vínculo à base e as contas existentes.
5. Execute **verificarAtlas** no editor com as movimentações pausadas. Na primeira execução, a função prepara as tabelas e reconstitui o estado. Confira no registro de execução as revisões, os contêineres, as pendências e a distribuição por tabela. A versão 1.20 já renumerada deve manter a mesma revisão. Uma instalação anterior à renumeração inclui uma revisão técnica de layout.
6. Concluída a conferência, abra **Implantar → Gerenciar implantações → Editar → Nova versão → Implantar**. Use a mesma implantação e URL `/exec`. Retire de operação outras implantações graváveis. Publicar no GitHub não atualiza o Apps Script.
7. Abra a URL `/exec` e confirme a versão 1.22. Publique o site e atualize com Ctrl+F5 em cada dispositivo. Em **Minha conta → Verificar integridade da base**, confira o resultado antes de reabrir a operação. Compare o mapa, a ocupação das docas, a fila e uma amostra do relatório com as anotações físicas.

A primeira requisição autenticada à base também inicializa as tabelas se ainda não existirem. Não mantenha simultaneamente o aplicativo anterior gravando no diário antigo. Um aumento do número de linhas legadas depois da migração bloqueia o novo fluxo até a reconciliação.

**Em caso de incidente**, interrompa as movimentações e preserve a planilha e as propriedades. Antes da primeira gravação nova, é possível voltar à implantação anterior com a cópia anterior à migração. Após uma gravação 1.21, a versão anterior desconhece os eventos novos. Preserve-os e reconcilie as revisões antes de qualquer retorno. Não apague linhas nem limpe as propriedades para reiniciar a migração.

## Como os registros são armazenados

Cada revisão fica em uma única tabela de eventos, criada quando surgir o primeiro registro correspondente. A revisão mantém a ordem global. A planilha anterior é mantida como fonte histórica e deixa de receber gravações da versão 1.21. A programação continua independente em `PROGRAMACAO`.

| Processo | Tabelas |
| --- | --- |
| Entrada e posição | ENTRADAS, ARMAZENAGENS, REMANEJAMENTOS |
| Solicitação e execução | SOLICITACOES, INICIOS_OPERACAO, EXECUCOES_CANCELADAS, SOLICITACOES_CANCELADAS |
| Pátio para doca | RETIRADAS_OPERADOR, SAIDAS_PATIO, CHEGADAS_DOCA |
| Doca para pátio | SAIDAS_DOCA, RETORNOS_PATIO, ARMAZENAGENS |
| Saída da unidade | SAIDAS_DEFINITIVAS, MOVIMENTOS_EXTERNOS |
| Carga | TRANSBORDOS, DESCARGAS |
| Cadastro | CADASTROS, EDICOES, CADASTRO_TIPOS, EXCLUSAO_TIPOS |
| Auditoria e versões anteriores | ESTORNOS, LAYOUT_PATIO, REVISOES_OPERACAO, MANOBRAS_LEGADAS, CHECKS_LEGADOS, OUTROS_LEGADOS |

A tabela oculta `ATLAS_ESTADO` contém os cadastros, os tipos e as solicitações em aberto. As consultas rotineiras usam esse estado. Se a revisão não mudou, o cliente reaproveita os dados. A API entrega o histórico sob demanda, em blocos de até 250 eventos. Estornos e verificações de integridade reconstroem o histórico completo sob bloqueio exclusivo.

Um marcador persistente precede cada gravação. Se o processo parar entre a escrita do evento e a atualização do estado, a próxima chamada confere o evento e recompõe o estado. Divergências exigem investigação. Não ordene, exclua ou edite linhas nas tabelas. Use estornos ou uma exportação para análise. As colunas técnicas ocultas sustentam a reconstrução. Ocultar colunas ou abas não restringe o acesso aos dados.

## Rastreabilidade e exportação

Em **Movimentações → Realizadas**, selecione o número ou parte do número, o intervalo e o relatório. O CSV usa ponto e vírgula, UTF-8 e horário de Manaus. O período inclui os dias inicial e final. A exportação inclui todas as linhas filtradas, mesmo quando a tela exibe só as primeiras 100.

- **Ciclos por contêiner** distingue entrada registrada, primeira armazenagem, retirada pelo operador, check do pátio, chegada e saída da doca, retorno confirmado, rearmazenagem e saída definitiva. Há uma linha para cada ida à doca. O ciclo final da visita recebe a saída definitiva. A entrada posterior abre outra visita. O filtro conserva todas as datas de um ciclo quando pelo menos uma de suas etapas ocorreu no período.
- **Eventos detalhados** apresenta os horários, revisões, responsáveis e trajetos individuais. Um contêiner remanejado durante uma retirada aparece com seu próprio destino. O filtro se aplica à data do evento.
- **Histórico** inclui operações administrativas, cancelamentos e estornos. Eventos estornados permanecem auditáveis e deixam de compor os relatórios operacionais.

Datas vazias significam que não existe registro da etapa. Uma movimentação direta histórica do pátio à doca tem um único horário para os dois marcos e uma observação no CSV. A interface 1.20 usa os detalhes antigos durante a transição. Depois da migração, a origem e o destino vêm das mudanças efetivas armazenadas pelo servidor.

## Conferência antes do uso

| Cenário de homologação | Resultado esperado |
| --- | --- |
| Entrada e armazenagem | A posição só passa a ocupada após a conclusão pelo operador. |
| Ida à doca | Operador retira, pátio confirma a saída e doca confirma o recebimento. A doca permanece reservada até o recebimento. |
| Retorno | A doca solicita, registra a saída e confirma a entrada no pátio. O operador escolhe a posição e conclui. |
| Saída definitiva | Retirada e confirmação são distintas. O contêiner sai da ocupação e sua visita é encerrada. |
| Dois usuários disputam o mesmo destino | Apenas uma reserva é aceita. O outro usuário atualiza a tela. |
| Falha de conexão | Confira a última revisão e o local físico antes de repetir uma ação. |
| Estorno | O administrador informa o motivo. Uma etapa de transferência reaberta volta à fila correspondente. |
| Programação e carga | Validar as datas da programação e testar a descarga nas seis docas e o transbordo da doca 3 para a 4. |

## Limites e próximos passos

- Mantenha a planilha e o editor restritos. Use contas individuais. O histórico exige administrador ou solicitante do pátio. O diagnóstico de integridade exige administrador. O mapa compartilhado continua indicando ocupações e reservas. O login usa senha temporária com troca inicial, bloqueio por tentativas, sessão por aba, 30 minutos de inatividade e máximo de 12 horas.
- O cliente aceita apenas o script cujo hash está declarado na política de conteúdo. Não exponha credenciais no repositório ou em relatórios. Proteja os arquivos baixados. Verifique periodicamente as permissões e a revogação de usuários. O controle de acesso do aplicativo não substitui a proteção da conta Google proprietária.
- A separação por aba facilita a consulta, mas [os limites do Sheets](https://support.google.com/drive/answer/37603?hl=pt-BR) valem para o arquivo inteiro. O aviso com 7 milhões de células alocadas é uma margem de planejamento. Monitore também tamanho do arquivo, tempo das operações e [cotas do Apps Script](https://developers.google.com/apps-script/guides/services/quotas). O aviso não arquiva ou exclui registros. O diagnóstico completo deve ser feito fora do pico.
- Antes de uso crítico, teste a restauração de uma cópia, o tempo de login, a carga simultânea dos turnos e a conectividade dos equipamentos. O Apps Script serializa operações. Para volume alto, planeje banco transacional com índices por contêiner, visita, solicitação e data, retenção auditável e autenticação corporativa com MFA. A validação física da planta, a integração com a portaria e a conciliação com SAP permanecem atividades separadas.

## Testes locais

Use Node.js 20 ou posterior, sem instalar bibliotecas. Os testes usam uma planilha e sessões simuladas. Eles não acessam uma base real.

```sh
node --check < backend/Code.gs
node tests/update-csp.cjs --check
node --test tests/atlas.test.cjs
```

Após alterar o script incorporado no HTML, rode `node tests/update-csp.cjs` e repita as verificações.

<details>
<summary>Notas de versões anteriores, apenas para referência histórica</summary>

## Atualização v1.16 — nova planta dos blocos A, B e C
- Bloco A: 35 pilhas principais mais 2 próximas à portaria (A-41 e A-42); B: 35 pilhas na diagonal; C: 4 pilhas junto à lateral e 1 inclinada na quina. Total 77 pilhas, 5 níveis, 385 posições lógicas. Docas 1–6, portaria, acesso e área de manobra seguem desenho esquemático. Dimensões e segurança física precisam de homologação.
- Endereços A-01–35/B-01–35 preservados. Os antigos A-36–40/B-36–39 continuam legíveis no histórico e consulta, mas não são novos destinos. A41/A42 não reutilizam IDs antigos. Registros da lateral antiga aparecem no painel de regularização do mapa; não são posicionados arbitrariamente no 3D. Bloco C bloqueado para alocação enquanto houver contêineres ou reservas ativas em endereços antigos; regularizar por movimentações/estornos coerentes com situação física. Concluir operações antigas antes da implantação.
- Filtros, mapa, capacidade, validação de endereços e apoio, reservas e cálculo de remoções atualizados. Atualize Code.gs e implantação existente (esquema 11). Sem setup. Não altera automaticamente endereços do diário.

## Atualização v1.15 — correções por estorno
- Administrador pode estornar cadastro, entrada com solicitação, edição, movimentação, transbordo, descarga, saída de doca/fábrica, conclusão de operação e check/solicitação pendente elegíveis. Ações em Movimentações > Histórico, Realizadas e Detalhes do contêiner.
- Motivo obrigatório de 3 a 300 caracteres; confirmação explícita. Reconstrução do estado anterior pelo diário no servidor. Cadastro novo excluído da base operacional; registros de movimentação restauram estado anterior. Solicitação vinculada cancelada (check não físico retorna à etapa de check). Nova solicitação quando necessário.
- Estorno acrescenta revisão auditável, sem apagar linhas originais; histórico marca estornado e CSV indica vínculos de revisão. Relatório Realizadas exclui movimentos estornados. Validação de revisões, eventos posteriores, execução ativa, reservas, endereços ocupados e empilhamento impede estornos inconsistentes. Corrija em ordem inversa por contêiner; não confirme se estado anterior não corresponde à realidade física.
- Atualize Code.gs e implantação existente (esquema 10), sem setup. Homologue em ambiente real.

## Atualização v1.14 — alocação pelo mapa
- Na fila do operador, a tarefa para Pátio oferece Selecionar posição no mapa em vez de lista suspensa. O Mapa do Pátio abre em modo de seleção com contêiner, origem, criticidade e posições elegíveis destacadas. Filtros por bloco e nível continuam disponíveis; inicia no nível 1, ambos os blocos.
- Seleção de posição livre abre confirmação interna. Ao confirmar, a API existente reserva o endereço e inicia a operação na mesma gravação. Retorna à aba Operação com tarefa exclusiva. Cancelar a seleção não cria reserva; voltar à fila restaura filtros anteriores. Atualizações de dados invalidam opções indisponíveis.
- Somente interface, backend v1.13/esquema 9 permanece. Homologue no navegador real.

## Atualização v1.13 — fluxo de checks e armazenagem
- Solicitantes Pátio e Doca registram entrada e solicitam alocação; posição do Pátio definida exclusivamente pelo Operador ao iniciar a tarefa, reservada até conclusão; cancelamento da execução libera posição.
- Pátio → Doca/Saída (e Entrada → Doca): check do solicitante do Pátio (ou administrador), seguido da execução pelo operador. Doca → Pátio/Saída: solicitante Doca declara retirada física, contêiner passa à Área de transferência, check Pátio confirma destino. Retorno ao pátio gera tarefa de armazenagem; saída da fábrica encerra após check. Movimentação externa direta não pode contornar Pátio/Doca.
- Perfil Manobrista descontinuado; contas antigas sem acesso, exibidas como perfil descontinuado, histórico preservado. Solicitações antigas pendentes são interpretadas pelo novo fluxo; antigas em execução ficam em revisão exclusiva do administrador, que deve conferir a origem física antes de liberar. Não confirmar origem se já houve deslocamento.
- Atualize Code.gs e implantação existente (esquema 9); conclua operações em andamento antes de publicar, confira solicitações legadas e homologue. Sem setup; base e programação preservadas.

## Atualização v1.12 — proteção de login e sessão
- Login: bloqueio de colagem, arrastar e soltar texto e atalhos de colagem nos campos usuário/senha; autocomplete desativado como preferência do navegador (preenchimento automático e extensões não podem ser proibidos de forma confiável). Digitação normal preservada; senha limpa após erro. A restrição de colagem não é barreira de autenticação do servidor e pode dificultar o uso de gerenciadores de senhas.
- Sessão: encerramento por 30 minutos sem interação humana no navegador, inclusive ao restaurar sessão da aba. Backend revoga sessões após 30 minutos sem chamadas autenticadas (timestamp atualizado com granularidade de 1 min); limite absoluto de 12 horas preservado. Atualização automática não conta como interação humana na interface. Sessões antigas válidas migram no primeiro uso. Tarefas ativas permanecem registradas e retornam ao usuário após novo login.
- CSP limita carregamento de recursos e conexões aos domínios da API, bloqueia scripts externos, eval, objetos e submissões nativas; scripts/estilos inline ainda permitidos pela arquitetura existente. Política no-referrer e fetch sem cache. Não substitui hospedagem corporativa com cabeçalhos HTTP, autenticação gerenciada e MFA. Sem alteração do esquema 8, das senhas ou do diário.
- Atualize Code.gs e implantação existente; recarregue o site. Homologue login, expiração e demais telas em navegador real.

## Atualização v1.11 — execução exclusiva e confirmação interna
- Operador/manobrista com tarefa em execução vê apenas a própria tarefa na aba Operação, inclusive ao recarregar ou entrar novamente. Demais abas de consulta permanecem acessíveis; administradores e solicitantes do pátio mantêm visão da fila. Ao concluir ou cancelar execução, volta à fila por criticidade/FIFO.
- Cancelar execução devolve a tarefa à fila, conserva a reserva, etapa e eventual entrega à área de transferência, sem alterar a localização registrada. Somente responsável ou administrador pode cancelar execução. Confirme apenas se o contêiner continua na origem da etapa; se houve deslocamento, regularize com a supervisão. Cancelamento da solicitação antes do início continua separado.
- Todas as confirmações nativas substituídas por modal interno centralizado, com fundo desfocado, texto em português e confirmação explícita. Escape/Voltar não executa a ação. Atualização automática não ocorre enquanto o modal está aberto.
- Atualize Code.gs e a implantação existente (esquema 8). Sem setup; dados e histórico preservados. Homologue no navegador.

## Atualização v1.10 — cores e prioridade da fila
- VIX preto, Operador Logístico amarelo e Origem verde no Mapa do Pátio, docas, identificação de tipos na consulta de contêineres e Pátio 3D, com legendas correspondentes.
- Fila de Operação ordenada por criticidade (Crítico, Urgente, Normal); FIFO pela data/hora original da solicitação dentro de cada criticidade. Empates exatos preservam a ordem do diário. Não interrompe operações em andamento nem altera as regras de autorização e desobstrução.
- Atualização somente do front-end; mantém compatibilidade com backend v1.9 (esquema 7). Atualize a página.

## Atualização v1.9 — categoria de carga e orientação do bloco A
- Cadastro: Matéria-Prima, Ativo, PCB, Produto Acabado e Outros (texto livre até 20 caracteres). Campo vazio continua permitido para contêiner vazio/carga não informada. Categorias antigas acima do limite permanecem inalteradas até escolha de outra.
- Limite free time portuário removido do formulário, preservado nos dados anteriores. Demurrage exibido apenas para tipo de fluxo Origem; prazos históricos preservados. Backend valida novas entradas e alterações.
- Inversão de fileiras do setor de 128 m: A-01–07 junto à parede, A-29–35 junto à área de circulação. Bloco B e setor lateral mantêm coordenadas. Estimativa de remoções, reservas e seleção 3D usam a mesma orientação. Nenhuma renumeração dos registros existentes.
- IMPORTANTE: antes de publicar, interrompa movimentações em execução e confira se os endereços físicos e reservas correspondem à nova orientação. A mesma identificação A-01 representa agora outra coordenada gráfica; não há movimentação física automática. Homologue no navegador/Apps Script. Atualize Code.gs e implantação existente (esquema 7), sem setup.

## Atualização v1.8 — entrada pelo Mapa do Pátio
- Clique em posição disponível para abrir a janela de cadastro, sem navegar para Solicitações. Informe identificação, tipo e dados opcionais; destino pré-selecionado e criticidade Normal por padrão.
- Confirmação registra contêiner na Entrada e cria solicitação de armazenagem na mesma revisão do diário. A posição fica reservada até o operador concluir; cancelamento libera a posição e mantém o cadastro na Entrada, apto a nova solicitação.
- Validações de apoio, reserva, duplicidade e permissões no servidor. Cadastro direto em Pátio e movimentação direta Entrada → Pátio rejeitados. Administrador e Solicitante do Pátio podem registrar; demais perfis mantêm as autorizações anteriores.
- Atualize backend/Code.gs na implantação existente (esquema 6). Não execute setup novamente. Histórico, programação e usuários preservados. Homologue no navegador e no Apps Script.

## Atualização v1.7 — Programação
- Atualize backend/Code.gs e publique nova versão da implantação existente. O esquema de movimentações permanece 5; usuários, senhas e diário não são alterados. A aba PROGRAMACAO é criada automaticamente na primeira importação; não execute setup novamente.
- Menu Programação: Diária, Semanal e Mensal. Todos os perfis autenticados consultam; administrador e solicitante do pátio importam. Cada dia, semana (segunda a domingo) ou mês possui plano independente. Selecione o período antes de importar.
- Excel .xlsx: DATA, LINHA, IMPAM, MODELO, LOTE, CONTÊINER ORIGEM, CONTÊINER TRANSBORDO, CARGA, PRIORIDADE DO IMPAM, PRIORIDADE GERAL. Diária: nove colunas sem DATA, vinculadas ao dia selecionado. Cabeçalhos aceitam variação de caixa, acento e ordem, mas não colunas adicionais. A importação confere datas, números de contêiner e prioridades inteiras positivas (em branco quando ainda não definidas). CARGA permanece texto, aceitando kits, PARTS e combinações. Códigos textuais e formatos simples de zeros à esquerda são preservados; use células de texto para códigos longos.
- Validação e prévia antes de publicar; se várias abas do arquivo forem válidas, é possível escolher uma. Até 3.000 registros, 15 MB de arquivo e aproximadamente 1,45 milhão de caracteres de dados por publicação. Navegador moderno com suporte à descompactação ZIP. Não executa fórmulas; lê seus valores já calculados. Não suporta .xls antigo ou arquivos protegidos por senha.
- Publicação substitui a versão consultada somente daquele período; versões anteriores permanecem na planilha, com autor e data. Não edite a aba de armazenamento manualmente. Não cria tarefas, reservas, alterações de localização ou movimentações. Diária não é gerada automaticamente a partir da semanal/mensal.
- Consulta por linha, número de contêiner, IMPAM, modelo e demais campos; ordenação por data, prioridade geral numérica, IMPAM e prioridade do IMPAM. Prioridades vazias vêm ao fim da ordenação correspondente. Não infere prioridades da carga. Atualize pelo cabeçalho para consultar a última versão publicada. Homologue a importação no navegador real.

## Atualização v1.6 — navegação e relatórios
- Atualização exclusivamente do front-end, compatível com a API v1.5 (esquema 5). Não é necessário alterar o Apps Script se já estiver atualizado.
- Menu: Pátio 3D, Mapa do Pátio, Visão geral, Solicitações, Operação, Movimentações, Transbordo, Usuários e Minha conta, conforme o perfil. Novos ícones nas filas.
- Movimentações agrupa Realizadas, Registrar, Contêineres, Tipos de contêiner e Histórico. Perfis que antes tinham acesso apenas à consulta de contêineres mantêm essa consulta dentro de Movimentações, sem ampliar a autorização de escrita. Visão geral agrupa Indicadores e Prazos.
- Minha conta e Usuários são exclusivas do administrador na navegação. A alteração obrigatória de senha temporária continua disponível no primeiro acesso de todos os perfis.
- Solicitações mostra apenas Pendente e Em operação, com busca por trecho do número de contêiner. Concluídas/canceladas permanecem no diário e Histórico.
- Realizadas filtra movimentos diretos, conclusão da retirada de doca pelo manobrista e conclusão da movimentação pelo operador. Exclui pedidos, início de tarefas, cadastros, transbordo e descarga sem mudança de endereço. Exporta CSV com o mesmo recorte, datas inclusivas e horário de Manaus. O Histórico completo mantém sua exportação anterior.

## Atualização v1.5 — estimativa de remoções
- Atualize backend/Code.gs na implantação atual. Esquema 5; clientes anteriores não gravam. Usuários, senhas e diário preservados.
- Estimativa lógica por setor e coluna: contêineres acima do alvo na mesma pilha, mais os das fileiras mais próximas da área de manobra no mesmo alinhamento e no nível do alvo ou superior. Profundidade frontal: fileira 1 do lado 128 m, fileira 5 do diagonal, fileira 3 do lado 76,40 m. Contagem exclui o alvo e não inclui recolocação dos bloqueadores.
- Solicitante vê a quantidade e a lista antes de enviar; fila e acompanhamento exibem a quantidade restante, recalculada a cada atualização da base (15 s na fila), e a estimativa inicial registrada no diário. Solicitações antigas sem estimativa inicial mantêm contagem atual, sem reconstruir números históricos.
- Alvos bloqueados podem ser solicitados. A retirada só pode ser iniciada/concluída após desobstrução registrada; as remoções são solicitadas e executadas separadamente. A fila permanece cronológica, mas outras tarefas liberadas podem ser iniciadas enquanto a mais antiga está bloqueada. Destinos em conflito com a retirada dos próprios bloqueadores são rejeitados.
- Estimativa baseada na planta esquemática e hipótese de acesso frontal. Não é cálculo de alcance ou plano de içamento; valide endereços, direção de acesso, capacidade e condições físicas com engenharia e operação. Não cria automaticamente destinos de remanejamento.

## Atualização v1.4 — empilhamento e busca de contêineres
- Atualize backend/Code.gs e publique uma nova versão da implantação existente. Esquema 4 impede gravações de clientes antigos; diário, usuários e senhas existentes preservados. Não execute setup novamente.
- Níveis superiores só ficam disponíveis se todos os inferiores estiverem ocupados e sem solicitação ativa de retirada. Reservas não são apoio físico. Não se pode retirar um contêiner com outro acima ou reserva superior. Validações no servidor no cadastro, solicitação, início e conclusão de movimentações e movimentação direta.
- Mapa, indicadores e listas de posição consideram apenas destinos aptos pela regra lógica de apoio; filtro de níveis bloqueados. Registros antigos com lacunas não são apagados nem reorganizados automaticamente; confira fisicamente e regularize antes de executar operações incompatíveis.
- Solicitante do Pátio acessa todas as abas exceto Usuários, inclusive cadastro, tipos, transbordo, descarga, histórico, exportação, movimentações externas e acompanhamento da fila. Iniciar/concluir etapas continua reservado ao perfil responsável e administrador.
- Seletores de contêiner nas solicitações, movimentações, transbordo e descarga têm busca instantânea por trecho do número, sem distinção entre maiúsculas/minúsculas, espaços e hífens. Cache em memória da sessão, atualizado com a base e limpo ao sair. Somente opções elegíveis podem ser escolhidas.
- Regra lógica não substitui inspeção de estabilidade, compatibilidade, capacidade e segurança física da pilha. Homologue no Apps Script e navegador real.

## Atualização v1.3 — tela cheia exclusiva do Pátio 3D
Botão dentro da área interativa do modelo, no canto superior direito. Somente o viewport 3D entra em tela cheia; os indicadores, filtros e painéis ficam fora. Zoom, rotação, restauração da câmera e identificação do contêiner selecionado continuam disponíveis. Saída pelo botão ou Esc, com fallback para dispositivos sem Fullscreen API. Atualização apenas de front-end; mantenha o Apps Script atual.

## Atualização v1.2 — tela cheia e validação de entradas
- Pátio 3D: botão Tela cheia, saída pelo botão/Esc e modo de ampliação dentro do navegador quando Fullscreen API indisponível. Filtros, seleção e gestos preservados.
- Limites em todos os campos de texto (usuário 40; senha 128; buscas 150; identificação 40; tipo 60; nome 80; categoria 100; endereço 10; referência/observação 500; materiais 20.000 caracteres, até 500 linhas). Datas validadas por formato e intervalo. Dropdowns são opções controladas.
- Senhas mantêm símbolos e são tratadas como dados opacos; validação de tamanho, texto simples nos novos dados operacionais, escape HTML e proteção de fórmulas nas exportações e no diário. Não é auditoria de segurança.
- Atualize backend/Code.gs e publique nova versão da implantação. Esquema 3 e usuários/senhas/histórico mantidos. Não execute setup novamente. Homologue em navegador real.

## Atualização v1.1 — planta em U do Pátio 3D
Atualização exclusiva do front-end, compatível com a API v1.0. Nenhuma migração de registros.
- Lado de 128 m: A-01 a A-35 (7 colunas × 5 fileiras, 175 posições).
- Lado diagonal: B-01 a B-35 (7 colunas × 5 fileiras, 175 posições).
- Lado de 76,40 m: A-36 a A-40 e B-36 a B-39 (3 colunas × 3 fileiras, 45 posições).
- Cada pilha mantém os níveis 1 a 5. Total 79 pilhas e 395 posições. As cores dos contêineres permanecem por tipo operacional, enquanto o piso diferencia os setores.
- A planta aproximada inclui portaria, perímetro, espaço central de manobra e seis docas na lateral direita. Seleção orientada dos contêineres, foco por setor e destinos reservados.
- A associação de endereços aos setores foi adotada para preservar os registros atuais; deve ser conferida com a sinalização e o posicionamento físico. Não é um projeto executivo, nem valida raios de giro, folgas ou segurança de empilhamento.

## Atualização v1.0
- Substitua backend/Code.gs e publique uma nova versão da implantação existente. Não execute setup/setupAdmin novamente. O esquema 3 lê o diário anterior, acrescentando solicitações; versões anteriores do front-end não podem gravar.
- Capacidade lógica: 395 endereços (A: 200; B: 195), cinco níveis. Mapa e 3D atualizados. Validação física e de empilhamento continua necessária.
- Perfil Solicitante com área Pátio (todas as solicitações) ou Doca (somente retirada de doca). Operador executa etapas da reach stacker. Manobrista executa retirada de doca. Administrador pode solicitar, acompanhar e executar etapas; operações administrativas existentes permanecem exclusivas do administrador.
- Pátio → Pátio/Doca: solicitação → operador inicia → conclui; Doca → Pátio: solicitação → manobrista inicia/conclui → Área de transferência → operador inicia/conclui. Localização muda somente na conclusão de uma etapa. Criticidade Normal, Urgente, Crítico não altera a ordem cronológica.
- Fila atualizada a cada 15 segundos enquanto visível e não ocupada. Uma solicitação ativa por contêiner; destino reservado até conclusão/cancelamento; uma operação iniciada por usuário. Cancelamento antes do início e antes da passagem ao operador. Autorizações, concorrência e alterações são validadas no servidor e registradas no diário.
- Área de transferência é um estado lógico, sem endereço físico ou controle de prancha. Movimentações externas ao fluxo pátio/docas, cadastro, transbordo e descarga continuam administrativas. Homologue com a equipe antes de usar.

## Atualização v0.10
Em Mapa do Pátio > Docas em operação, clique em uma doca livre, escolha o contêiner já armazenado no pátio e confirme. A movimentação preserva todos os dados e libera a posição anterior. Docas 3 e 4 mantêm as regras operacionais. Docas ocupadas abrem os detalhes. Não é necessário atualizar o Apps Script se a versão v0.9 já estiver implantada.

## Atualização v0.9
Substitua o backend/Code.gs e publique nova versão na implantação Web existente; não execute setupAdmin novamente. Interface: rolagem independente do conteúdo lateral, feedback de carregamento ligado às requisições, botão de atualizar a aba e atualização ao navegar. Sem exibição da revisão. Autenticação: cinco erros consecutivos bloqueiam por 15 minutos, revogam a sessão e impedem novos logins. Login correto antes do limite zera o contador. Administradores podem desbloquear usuários sem alterar senhas; em caso de bloqueio da conta inicial, execute unlockAdmin no editor do Apps Script. O limite de requisições global continua aplicável. Teste a implantação real.

## Atualização v0.8
Interface responsiva: painel lateral com rolagem independente no desktop, menu recolhível abaixo de 1024px, tabelas em cartões até 720px, formulários adaptativos, cabeçalho fixo, acessibilidade de teclado e gestos de dois dedos no Pátio 3D. Mensagens de revisão removidas da interface; o controle de concorrência permanece interno. Atualização somente de front-end; mantenha o Apps Script v0.6. Recarregue o site.

## Atualização v0.7
A aba Pátio 3D é uma atualização exclusivamente de interface, compatível com a API v0.6. Recarregue o site. Modelo WebGL nativo, sem CDN, com 316 posições e 6 docas; cor por fluxo operacional, filtros, câmera e consulta. Os registros são lidos da base oficial ao abrir e a cada 60 segundos enquanto a aba está visível, além da atualização manual. O modelo é esquemático e não utiliza dimensões físicas homologadas. Não autoriza empilhamento ou içamento. Posições inferiores sem registro são sinalizadas sem inventar contêineres. O filtro de nível exclui docas, que não têm empilhamento. Navegadores sem WebGL devem usar o mapa de posições.

## Atualização da API v0.6
1. Substitua integralmente backend/Code.gs no Apps Script vinculado à planilha.
2. Salve e execute a função setupAdmin uma única vez. Ela gera um usuário admin e senha temporária no Registro de execução. Não publique a senha.
3. Edite a implantação Web existente e publique uma nova versão. Preserve a URL /exec e a planilha. Revise e desative outras implantações antigas que aceitem a chave compartilhada.
4. Recarregue o site (Ctrl+F5). Entre com admin e altere a senha temporária. Cadastre os colaboradores em Usuários.
5. Em caso de perda da senha inicial, o editor autorizado do Apps Script pode executar recoverAdmin, que redefine a senha do usuário admin e revoga a sessão.

## Acesso
- Administrador: operação e gerenciamento de usuários (criar, ativar, desativar, redefinir senha). Operador: operação, sem administração de usuários.
- Senhas temporárias geradas no servidor, troca obrigatória no primeiro acesso. Senhas pessoais com 12–128 caracteres, PBKDF2-HMAC-SHA256 (600.000 iterações, sal individual). Credenciais armazenadas em Script Properties, não no GitHub nem na planilha.
- Uma sessão ativa por usuário, válida por até 12 horas, mantida na aba em sessionStorage. Login posterior, redefinição, desativação ou logout confirmado revogam a sessão. Limite de tentativas.
- Responsável das novas operações determinado pelo servidor, com login registrado no evento. Histórico anterior preservado.
- A chave compartilhada não é mais aceita pela API v0.6. Restrinja acesso ao editor do Apps Script e à planilha.

## Operação
- Visão geral: contêineres ativos por tipo cadastrado (exclui Saída e Devolvido), ocupação e alertas.
- Mapa: entrada, docas e filtros de bloco, nível, tipo, carga e ocupação. Categoria de carga é texto livre; vazio sem categoria nem materiais. Carga filtra posições ocupadas; use Buscar todas as posições livres para limpar filtros.
- Operador Logístico é o novo rótulo do fluxo interno Outro; tipos existentes são preservados.
- Movimentação: Entrada, Saída, Pátio, Doca e Fábrica. Saída registra saída da operação, não comprovante de devolução ao armador; exclui do painel e alertas operacionais. Um contêiner em Saída pode retornar por Entrada. Registros Porto, Em trânsito e Devolvido anteriores permanecem; Porto ainda é opção no cadastro inicial para controle de free time, não destino de movimentação.
- Transbordo integral: origem com carga (doca 3) → VIX ou operador vazio (doca 4). Categoria e materiais acompanham a carga. A descarga limpa ambos. Categoria sem materiais é considerada carga.
- Histórico: MOVIMENTACOES permanece append-only. Leitura dos registros anteriores sem categoria atribui texto vazio sem reescrever o diário. API v0.5 exige esquema 2 nas gravações, impedindo clientes desatualizados.

## Segurança
Autenticação individual implementada em Apps Script. Homologue em ambiente separado, incluindo tempo de resposta da derivação de senha, cotas, tentativas simultâneas e revogação. Não é uma auditoria independente de segurança. Integração SAP e validação física continuam pendentes. Não altere o diário manualmente. Não compartilhe credenciais nem acesso de edição ao Apps Script.

</details>
