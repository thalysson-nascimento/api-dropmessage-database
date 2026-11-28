# Incidente: schema de produção desatualizado (28/11/2026)

O app publicado recebeu `P2022`: a coluna `user.globalChatReadAt` não existia no banco utilizado pela API. A auditoria somente leitura encontrou 34 de 37 migrations aplicadas, sem migrations com falha registrada. As tabelas de perfil e as colunas novas de notificação também estavam ausentes.

## Correção realizada no banco Railway

`prisma migrate deploy` aplicou, sem reset ou exclusão de tabelas:

- `20261012000000_global_chat_no_expiration`;
- `20261127010000_persistent_dating_profiles`;
- `20261127020000_multiple_relationship_goals`.

Depois da execução foram confirmadas 37 migrations concluídas e a existência de `user.globalChatReadAt`, `notification.profileTargetId` e `dating-profile.relationshipGoals`. Consultas Prisma com todos os campos dos modelos User, DatingProfile, ProfilePhoto, ProfilePass, ProfileNote e Notification passaram usando identificadores inexistentes de diagnóstico, sem ler registros de clientes.

As contagens antes/depois permaneceram 317 usuários, 113 avatares, 50 posts e 1 match. O backfill criou 113 perfis e 113 fotos de galeria a partir dos avatares existentes.

A tentativa de gerar um dump completo local foi rejeitada pela revisão automática por envolver a cópia de dados pessoais para um arquivo local sem autorização específica. Nenhum dump foi gerado; a correção prosseguiu exclusivamente pelas migrations auditadas. As consultas de validação retornaram apenas schema e contagens.

## Prevenção

O `railway.toml` já previa migrations no pre-deploy, mas essa execução não aconteceu neste banco antes da publicação anterior. Não foi possível confirmar as configurações efetivas do serviço pelo conector Railway, que não listou projetos acessíveis; não se afirma uma causa específica para o hook não ter sido executado.

- `npm start` agora executa `prestart: prisma migrate deploy`; o CLI Prisma passa a ser dependência de runtime, disponível mesmo quando dependências de desenvolvimento são removidas.
- `server.ts` confere as tabelas e colunas do schema gerado antes de abrir a porta HTTP. Mesmo uma execução direta de `node dist/server.js` se recusa a servir com schema incompatível.
- O middleware retorna HTTP 503 e `DATABASE_SCHEMA_OUTDATED` para P2021/P2022, com mensagem amigável; não envia SQL, nomes internos ou stack traces para a interface. Erros desconhecidos também são sanitizados. Erros de validação intencionais preservam status e códigos de negócio.

Esta correção é de banco/API: o AAB 45 publicado não precisa ser recompilado para resolver a ausência das colunas.

## Validação da correção

- 167 testes automatizados passaram (zero falhas).
- Build TypeScript concluído.
- A verificação completa de tabelas e colunas escalares do Prisma passou diretamente no banco Railway após as migrations.
- O teste no aparelho deve ser repetido pelo usuário; não foi simulada autenticação de clientes de produção.
