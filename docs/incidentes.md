# Registro de incidentes do harness

Estes erros foram observados durante a implementação. Os hashes apontam para a mudança de checagem que evita repeti-los, não para uma tentativa descartada.

| O que aconteceu | Como o harness passou a impedir a repetição | Commit |
| --- | --- | --- |
| O primeiro passe de refatoração da API passou nos testes unitários e na tipagem, mas esqueceu o acesso direto a repositório na rota de saúde. | G4 percorre todos os arquivos HTTP, resolve imports e identifica arquivo e dependência proibida. A rota agora chama o serviço de saúde em vez de importar o repositório. | `ff0ba80` (gate), `6f9cc6c` (correção da rota) |
| Depois de um build do front, a primeira configuração do Knip acusou artefatos de `web/dist` como arquivos sem uso. | A análise ignora somente as pastas geradas na raiz de cada pacote e continua incluindo as fontes, mesmo se um subdiretório delas tiver nome parecido. | `ff0ba80` |
| O primeiro teste do frontend procurou aspas específicas no JavaScript minificado e apontou um falso erro quando o Vite emitiu um template literal. | `npm --prefix web run verify:api-origin` testa o resultado real da configuração transformada pelo Vite, incluindo origem ausente, origem explícita e string vazia no proxy de mesma origem. | `02af62e` |
| Uma segunda subida do Compose recriou os contêineres da API e do front e trocou as portas, apesar do build em cache, porque as atestações de build geraram imagens diferentes. | O wrapper desativa as atestações padrão do Buildx apenas no Compose deste ambiente local, para manter a identidade das imagens quando a receita e as fontes não mudam. | `2ad1665` |
| O Vite registrou que estava pronto, mas a sondagem HTTP com o endereço implícito de localhost falhou no contêiner da referência. | O front usa bind explícito dentro do contêiner e as portas ficam no loopback do host; o Compose só considera o front saudável quando `/api/health` responde pelo próprio proxy. | `2ad1665` |
| Num clone limpo, a compilação de tipos no host falhou porque o cliente Prisma gerado dentro do Docker não estava disponível para o hook. | A subida agora gera o cliente também no host a partir do schema versionado. Conferimos em dois clones limpos, sem preparar o Prisma manualmente. | `cfbdb1e` |
