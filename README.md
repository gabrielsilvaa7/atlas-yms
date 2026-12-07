# Atlas YMS — v0.2

Protótipo de gerenciamento de pátio com front-end estático e API Google Apps Script. Backend Google Sheets, sem dados reais incluídos.

## Publicar

1. Crie um repositório `atlas-yms` no GitHub. Envie `index.html`, `README.md` e a pasta `backend` (sem credenciais). Em Settings > Pages, selecione Deploy from a branch, `main`, `/ (root)`, Save. A página pública só contém código; não armazena dados operacionais.
2. Crie uma planilha Google Sheets exclusiva de teste, chamada `Atlas YMS - Base`. Abra Extensões > Apps Script. Substitua o conteúdo de `Code.gs` pelo arquivo `backend/Code.gs`.
3. Salve, selecione `setup` e clique Executar. Autorize o acesso. No registro de execução, guarde a chave gerada. A aba MOVIMENTACOES é criada automaticamente. Não execute `rotateKey` salvo para revogar a chave anterior.
4. Implantar > Nova implantação > Aplicativo da Web. Executar como: eu. Acesso: qualquer pessoa (somente se permitido pela política da empresa). A API requer chave mesmo nessa modalidade. Copie a URL terminada em `/exec`. Nunca publique a chave no GitHub nem em mensagens públicas.
5. Abra o GitHub Pages > Configurações. Informe a URL e a chave e clique Conectar. A URL fica salva no navegador; a chave fica apenas na sessão da aba. Outros usuários autorizados precisam informar a mesma URL e chave. Clique Atualizar base para ler registros de outros usuários.

## Teste de aceitação

- Antes de inserir dados reais, teste com uma planilha dedicada e registros fictícios criados manualmente na base compartilhada (o botão de demonstração atua apenas no modo local).
- Em dois navegadores, conecte à mesma API. Cadastre um contêiner; atualize no segundo navegador e confira. Tente cadastrar um endereço já ocupado; deve ser rejeitado. Tente gravar com revisão antiga; a API deve solicitar atualização. Teste transbordo de origem cheia na doca 3 para VIX vazio na doca 4, movimentação, descarga e devolução.
- Se a implantação exigir login Google ou bloquear CORS, não flexibilize políticas corporativas; valide com TI outra forma de hospedagem da interface/API. Testes locais não comprovam a conexão real ao Google.

## Persistência

MOVIMENTACOES é um diário append-only: uma linha por operação com revisão, data/hora do servidor, descrição, responsável informado e JSON do evento/alterações. O estado é reconstituído desse diário. Não editar, ordenar, apagar ou inserir linhas manualmente. Use filtros sem alterar a ordem física. A API usa LockService, revisão otimista e validações de cadastro, movimentação, transbordo e descarga. O modo local fica separado. Restaurar backup e limpar a base compartilhada não são permitidos pelo front-end nem pela API.

## Limitações

Protótipo, não produção. Chave compartilhada não identifica individualmente operadores; o responsável é autodeclarado. A leitura reconstrói todo o diário e devolve o histórico integral; volume, cotas e concorrência devem ser testados. Não possui SAP, SSO, perfis de acesso, aprovação, política de retenção, validação de bloqueio físico por empilhamento ou despacho de pranchas. Endereçamento A/B e regras de docas ainda provisórios. Use somente dados de teste até homologação e aprovação de TI. A planilha não foi implantada automaticamente. Ao alterar o backend, publique nova versão da implantação existente.
