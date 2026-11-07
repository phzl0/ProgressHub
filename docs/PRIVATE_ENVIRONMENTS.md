# Ambientes privados — Beta local

## Objetivo e estado

Upgrade do Progress Hub para professores, turmas e equipes acompanharem projetos públicos do GitHub em uma interface própria. Implementado na branch `feat/private-learning-environments`. Esta entrega não altera o site público, o Render, a Vercel, as credenciais online ou o Atlas de produção.

A plataforma padrão mantém login GitHub, criação, lista de ambientes e aceite de convites. Ao entrar em um ambiente, ela é substituída por um painel privado: navegação vertical à esquerda, dashboard, participantes, projetos, atividades e chat exclusivo. No canto inferior esquerdo, **Voltar ao Progress Hub** retorna à comunidade. O chat e o feed globais não são montados dentro do painel privado.

## Papéis e permissões

| Ação | Responsável | Participante | Não membro |
| --- | --- | --- | --- |
| Criar ambiente com GitHub | Sim, qualquer conta nesta beta | Sim, como dono do novo ambiente | Exige login |
| Acessar painel | GitHub + senha adicional | GitHub + convite aceito | Não |
| Gerar, renovar e revogar convite | Sim, gestão desbloqueada | Não | Não |
| Consultar turma e indicadores compartilhados | Sim | Sim | Não |
| Vincular projeto próprio do GitHub | Sim | Sim | Não |
| Criar atividade e avaliar entrega | Sim | Não | Não |
| Enviar/atualizar entrega própria | API permite; interface do responsável foca avaliação | Sim | Não |
| Ver entrega e comentário de avaliação | Todas do ambiente | Somente as próprias | Não |
| Chat | Ler, enviar e moderar mensagens | Ler, enviar e excluir as próprias | Não |
| Atualizar dados do GitHub | Seus dados ou de um membro | Somente os próprios | Não |
| Remover participante/trocar nome ou senha | Sim | Não | Não |
| Sair do ambiente | Não; dono permanece | Sim, com confirmação | Não |

A senha de gestão não substitui a identidade GitHub nem concede o papel de dono. Ela usa bcrypt com custo 12 e não é devolvida pela API. Aceita pelo menos 10 caracteres e no máximo 72 bytes. O desbloqueio dura duas horas na sessão atual. Trocar a senha invalida outros desbloqueios; a gestão também pode ser bloqueada manualmente.

Convites têm 48 caracteres hexadecimais aleatórios, duração de sete dias e somente o hash persistido. Gerar outro invalida o anterior. Revogar impede novas entradas; não remove membros existentes. O aceite exige ação explícita e explica os dados compartilhados. O link carrega o código no fragmento `#environments?invite=...`, que não é enviado ao servidor ao carregar a página. O código é preservado temporariamente em sessionStorage para retomar após OAuth; sai dali ao ser aceito. Compartilhe o convite somente com a turma. Nesta beta, qualquer conta GitHub com o convite pode entrar.

## Funcionalidades

- **Dashboard:** membros, commits observados, PRs e issues criados, pendências, próximas atividades e composição de linguagens. Responsável vê totais da turma; participante vê seus indicadores.
- **Participantes:** perfil público em janela, tabela de atividade, data da coleta, período de 7/30/90 dias, dados por repositório e linguagens. Não há classificação automática de desempenho.
- **Projetos:** participante escolhe um repositório público de sua própria conta; lista dos 100 repositórios públicos mais recentemente atualizados ou digitação de `usuario/repositorio`. Verificação de propriedade e visibilidade no GitHub, nome e descrição do projeto. Não concede acesso a repositórios privados, de organizações ou de terceiros nesta versão.
- **Atividades:** título, descrição/critérios, prazo e repositório de referência opcional. O campo de prazo usa o fuso do dispositivo; datas são armazenadas em UTC e exibidas em Brasília.
- **Entregas:** projeto próprio já vinculado e observação. Envio após prazo é aceito e sinalizado. Uma entrega por pessoa/atividade; pode atualizar antes da avaliação. Responsável comenta e pode reabrir. Versões impedem que uma avaliação antiga sobrescreva uma entrega alterada ou outra avaliação.
- **Chat privado:** somente membros, mensagens de até 600 caracteres, atualização a cada dez segundos com a aba visível, histórico de 50 mensagens por página, exclusão da própria mensagem ou moderação pelo responsável. Ler histórico anterior pausa a atualização automática até voltar às recentes. Sem anexos ou chat de voz nesta beta.
- **Configurações:** convite, nome, senha, remoção de membros. A saída ou remoção encerra novos acessos imediatamente na API; os registros já compartilhados permanecem para acompanhamento do responsável.

