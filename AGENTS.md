# Trabalhando no Balcão

## Primeira leitura
- Leia [README.md](README.md) para subir e entender o isolamento.
- Leia [ENUNCIADO.md](ENUNCIADO.md) para o contrato e a sequência do avaliador.
- Consulte [tools/gates.md](tools/gates.md) para regras, diagnóstico e exemplos.

## Comandos
- Subir API, banco, worker e front nesta worktree: `node scripts/env.mjs up`.
- Derrubar só os serviços desta worktree: `node scripts/env.mjs down`.
- Rodar todas as checagens: `npm run gates`.
- Rodar tipos e lint como o hook: `npm run gates -- --quick`.
- Rodar a suíte caixa-preta a partir da raiz: `npm --prefix blackbox ci` e `npm --prefix blackbox test`; para porta dinâmica, exporte antes `API_URL` com o valor da linha `API:` da subida. Use uma cópia de teste.
- Rodar o kit de mutações numa cópia limpa: `bash kit-gates/verificar.sh . "npm run gates"`.

## Contas da seed local
- Admin: `admin@balcao.dev` / `Admin@123`.
- Atendente: `agente@balcao.dev` / `Agente@123`.
- Cliente: `cliente@balcao.dev` / `Cliente@123`.

## Fronteiras
- HTTP cuida de Express, upload e respostas; não importa Prisma ou repositórios.
- Serviços cuidam das regras; não importam as camadas HTTP, Express ou Multer.
- Repositórios cuidam do banco; as integrações concentram o cliente OpenAI.
- Leia ambiente em `api/src/config/` ou `web/src/config/`; web não importa o código da API.
- Preserve o contrato HTTP, o worker separado, a triagem fake por padrão e os dados da seed.
- Corrija a causa das violações, sem supressões. Registre erros reais e o reforço correspondente em [docs/incidentes.md](docs/incidentes.md).
