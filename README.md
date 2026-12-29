# Balcão

Central de chamados em Express, Prisma, Postgres, React e Vite. O worker de triagem continua separado da API, e a classificação fake é o padrão no ambiente local.

## Como rodar

Pré-requisitos: Git, Node.js 22 ou superior (LTS), Docker com Compose v2 ou compatível, e Bash para o kit oficial. Em Windows, o enunciado recomenda WSL.

```sh
node scripts/env.mjs up
npm run gates
node scripts/env.mjs down
```

A partir de um clone limpo, `up` instala as dependências necessárias, gera o cliente Prisma para os gates locais e configura o hook, migra e prepara o banco e inicia API, worker e front. A saída informa quatro linhas: `API:`, `Front:`, `Banco:` e `Anexos:`. Abra a URL da linha `Front:`. A repetição do comando reutiliza os dados. `down` derruba só a cópia da pasta atual, preservando o banco e os anexos dessa cópia.

A suíte de referência é a do repositório original. Rode-a contra cada valor da linha `API:`:

```sh
git clone https://github.com/devfullcycle/mba-ia-desafio-harness-legado.git base-oficial
npm --prefix base-oficial/blackbox ci
API_URL="$URL_API_DA_COPIA" npm --prefix base-oficial/blackbox test
```

Para verificar duas cópias descartáveis, informe os dois endereços `Front:` e os dois caminhos da linha `Anexos:`. O teste cria chamados de exemplo:

```sh
node scripts/verify-isolation.mjs "$FRONT_A" "$ANEXOS_A" "$FRONT_B" "$ANEXOS_B"
```

O script exercita o proxy do front, login com a conta de teste, triagem pelo worker, separação dos chamados e a presença do arquivo só na pasta certa. A navegação pelo formulário do front e a parada seletiva continuam itens de verificação separados.

## Contas da seed

| Papel | E-mail | Senha de teste |
| --- | --- | --- |
| Admin | admin@balcao.dev | `Admin@123` |
| Atendente | agente@balcao.dev | `Agente@123` |
| Cliente | cliente@balcao.dev | `Cliente@123` |

São contas do ambiente de desenvolvimento. Não exponha esse ambiente fora do próprio computador.

## Gates

`npm run gates` roda todos os controles, sem parar na primeira violação. Cada linha final identifica a regra e o arquivo; para dependência não utilizada, identifica também o pacote.

| Regra | Controle |
| --- | --- |
| G1 | Tipos da API e do front, sem gerar arquivos |
| G2 | ESLint, incluindo código não usado e `any` explícito |
| G3 | Testes unitários da API |
| G4 | HTTP não importa Prisma ou repositórios |
| G5 | Acesso às variáveis de ambiente fica em config |
| G6 | Serviços não importam Express, Multer ou HTTP |
| G7 | Só integrações da API importam OpenAI |
| G8 | Front não importa fonte da API |
| G9 | Grafo sem ciclos de imports, inclusive tipos |
| G10 | Knip: arquivos, exports, tipos e dependências sem uso |
| G11 | Sem diretivas de supressão nas fontes |
| G12 | URL local padrão da API só no config do front |
| G13 | Criação de PrismaClient só na camada de repositório |

Veja [ferramentas, justificativas e exemplos de G12/G13](tools/gates.md). O hook verifica tipos e lint e recusa arquivos checados com versões diferentes no índice e na pasta de trabalho. Para testar o uso da origem da API sem inferir pelo bundle minificado: `npm --prefix web run verify:api-origin`. Em uma cópia limpa com os gates passando, rode `bash kit-gates/verificar.sh . "npm run gates"`.

## Decisões

- Cada worktree tem um projeto Compose derivado do caminho absoluto. O banco e a rede são privados, a pasta de anexos está dentro da worktree, e o Docker aloca portas com vínculo ao loopback. O front de cada projeto usa um proxy da mesma origem para chegar à API da própria rede.
- A seed é transacional e pode ser executada de novo sem recriar exemplos ou alterar dados de chamados existentes. A API só atende depois das migrations e da seed.
- A refatoração separa adaptadores HTTP, serviços e repositórios. Tráfego de upload cruza essa fronteira como um objeto de dados. O front conhece o contrato HTTP, não os tipos da implementação da API. A configuração de ambiente é centralizada e o código/dependências sem uso são removidos.
- `AGENTS.md` é um índice de execução e fronteiras, não uma cópia do enunciado. `CLAUDE.md` redireciona para ele. As verificações ficam no código e no hook, não só nas instruções.

## Registro de incidentes

Veja [erros observados e reforços do harness](docs/incidentes.md).
