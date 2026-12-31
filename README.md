# Progress Hub

> Comunidade de desenvolvedores ligada ao GitHub, em que contribuições viram XP, níveis, missões e conquistas.

**Status:** beta · **Linguagem principal:** JavaScript · **Origem:** evolução do projeto aberto [QuestLog](https://github.com/hussaino03/QuestLog)

> **Onde está o código:** a versão atual fica na branch [`feat/github-community-mvp`](https://github.com/phzl0/ProgressHub/tree/feat/github-community-mvp). A `main` ainda guarda a base antiga, e os comandos abaixo já baixam a branch certa.

## O que faz

A pessoa entra com a conta do GitHub, e o sistema transforma as contribuições dela em progresso visível: carreira, temporadas, classificação e conquistas. Também há espaços para conversar e colaborar.

O XP mede participação na plataforma. Não é certificado de qualidade técnica.

## Principais recursos

| Área | Recursos |
| --- | --- |
| Perfil | Identidade, carreira, projetos e conquistas |
| GitHub | Login e sincronização das contribuições |
| Competição | XP, níveis, classificação e temporadas |
| Missões | Objetivos com progresso e recompensas |
| Comunidade | Publicações, interações, grupos e colaboração |
| Preferências | Aparência, privacidade e notificações |

## Como foi desenvolvido

- **Ponto de partida:** o QuestLog, um projeto aberto de produtividade. A comunidade, as temporadas e a ligação com o GitHub foram acrescentadas depois; parte do código e das telas antigas continua no repositório.
- **Interface e API separadas:** o React conversa com a API em Express pelo caminho `/api`.
- **Sincronização à parte:** um processo próprio busca as contribuições no GitHub. No servidor gratuito, ele pode rodar junto da API.
- **Segurança:** o login usa OAuth do GitHub, os tokens são guardados cifrados e as sessões ficam no MongoDB.
- **Testes:** interface, regras de pontuação e API têm testes automáticos no GitHub Actions.

As regras de pontuação e privacidade estão no [guia da comunidade](https://github.com/phzl0/ProgressHub/blob/feat/github-community-mvp/docs/GITHUB_COMMUNITY.md).

## Tecnologias

| Camada | Ferramentas |
| --- | --- |
| Linguagens | JavaScript e CSS |
| Interface | React, Vite, Framer Motion e Lucide |
| Servidor | Node.js, Express e Passport |
| Banco de dados e sessões | MongoDB e connect-mongo |
| Ambiente | Docker e Docker Compose |
| Hospedagem preparada | Vercel, Render e MongoDB Atlas |
| Testes | Jest, Testing Library, Node Test Runner e GitHub Actions |

## Estrutura

| Caminho | Responsabilidade |
| --- | --- |
| `client/` | Interface |
| `server/` | API e sincronização |
| `docs/` | Guias técnicos (na branch da comunidade) |
| `deploy/`, `render.yaml` | Preparação do servidor (na branch da comunidade) |

## Como executar

### Rodar no Linux

**1. Instale Git e Docker Engine com o plugin Compose.** Use o [guia da sua distribuição](https://docs.docker.com/engine/install/). Node.js e MongoDB são executados dentro dos containers.

**2. Baixe a branch correta e copie a configuração de exemplo:**

```bash
git clone --branch feat/github-community-mvp https://github.com/phzl0/ProgressHub.git
cd ProgressHub
cp example.env .env.test
```

Faça a cópia apenas na primeira instalação. Se `.env.test` já existir, preserve seu conteúdo. Se o repositório for privado, sua conta GitHub precisa ter acesso; quem já usa SSH pode trocar somente a URL do clone por `git@github.com:phzl0/ProgressHub.git`.

**3. Configure sua conta GitHub e os segredos** conforme a seção **Configuração local obrigatória** abaixo. Edite `.env.test` no editor de sua preferência.

**4. Inicie e confira os serviços:**

```bash
sudo docker compose --env-file .env.test up --build -d
sudo docker compose --env-file .env.test ps
sudo docker compose --env-file .env.test logs -f server community-worker
```

Aguarde o servidor conectar ao MongoDB. `Ctrl+C` sai dos logs sem parar os serviços. Se seu usuário já tem acesso ao Docker, pode omitir `sudo`.

**5. Abra [http://localhost:3000/community](http://localhost:3000/community)** e entre pelo GitHub. Saúde da API: [http://localhost:3001/api/health](http://localhost:3001/api/health).

### Rodar no Windows — PowerShell

**1. Instale [Git](https://git-scm.com/downloads) e [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/).** Use o backend WSL 2 com containers Linux e siga os requisitos do instalador. Abra o Docker Desktop e aguarde o mecanismo iniciar.

**2. No PowerShell, baixe a branch e copie o exemplo:**

```powershell
git clone --branch feat/github-community-mvp https://github.com/phzl0/ProgressHub.git
cd ProgressHub
Copy-Item example.env .env.test
notepad .env.test
```

Copie o arquivo somente na primeira instalação; não sobrescreva uma configuração existente. Node.js e MongoDB rodam nos containers.

**3. Preencha a configuração obrigatória** da próxima seção, salve e feche o editor.

**4. Construa e inicie:**

```powershell
docker compose --env-file .env.test up --build -d
docker compose --env-file .env.test ps
docker compose --env-file .env.test logs -f server community-worker
```

Use `Ctrl+C` para sair dos logs. Não use `sudo` no PowerShell.

**5. Abra [http://localhost:3000/community](http://localhost:3000/community)** e entre pelo GitHub. O Docker Desktop precisa permanecer em execução.

### Configuração local obrigatória — ambos os sistemas

1. No GitHub, abra **Settings → Developer settings → OAuth Apps → New OAuth App** ([atalho](https://github.com/settings/developers)). Crie uma aplicação exclusiva para esta cópia local.
2. Defina **Homepage URL** como `http://localhost:3000` e **Authorization callback URL** exatamente como `http://localhost:3001/api/community/auth/callback`.
3. Copie o Client ID e o Client Secret para `.env.test`. Gere dois segredos diferentes para sessão e criptografia. O comando abaixo usa Node dentro de um container temporário e funciona no terminal Linux e no PowerShell; no Linux, acrescente `sudo` se necessário:

```bash
docker run --rm node:22-alpine node -e "const c=require('node:crypto'); console.log('SESSION_SECRET='+c.randomBytes(32).toString('hex')); console.log('GITHUB_TOKEN_KEY='+c.randomBytes(32).toString('hex'))"
```

4. Em `.env.test`, ajuste estas linhas com **seus próprios valores**:

```dotenv
MONGODB_URI=mongodb://mongodb:27017/usersDB
CLIENT=http://localhost:3000
REACT_APP_PROD=http://localhost:3001/api
GITHUB_CLIENT_ID=SEU_CLIENT_ID
GITHUB_CLIENT_SECRET=SEU_CLIENT_SECRET
GITHUB_CALLBACK_URL=http://localhost:3001/api/community/auth/callback
SESSION_SECRET=COLE_O_PRIMEIRO_SEGREDO_GERADO
GITHUB_TOKEN_KEY=COLE_O_SEGUNDO_SEGREDO_GERADO
```

Os textos `SEU_...` e `COLE_...` são instruções, não valores prontos. `GITHUB_TOKEN_KEY` precisa ter 64 caracteres hexadecimais. As credenciais ilustrativas do exemplo não autenticam contas reais. Google, Todoist, TickTick e Gemini não são necessários para usar a comunidade GitHub.

Não publique `.env.test` ou segredos. Preserve a chave de tokens junto do backup: trocá-la impede ler tokens já salvos e exige reconectar contas. Para outras opções, veja o [guia da comunidade](https://github.com/phzl0/ProgressHub/blob/feat/github-community-mvp/docs/GITHUB_COMMUNITY.md).

### Atualizar, parar e conferir

Na pasta `ProgressHub`, já na branch da comunidade:

```bash
git pull --ff-only
docker compose --env-file .env.test up --build -d
```

No Linux, use `sudo` nos comandos Docker se necessário. `git pull` atualiza os arquivos; o Compose reconstrói e executa a nova versão.

Para parar sem remover o banco:

```bash
docker compose --env-file .env.test down
```

Não acrescente `-v`, pois remove o volume do MongoDB. O worker local só sincroniza enquanto Docker e computador estiverem ligados. Falhas de OAuth pedem conferir a URL de retorno; falhas de dados pedem conferir os logs de `server` e `community-worker`.

## Publicar a sua cópia em um servidor

A arquitetura preparada usa **Vercel para a interface**, **Render para API e sincronização** e **MongoDB Atlas para persistência**. O navegador usa a origem da interface; o caminho `/api` é encaminhado até o Render. Não coloque a URI do Atlas ou o Client Secret no frontend.

### 1. Banco e GitHub OAuth

- Prepare seu banco Atlas com usuário restrito à aplicação e acesso de rede compatível com os endereços de saída do Render. O banco usado pela aplicação é `usersDB`.
- Crie uma OAuth App para o ambiente hospedado, separada da local. A homepage é a URL HTTPS da interface; o callback é essa mesma origem seguida de `/api/community/auth/callback`.
- Para migrar uma instalação existente, preserve `GITHUB_TOKEN_KEY` e siga [backup e restauração](https://github.com/phzl0/ProgressHub/blob/feat/github-community-mvp/docs/BACKUP_RESTORE.md). Clonar o repositório não transfere usuários, histórico ou demos.

### 2. API no Render

Para uma instalação nova, use o [`render.yaml`](https://github.com/phzl0/ProgressHub/blob/feat/github-community-mvp/render.yaml) da branch da comunidade, ou configure um Web Service Docker com Dockerfile `server/Dockerfile` e contexto `server`. Se o serviço já existir, atualize sua configuração em vez de criar outro. Confirmar a criação de um Blueprint inicia a primeira publicação.

No ambiente do serviço, configure:

| Variável | Valor / finalidade |
| --- | --- |
| `NODE_ENV` | `production` |
| `COMMUNITY_WORKER_MODE` | `embedded`, para API e sincronização no mesmo serviço |
| `MONGODB_URI` | Sua conexão privada Atlas |
| `MONGODB_DB` | `usersDB` |
| `CLIENT` | Origem HTTPS exata da sua interface, sem caminho ou barra final |
| `GITHUB_CALLBACK_URL` | `CLIENT` seguido de `/api/community/auth/callback` |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | OAuth App desse ambiente |
| `SESSION_SECRET`, `GITHUB_TOKEN_KEY` | Segredos privados; preserve os existentes numa migração |
| `COMMUNITY_ADMIN_GITHUB_IDS` | IDs numéricos GitHub dos administradores, separados por vírgula |
| `TRUST_PROXY` | Quantidade validada de proxies no caminho real; não copie um número sem verificar |

O Render fornece `PORT`. O health check é `/api/health`: deve retornar HTTP 200 com `{"status":"ok"}` antes de testar o login. Um serviço criado ou uma URL existente não comprova que o backend esteja funcionando.

### 3. Interface na Vercel e conexão com a API

Com **Node.js 22.12 ou superior** instalado, execute na raiz da sua cópia, substituindo o exemplo pela origem HTTPS real da sua API Render, sem `/api`:

```bash
node scripts/prepare-vercel.mjs https://SUA-API.onrender.com
```

Esse comando gera `client/vercel.json` com o encaminhamento de `/api`; não executa deploy. Em uma cópia própria, confira a origem gerada antes de publicá-la. O arquivo atual do projeto aponta para a API de referência deste projeto; substitua-a se estiver criando outro servidor.

Na Vercel, use a branch `feat/github-community-mvp`, pasta raiz `client`, instalação `npm ci`, build `npm run build` e saída `build`. Deixe `REACT_APP_PROD` sem configuração para o build usar `/api`. Depois de confirmar a URL pública, atualize `CLIENT`, o callback no Render e o callback da OAuth App com essa mesma origem.

**Não basta mudar `.env.test` para apontar um frontend local à API hospedada:** a origem permitida, cookies e o callback também precisam combinar. Para participar do servidor existente, use a interface oficial; para desenvolver isoladamente, use a instalação Docker local.

### 4. Validar o ambiente

Confira API saudável, login/logout reais pelo domínio público, persistência no Atlas, sincronização e acesso com duas contas. O Blueprint e a configuração Vercel mantêm deploy automático desligado; commits não são uma confirmação de publicação. Esta documentação não executa deploy nem altera serviços.

No [Render Free](https://render.com/docs/free), o serviço pode pausar após 15 minutos sem tráfego. Enquanto pausado, o worker embutido não sincroniza; no próximo acesso pode haver espera de inicialização. Veja [Render e suas limitações](https://github.com/phzl0/ProgressHub/blob/feat/github-community-mvp/docs/RENDER_FREE.md) e [preparação de produção](https://github.com/phzl0/ProgressHub/blob/feat/github-community-mvp/docs/PRODUCTION_READINESS.md).

## Testes

Na branch da comunidade, depois de `npm ci` em cada pasta:

```bash
cd client && npm test && npm run build
cd ../server && npm test
```

## Limites

- A interface está publicada em [progress-hub-ten.vercel.app](https://progress-hub-ten.vercel.app/), mas a API hospedada respondia com erro 503 em 30/12/2026. Até ela voltar, use a instalação local.
- Limites e falhas das APIs do GitHub podem atrasar a sincronização.
- As regras de pontuação ainda podem mudar.

## Créditos e licença

O Progress Hub evolui a partir do [QuestLog, de hussaino03](https://github.com/hussaino03/QuestLog), sob a [licença MIT](LICENSE).

Adaptação e manutenção: [phzl0](https://github.com/phzl0).
