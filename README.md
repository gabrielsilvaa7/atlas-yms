# Atlas YMS — v0.4

Sistema de gerenciamento de pátio. Interface web no GitHub Pages e base oficial compartilhada no Google Sheets, acessada por uma API Google Apps Script.

## Atualização v0.4

A versão v0.4 altera somente a interface. Se o Apps Script v0.3 já estiver implantado, não é necessário atualizá-lo. Recarregue o GitHub Pages (Ctrl+F5).

A entrada de novos contêineres está centralizada em Mapa do Pátio. Use Registrar entrada ou clique em uma posição ou doca livre para preencher o destino automaticamente. O botão Movimentar contêiner existente preserva a opção de movimentação sem novo cadastro. Contêineres mantém consulta e edição de referência e prazos. As seis docas são exibidas independentemente dos filtros de posições. O mapa permite filtrar bloco, nível, tipo cadastrado e ocupação; Buscar todas as posições livres abrange os 316 endereços. Os filtros de tipo se aplicam aos registros ocupados e não ocultam posições livres, salvo quando selecionado Ocupadas. O histórico mantém o evento Cadastro e passa a indicar Entrada no detalhe, sem mudança de esquema. Posição livre é disponibilidade lógica, não física.

## Atualizar a implantação existente (se ainda não estiver na v0.3)

1. Na planilha Atlas YMS - Base, acesse Extensões > Apps Script. Substitua integralmente o Code.gs pelo arquivo backend/Code.gs deste repositório e salve.
2. Implantar > Gerenciar implantações > editar a implantação existente > Nova versão > Implantar. Mantenha a URL /exec existente. A chave ATLAS_KEY e a aba MOVIMENTACOES são preservadas; não é necessário executar setup novamente em uma base já configurada.
3. Abra o GitHub Pages, recarregue a página (Ctrl+F5) e conecte-se em Configurações com a chave existente. Não publique a chave nem compartilhe a planilha com pessoas não autorizadas.
4. Acesse Tipos de contêiner para cadastrar nome, fluxo operacional (VIX, Origem ou Outros) e responsável. O tipo aparecerá no cadastro e filtro de contêineres. VIX e Origem permanecem como tipos padrão. Nomes duplicados são bloqueados; os tipos são mantidos para preservar o histórico.

## Persistência

MOVIMENTACOES é um diário append-only: uma linha por operação, incluindo cadastros de tipos, com revisão, data/hora do servidor, responsável informado e JSON. Tipos padrão são definidos automaticamente na leitura; tipos adicionais são reconstituídos do histórico. Não editar, ordenar, apagar ou inserir linhas manualmente. A API usa LockService e controle otimista de revisão. A interface exige conexão à base oficial para operações; dados locais antigos não são importados nem apagados. A restauração e limpeza de dados pela interface estão bloqueadas. Faça backups e use uma base separada para homologação.

## Regras e segurança

Tipos associados ao fluxo VIX ou Origem seguem as regras existentes de transbordo e movimentação; Outros seguem movimentação geral e não entram no fluxo reservado das docas 3 e 4, porto ou devolução ao armador. O endereçamento físico deve ser validado com engenharia. A chave compartilhada não identifica individualmente operadores; o responsável é autodeclarado. A autenticação individual, integração SAP, políticas de retenção, validação física de empilhamento e dimensionamento de concorrência ainda dependem de homologação e aprovação da TI. A designação de base oficial não equivale a certificação de segurança ou autorização de uso produtivo.

## Teste de aceitação

Em uma base separada, cadastre um novo tipo, tente cadastrar o mesmo nome novamente, registre um contêiner desse tipo e atualize em outro navegador. Teste também as regras existentes de docas, transbordo, descarga, devolução, duplicidade de posições, conflito de revisão e bloqueio de gravações desconectadas. 