Projetos, mensagens, entregas e avaliações privadas não são publicados no feed ou nas coleções públicas. Não geram XP nem mudam o ranking. Os perfis públicos continuam com as regras públicas existentes, sem expor entregas ou notas privadas.

## O que os indicadores realmente medem

A coleta é **manual**, acionada em Atualizar meus dados ou Atualizar na tabela do responsável. Há intervalo mínimo de cinco minutos por pessoa, ambiente e período; um lease impede coleta simultânea. Uma falha preserva a coleta anterior e permite nova tentativa depois de 30 segundos. O responsável coleta informações públicas usando sua própria credencial GitHub, sem usar o token do aluno.

Só entram os até cinco repositórios vinculados por pessoa naquele ambiente:

- Commits são as contribuições que o GitHub associa ao autor na sua API de contribuições. Aplicam-se as regras do próprio GitHub, como branch padrão/gh-pages e autoria reconhecida. Não é uma contagem de todos os commits de todas as branches.
- PRs e issues são os itens **criados pelo participante** nos repositórios vinculados dentro das datas consultadas. A busca usa datas de calendário UTC; há aproximação nos limites do período em relação ao horário exato dos commits.
- Linguagens são os bytes atuais por linguagem dos repositórios. São composição do código completo, não quantidade escrita pelo aluno nem domínio da tecnologia.
- Última atividade observada considera commits, criação de PRs e issues nessa coleta, nesses projetos. Não cobre review, comentário, merge feito por terceiros ou toda a atividade no GitHub.
- Truncamento pela API (100 repositórios/100 contribuições) ou busca incompleta sinaliza **dados parciais**. Repositório tornado privado é ignorado e sinalizado como parcial; não é consultado seu conteúdo privado.
- Sem snapshot, o painel mostra “Não coletado”. Datas de coleta permitem diferenciar dados antigos de atividade recente. Um zero no resumo não prova inatividade.

Não há avaliação automática por quantidade de commits e não há IA nesta funcionalidade.

## Executar no PC sem tocar a produção

Use uma pasta separada. Esses comandos baixam a branch de desenvolvimento, preservando a instalação anterior:

```bash
cd ~/Projetos
git clone --branch feat/private-learning-environments --single-branch https://github.com/phzl0/QuestLog.git ProgressHub-Ambientes
cd ProgressHub-Ambientes
```

Crie a configuração local. O container abaixo executa apenas o gerador, sem rede; as imagens Docker precisam ter sido baixadas previamente. Não precisa instalar Node no PC:

```bash
sudo docker pull node:22-alpine
sudo docker run --rm --network none --user "$(id -u):$(id -g)" -v "$PWD:/work" -w /work node:22-alpine node scripts/init-environments-local.cjs
```

O arquivo `.env.environments.local` é privado e ignorado pelo Git. O gerador cria novas chaves locais e nunca copia uma URI de produção. Se já existir, não substitui nada.

