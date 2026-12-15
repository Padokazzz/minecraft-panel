# Auditoria visual do painel Bedrock

Revisão local de 15/12/2026 · branch `fix/diagnostico-update`

| Área | Problema observado | Decisão aplicada |
|---|---|---|
| Entrada | Nome em inglês, fundo em degradê e símbolo diferente do painel | Marca Bedrock e paisagem em pixel art reutilizadas no servidor. Campos com rótulos fixos. |
| Navegação | A rota inicial ainda continha a página padrão do Next.js | Encaminhamento para o painel ou login. Apenas perfis com Terminal veem a troca de abas. |
| Estado do jogo | Estado abaixo das métricas, indicação duplicada e nomes repetidos | Estado, versão e ocupação no topo. Nomes em uma lista expansível. Falta de resposta tem um texto próprio. |
| VPS | Quatro cartões coloridos com o mesmo peso e vários ícones decorativos | Uma faixa com divisórias e medidores. Os gráficos têm cores e traços associados às séries. |
| Histórico | Difícil consultar amostras sem mouse | Tab para focar o gráfico, setas para navegar, Home e End para os extremos. Os valores incluem horário e unidade. |
| Falhas de leitura | Risco de interpretar dados antigos como atuais | Hora da última leitura e aviso de reconexão. Lacunas interrompem o traço. |
| Terminal | Console depois dos gráficos e do formulário, repetições de list, campo desabilitado quase invisível | Console antes dos gráficos. Agrupamento de respostas iguais consecutivas. Registro original e download preservados. |
| Atualização | Formulário aninhado no Terminal e botões sem rótulos acessíveis | Uma instância do formulário para as duas abas. Rótulos para comandos, link e controles de atualização. |

## Verificação

Chrome no computador com dados reais e ações de escrita bloqueadas. Revisados o formulário, o painel e o Terminal. Verificados os períodos de 10, 30 e 60 minutos, navegação pelo teclado e alternância entre registros agrupados e originais. Cabeçalho e navegação conferidos com ampliação equivalente a aproximadamente 336 px de largura. Não houve ensaio em celular físico, com leitor de tela ou com atualização real do jogo.

Contraste calculado a partir das cores CSS. Texto principal sobre fundo geral 13,15:1, texto secundário 5,77:1, séries sobre branco 5,25:1 a 6,05:1, placeholder do console 7,69:1 e borda dos campos de login 3,12:1. São medições pontuais, sem certificação de acessibilidade.

## Temas e movimento

O padrão acompanha o navegador. O menu Aparência também permite fixar o tema claro ou escuro. A preferência fica no navegador. Com movimento reduzido, a paisagem, os gráficos e as transições ficam estáticos.
