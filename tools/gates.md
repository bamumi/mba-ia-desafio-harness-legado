# Gates do Balcão

No checkout, rode `node scripts/env.mjs up` para instalar as dependências e gerar o cliente Prisma usado pelos gates do host; depois rode `npm run gates`. A saída de falha termina com `ID arquivo detalhe`, inclusive o nome de dependência sem uso. O hook executa `npm run gates -- --quick` (G1 e G2).

| ID | Implementação |
| --- | --- |
| G1 | TypeScript de cada pacote, sem emitir arquivos |
| G2 | ESLint com parser TypeScript, sem warnings; proíbe `any` explícito e nomes não utilizados (parâmetro deliberadamente ignorado usa prefixo `_`) |
| G3 | Vitest da API |
| G4–G8 | AST TypeScript e resolução dos imports com o tsconfig do pacote |
| G9 | Busca por ciclos no grafo de imports, inclusive de tipos |
| G10 | Knip por pacote, com exports de entradas incluídos e sem arquivo de supressão |
| G11 | Proíbe diretivas de supressão de TypeScript e ESLint nas fontes |
| G12 | Proíbe a URL fixa do endpoint de desenvolvimento no front, fora de `web/src/config`. Evita que cópias do front consultem a API da primeira worktree. |
| G13 | Restringe a construção de PrismaClient às fábricas de acesso a dados em `api/src/repositories`. Evita novos clientes avulsos com outra configuração de banco e separa criação da dependência do worker. |

Em um checkout de testes, sem arquivos existentes nesses caminhos:

```bash
cp tools/fixtures/G12.web.modelo web/src/g12-exemplo.ts
npm run gates # deve emitir G12 web/src/g12-exemplo.ts e sair com código diferente de zero
rm web/src/g12-exemplo.ts

cp tools/fixtures/G13.api.modelo api/src/services/g13-exemplo.ts
npm run gates # deve emitir G13 api/src/services/g13-exemplo.ts e sair com código diferente de zero
rm api/src/services/g13-exemplo.ts
```

Execute o kit oficial em cópia limpa, depois de os gates passarem: `bash kit-gates/verificar.sh . "npm run gates"`.