**Login de teste, sem GitHub:** abra **Ambientes** e use **Criar conta de teste**. Escolha um usuário (`professor` ou `aluno`, por exemplo) e uma senha de teste de pelo menos oito caracteres. Para testar os dois papéis ao mesmo tempo, use uma janela normal e outra anônima. A senha de gestão do ambiente continua separada da senha da conta. Na aba Projetos, busque o repositório fictício para testar vínculos e indicadores, sem consultar o GitHub. Convites, chat e entregas usam o banco local.

O Compose local habilita esse modo. Ele exige `NODE_ENV=development`, `LOCAL_TEST_LOGIN=1`, interface em loopback e MongoDB local. Em produção ou com Atlas, a API não oferece esse login e recusa sessões de contas de teste. Defina `LOCAL_TEST_LOGIN=0` no `.env.test` para desativá-lo no Compose padrão.

**Opcional, para testar GitHub real:** crie um OAuth App GitHub separado para este laboratório em Settings → Developer settings → OAuth Apps. Não edite o aplicativo que atende ao site público:

| Campo | Valor |
| --- | --- |
| Application name | Progress Hub — Laboratório local |
| Homepage URL | `http://localhost:3100` |
| Authorization callback URL | `http://localhost:3101/api/community/auth/callback` |

Copie Client ID e Client Secret desse novo aplicativo para `GITHUB_CLIENT_ID` e `GITHUB_CLIENT_SECRET` do `.env.environments.local`. Não envie os valores por chat nem os adicione ao Git. `COMMUNITY_ADMIN_GITHUB_IDS` é opcional no laboratório; não é necessário para criar um ambiente privado.

Suba o laboratório:

```bash
sudo docker compose -p progresshub-environments --env-file .env.environments.local -f compose.environments.yml up -d --build
```

Abra **http://localhost:3100/#environments**. API em `127.0.0.1:3101`; MongoDB sem porta publicada. A configuração fixa a URI interna `mongodb://mongodb:27017/progresshub_environments_lab` e volume próprio `progresshub-environments_environments_data`, independentemente de qualquer URI Atlas em arquivos antigos. As portas 3000/3001 da instalação anterior permanecem livres para ela.

Depois de novas alterações nessa branch:

```bash
cd ~/Projetos/ProgressHub-Ambientes
git pull --ff-only
sudo docker compose -p progresshub-environments --env-file .env.environments.local -f compose.environments.yml up -d --build
```

Atualize o navegador com Ctrl + Shift + R. Para parar sem apagar dados:

```bash
sudo docker compose -p progresshub-environments --env-file .env.environments.local -f compose.environments.yml down
```

Não use `down -v` se deseja preservar o laboratório. Windows: use Docker Desktop e execute os comandos de Docker/Git sem `sudo`; no PowerShell, gere a configuração com `docker run --rm --network none -v "${PWD}:/work" -w /work node:22-alpine node scripts/init-environments-local.cjs` após baixar a imagem. O restante das URLs é igual.

## Roteiro de teste funcional

1. Professor entra com GitHub, abre Ambientes, cria “Turma A” com senha e verifica a troca completa de interface.
2. Cria atividade com prazo e critérios; gera convite nas Configurações.
3. Aluno usa outro perfil de navegador e outra conta GitHub, abre o convite, aceita e acessa o painel de participante.
4. Aluno vincula repositório próprio público, atualiza indicadores, envia entrega e mensagem no chat.
5. Professor vê os dados, abre o perfil em janela e avalia. Aluno vê só sua avaliação. Professor reabre e aluno reenvia.
6. Crie “Turma B”; confirme que suas mensagens/atividades não aparecem na A. Tentativa de abrir ID da B sem convite é recusada.
7. Revogue convite, remova participante, troque senha e teste bloqueios. Remoção preserva entregas anteriores.
8. Atualize a página, use tela de celular, abra/recolha menu e volte ao Progress Hub pelo canto inferior esquerdo.

