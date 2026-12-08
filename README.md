# Atlas YMS — v0.5

YMS com base oficial Google Sheets e API Apps Script.

## Atualização
Substitua backend/Code.gs no projeto Apps Script existente, salve e publique uma nova versão da mesma implantação. Preserve URL, chave e planilha. Recarregue o site (Ctrl+F5). Não execute setup novamente se a base já estiver inicializada.

## Operação
- Visão geral: contêineres ativos por tipo cadastrado (exclui Saída e Devolvido), ocupação e alertas.
- Mapa: entrada, docas e filtros de bloco, nível, tipo, carga e ocupação. Categoria de carga é texto livre; vazio sem categoria nem materiais. Carga filtra posições ocupadas; use Buscar todas as posições livres para limpar filtros.
- Operador Logístico é o novo rótulo do fluxo interno Outro; tipos existentes são preservados.
- Movimentação: Entrada, Saída, Pátio, Doca e Fábrica. Saída registra saída da operação, não comprovante de devolução ao armador; exclui do painel e alertas operacionais. Um contêiner em Saída pode retornar por Entrada. Registros Porto, Em trânsito e Devolvido anteriores permanecem; Porto ainda é opção no cadastro inicial para controle de free time, não destino de movimentação.
- Transbordo integral: origem com carga (doca 3) → VIX ou operador vazio (doca 4). Categoria e materiais acompanham a carga. A descarga limpa ambos. Categoria sem materiais é considerada carga.
- Histórico: MOVIMENTACOES permanece append-only. Leitura dos registros anteriores sem categoria atribui texto vazio sem reescrever o diário. API v0.5 exige esquema 2 nas gravações, impedindo clientes desatualizados.

## Segurança
Chave compartilhada e responsável autodeclarado; não há autenticação individual nem integração SAP. Valide endereçamento físico, empilhamento e concorrência com a engenharia e TI. Não altere o diário manualmente. Homologue em base separada antes de operar.

