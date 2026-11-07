# Design do Progress Hub

O dashboard público e o painel privado de Ambientes compartilham a escala de tipografia e espaçamento. Os estilos estão em `dashboard-design.css` e `environments.css`. O projeto não tem `@/components/ui`; use os componentes existentes antes de introduzir outra biblioteca. Ícones: `lucide-react`.

- **Espaçamento:** escala de 8 px para padding, margem e gap; 4 px para microajustes de ícones e badges.
- **Tipografia:** títulos de página entre 24 e 30 px em negrito; títulos de seção de 16 a 18 px semibold; textos de apoio de 14 px; KPIs de 30 a 36 px com números tabulares.
- **Layout:** menu vertical retrátil, cabeçalho com busca, perfil e avisos, e rolagem independente nos Ambientes. No celular, o menu abre sobre o painel. O dashboard público preserva sua navegação principal.
- **Temas:** use tokens CSS para fundo, superfície, texto, bordas e estados. Contraste: 4,5:1 em texto normal e 3:1 em texto grande. Use texto e ícone junto à cor. Respeite a preferência por movimento reduzido.
- **KPIs:** rótulo à esquerda, ícone à direita, valor e variação. Exiba “Sem comparação” quando não houver base válida. “—” representa dado não coletado; zero representa medição zero.
- **Tabelas:** cabeçalhos curtos em caixa alta, números à direita, status centralizado, destaque sutil de linha e paginação. No celular, limite a rolagem horizontal à tabela.
- **Gráficos:** use uma paleta curta, unidades compactas e tooltips no mouse e no foco do teclado.
- **Estados:** preserve o espaço do conteúdo com skeletons, indique uma ação nos estados vazios e ofereça nova tentativa ao falhar o carregamento.

## Acompanhamento em Ambientes

- **Visão geral → Evolução de commits:** exibe dia ou intervalo em UTC. Para coletas antigas sem dados diários, atualize os dados para preencher o gráfico.
- **Participantes → Atividade por participante:** alterna commits, PRs e issues e abre o detalhe de cada pessoa. Sinaliza coletas parciais. A tabela lista dez pessoas por página; o gráfico, oito.
- **Variação:** compara a coleta atual com a anterior da mesma janela quando ambas estão completas e há base diferente de zero. Não é comparação com o mês anterior. Não há percentuais inventados para membros ou pendências.
- **Busca e avisos:** cobrem pessoas, projetos e atividades do ambiente aberto. Avisos mostram entregas para avaliar ao responsável e prazos próximos ou vencidos aos convidados.
- **Rodapé do menu:** **Voltar ao Progress Hub** mantém a sessão e a participação; **Sair da conta** encerra a sessão após confirmação; **Sair deste ambiente** remove a participação do convidado.

Para testar sem GitHub, use as contas locais, vincule o Projeto Demo e clique em **Atualizar**. Os dados do projeto fictício são simulados. No futuro, exportação CSV e comparação entre períodos fechados podem ajudar a acompanhar a turma sem confundir o volume de commits com qualidade do trabalho.