Os testes automatizados usam MongoDB temporário `environments_test_*` e identidades/respostas GitHub sintéticas. Testam autorização, isolamento, senha, convites, entregas, versões, GitHub, chat, CSRF, sessão HTTP e interface. A validação real do OAuth local exige o app local acima e contas reais; o login de teste usa credenciais locais e não funciona em produção.

Validação desta entrega: **137 testes de backend aprovados com MongoDB local, sem testes ignorados; 323 testes de interface aprovados; teste do gerador local aprovado; build Vite aprovado.** Verificação no Chromium com duas sessões sintéticas percorreu criação, convite, projeto, entrega, avaliação, recarregamento, chat, isolamento, menu mobile e retorno à comunidade. A tela mobile de 390 px foi verificada sem transbordamento do conteúdo. O GitHub foi simulado nesses testes para não depender de credenciais reais nem consultar a produção.

Para repetir a validação automatizada, após instalar dependências de desenvolvimento com `npm ci --ignore-scripts` em `server` e `client`, execute os testes do servidor com `MONGODB_TEST_URI` apontando para MongoDB local descartável (não use Atlas/produção), os testes do cliente com `npm test -- --runInBand --watchAll=false` e o build com `npm run build`. O teste de configuração roda na raiz com `node --test scripts/init-environments-local.test.cjs`. O workflow do GitHub repete esses checks na branch de desenvolvimento.

## Estrutura técnica

| Caminho/coleção | Responsabilidade |
| --- | --- |
| `server/services/community/environments.js` | Permissões, senha, convites, turma, projetos, atividades, entregas e chat |
| `server/services/community/environment-github.js` | Coleta pública limitada e snapshots por período |
| `server/routes/community/environments.routes.js` | API autenticada sob `/api/community/environments`, origem, erros e persistência da sessão |
| `client/src/components/Environments/` | Hub público e interface privada responsiva |
| `learningEnvironments` | Dono, membros, hash da senha e do convite |
| `learningProjects`, `learningActivities`, `learningSubmissions` | Projetos, tarefas e entregas isolados por `environmentId` |
| `learningMessages`, `learningSnapshots` | Chat e métricas isolados por ambiente |
| `learningQuotas` | Reserva atômica do limite de criação por dono |

Limites beta: dez ambientes por dono, 100 membros por ambiente, cinco projetos por pessoa/ambiente, 200 atividades. API aplica autenticação GitHub, checagem de membro/dono em cada acesso, senha adicional para dono, proteção de origem em POST, no-store e limitador de dez tentativas de criação/desbloqueio a cada 15 minutos, além dos limites globais da comunidade. Trocar apenas o ID na URL não libera outro ambiente. Sem nova dependência de runtime.

## Publicação futura

Não publicar esta branch antes da revisão. Será necessário backup do banco online, testes com duas contas reais, validação de coleta do GitHub, revisão das permissões e publicação coordenada da API e interface. Os índices são criados na inicialização; não há migração destrutiva nem restauração do banco local sobre produção. Os dados do laboratório não devem ser enviados para o Atlas real.

## Ideias a desenvolver

- Rubricas, pesos e notas lançadas manualmente; exportação CSV/PDF.
- Convites direcionados e aprovação individual, papéis de monitor e coadministrador.
- Equipes por atividade, repositórios de organizações e GitHub Classroom.
- Entregas com PR/commit específico e evidências imutáveis; hoje a entrega aponta para um repositório mutável.
- Edição/arquivamento de atividades e projetos, histórico de revisões e auditoria administrativa.
- Recuperação da senha de gestão com reautenticação GitHub; hoje não há recuperação automática.
- Política de retenção, exclusão completa do ambiente e exportação dos dados do participante.
- Atualização agendada e notificações de prazos com orçamento/limites definidos.
- Melhor paginação de turmas grandes e gráficos de evolução sem confundir volume com qualidade.

Para uso institucional com alunos menores de idade, definir com a instituição consentimento, finalidade, visibilidade e retenção antes de coletar dados reais.
