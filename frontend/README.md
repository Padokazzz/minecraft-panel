# Interface do painel Bedrock

A interface usa Next.js 16, React 19, TypeScript e Tailwind CSS. Consulte o [guia de instalação](../README.md#instalação-local) para configurar a API, o acesso SSH e as contas.

![Visão geral do painel com métricas de demonstração](../docs/images/visao-geral.png)

## Desenvolvimento

Com a API em execução, rode os comandos na pasta `frontend`.

```bash
npm ci
npm run dev
```

Abra [localhost:3000](http://localhost:3000). Por padrão, o navegador procura a API no mesmo protocolo e host, na porta 3001.

## Configuração

Para usar outra origem, defina `NEXT_PUBLIC_API_URL` em `.env.local`, sem o sufixo `/api` e sem barra final. Reinicie o servidor de desenvolvimento após alterar o arquivo. Em produção, configure as variáveis públicas antes de executar `npm run build`.

Para uma prévia somente leitura, use `NEXT_PUBLIC_READ_ONLY=1` na interface e `PANEL_READ_ONLY=1` na API. A API é responsável por bloquear as operações de escrita. Nunca inclua segredos nas variáveis `NEXT_PUBLIC_*`.

## Verificação

- `npx tsc --noEmit --incremental false` verifica os tipos.
- `npm run build` gera a versão de produção.
- `npm start` serve o último build.

Veja os [perfis de acesso](../README.md#perfis-de-acesso) para comparar as telas de administrador e operador.
