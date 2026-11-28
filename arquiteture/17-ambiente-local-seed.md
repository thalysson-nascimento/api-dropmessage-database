# Ambiente local integrado e novas telas

## Estado

Implementação em ambos os repositórios. PostgreSQL local: `datingmatch_local` em `127.0.0.1:5432`; Redis local: DB 8. As 36 migrations existentes foram aplicadas com sucesso somente nesse banco novo. Nenhum acesso de escrita ao banco Railway foi feito nesta entrega.

O modo local usa as rotas, serviços HTTP, autenticação JWT e Socket.IO reais. Serviços externos usam adaptadores separados. O entrypoint de produção não importa nenhum arquivo de `local-fixtures`.

## Executar

Backend (`C:/Users/thalysson/projetos/api-dropmessage-database`):

```powershell
npm run migrate:local
npm run seed:local
npm run dev:local
```

Frontend (`C:/Users/thalysson/projetos/app-dropmessage`):

```powershell
npm run start:local
```

Abrir `http://127.0.0.1:4301/local`. A página permite entrar diretamente nos cenários sem preencher o login. O login normal também funciona com as contas abaixo, usando a senha fictícia `DatingLocal123!`.

| Conta | Cenário |
| --- | --- |
| antiga@datingmatch.local | Conta antiga publicada, uma foto, novas etapas ainda opcionais |
| completa@datingmatch.local | Perfil completo, três fotos, interesses e resposta |
| premium@datingmatch.local | Assinatura ativa fictícia |
| limite@datingmatch.local | Curtidas esgotadas para testar recompensa |

API local: `http://127.0.0.1:3001`. Saúde: `GET /local/health`.

`seed:local` usa upsert com IDs estáveis e conserva interações já realizadas. Para restaurar os cenários iniciais, pare a API e use `npm run reset:local`: este comando apaga **apenas o banco descartável datingmatch_local**, reaplica as migrations e executa o seed. O guard exige host local e o nome exato desse banco. O `.env` de produção não é usado pelos comandos locais. As outras bases da máquina são preservadas.

## Dados de teste

- 30 contas fictícias, incluindo uma desativada; preferências, localização, descrição, língua, galeria, recompensa e catálogos de hobbies/países.
- Descoberta com mais de uma página e perfis permanentes; uma curtida recíproca pendente para gerar um match novo.
- Dois matches iniciais: um com conversa e outro sem mensagens; fotos normais e de visualização única no privado.
- 55 mensagens globais visíveis, três páginas de histórico, comentários, reações, fotos e uma mensagem removida com notificação correspondente.
- Notificações de perfil, match e chat global; contagem e marcação de leitura reais.
- Timeline ativa e expirada; perfis Sophia/David de IA; conta premium e conta com franquia esgotada.

As fotos são assets fictícios locais de David/Sophia reutilizados; não foram copiadas informações de usuários reais nem imagens do banco hospedado.

## Integrações simuladas

- Uploads: o adaptador Angular envia os arquivos somente ao endpoint de fixtures `POST /local/upload`. Este valida domínio, tipo declarado e limite de 5 MB, verifica participação em conversas e persiste os registros no banco local. Imagens ficam em `.local-assets`, ignorado pelo Git. O fluxo de upload direto Cloudinary de produção permanece separado.
- AdMob: o compartilhamento usa a confirmação já existente e a autorização simulada do adaptador local. Não há impressão real de anúncio. A recompensa por curtidas usa o mock web existente.
- Assinatura: catálogo fictício, checkout local e `POST /local/subscribe`; ativar/cancelar altera somente os registros locais. Nenhum cartão ou cobrança real é necessário.
- Cadastro/e-mail: bypass automático removido antes da publicação. Novas contas permanecem não verificadas até informar o código. O servidor local mantém apenas a fixture explícita `123456`, sem enviar e-mail. O servidor de produção usa o código real, válido por 15 minutos e consumido atomicamente uma única vez.
- Produção: `npm start` inicia exclusivamente `dist/server.js`; os adaptadores `scripts/local` e `src/local-fixtures` não participam do build de produção nem são iniciados pelo deploy. O `railway.toml` prepara o cliente Prisma e aplica as migrations antes de iniciar a nova API.
- Teste sem bypass: `node scripts/local/email-bypass.smoke.cjs` verifica que cadastro e login não marcam automaticamente o e-mail como verificado.


O harness não inicia os workers de expiração/limpeza de produção. Os assets de fixtures são públicos e fictícios; a validação de visualização única é exercitada pelos endpoints reais, mas entrega/assinatura/expiração de URL Cloudinary requer homologação específica depois. Hardware Capacitor, OAuth real, webhook Cloudinary e anúncios reais não são validados por mocks.

## Telas e comportamento

- O quarto botão agora abre `/home/main/more`. Header com foto arredondada e detalhes, editor, boxes com etapas pendentes/concluídas e indicação explícita de que são opcionais. Há acessos a planos, chat global, IA e configurações de perfil.
- Links das etapas abrem `/home/profile-editor?step=photos|answers|goal|interests`, na etapa correspondente. Para perfis publicados, o editor abre apenas a seção solicitada, permite salvar e voltar à área Mais sem republicar ou exigir o novo onboarding inteiro. A conta antiga não é bloqueada por esses avisos.
- Notificações mantêm destinos e regras existentes, com tiles suaves, avatar do autor e reação/ação no badge circular. Conteúdo continua escapado e fotos de visualização única não ganham thumbnails.
- Novo match ocupa a tela com foto, gradiente, cidade, ícone de localização, bandeira do país, nome, interesses e descrição. Sem selo de verificação. Fechar volta à descoberta; conversar configura o match correto e abre `/home/chat-message`.
- Causa corrigida: a descoberta antes só marcava `matched=true`; não navegava. Agora usa `matchId` retornado e hash público do perfil para abrir a tela. O backend também recupera o match ativo em uma curtida repetida, sem cobrar novamente ou emitir notificações duplicadas. O caminho legado de eventos de match continua aceito. Perfil removido tem estado amigável.
- Coroa e globo mantêm os destinos `/home/list-subscription` e `/home/global-chat`. Textos novos possuem português e inglês.

## Backend e migrations futuras

O único acréscimo de contrato público nesta rodada é `countryCode` opcional nas respostas de perfil, derivado de `UserLocation.countryCode`, que já existe. Não exige tabela ou migration nova.

As novas tabelas de perfil são as da migration existente `20261127010000_persistent_dating_profiles`; `20261012000000_global_chat_no_expiration` também foi validada na base local. A ativação futura no Railway continua sendo uma operação separada, com backup, conferência de status e publicação do backend antes do frontend. Não enviar scripts/contas de fixtures nem rodar `seed:local` contra o banco hospedado.

## Arquivos principais

Frontend: `src/local-main.ts`, `src/environment.local.ts`, `src/local-fixtures/*`, `angular.json`, `tsconfig.local.json`, `main/more/*`, `match/*`, `main/discover/*`, `main/notification/notification-item/*`, editor, ícones/navegação e traduções.

Backend: `scripts/local/{config,migrate,reset,seed,server,smoke}.cjs`, scripts npm, `.gitignore` e serializador `datingProfileRepository.ts`.

## Verificação

- Frontend: 215 testes da configuração dating passaram, incluindo novos testes de match e etapas opcionais.
- Backend: 148 testes passaram e build TypeScript aprovado.
- Builds Angular local e produção aprovados. Avisos de orçamento de CSS e CommonJS já existentes permanecem.
- `npm run test:local`: integração HTTP com login, perfil antigo, descoberta, imagens locais, paginação, notificações/contador, matches, fotos, validação e assinante.
- Conferência visual nesta rodada ficou indisponível por falha de conexão da ferramenta de navegador. Os servidores ficaram disponíveis para revisão manual.

## Correções de perfil e detalhes

Perfil: botão circular de voltar no topo, conteúdo em coluna e espaçamento entre os grupos. Títulos, descrições e chamada premium em pt/en. Detalhes de IA: host ocupa 100% da largura do slide, conteúdo com scroll vertical, imagem de fundo disponível enquanto o vídeo carrega e informações atualizadas por GET /ai-profiles, preservando cache válido se houver erro. O endpoint aceita language=pt|en para as traduções de características e hobbies, mantendo o idioma da conta como padrão. O seed agora associa características, interesses e estilo de vida de Sophia/David. Conferência visual de ambas as telas concluída no navegador local; build frontend/backend e 215 testes frontend aprovados.

## Objetivos de relacionamento (até três)

O editor permite escolher até três opções, incluindo `casual` (Encontro casual) e `chat` (Só conversar), com traduções PT/EN. `PUT /dating/profile` aceita `relationshipGoals: string[]` e retorna a lista em `GET /dating/profile` e nos perfis públicos. `relationshipGoal` mantém a primeira escolha para compatibilidade com clientes antigos; quando a lista é omitida, o backend converte a escolha antiga em uma lista. Uma lista explícita vazia limpa a seleção no rascunho, mas a publicação exige pelo menos uma opção. Duplicatas, valores desconhecidos e mais de três opções são rejeitados.

Migration `20261127020000_multiple_relationship_goals`: adiciona a coluna de lista, copia a escolha antiga e limita a três entradas. Aplicada somente ao `datingmatch_local`. Deve ser aplicada no banco hospedado antes de publicar essa funcionalidade, junto do backend atualizado; nenhum comando foi executado no Railway.

Teste integrado: `node scripts/local/relationship-goals.smoke.cjs` no backend com a API local ativa. Cria uma conta fictícia e verifica persistência, reabertura, rejeição de quatro escolhas/duplicatas e compatibilidade com o contrato antigo.

## Preferência obrigatória sem seleção automática

O cadastro tem uma etapa `lookingFor` própria após Identidade: Homem, Mulher ou Ambos. Novos perfis iniciam sem seleção; Continuar permanece desabilitado até a escolha. A API aceita `lookingFor: ""` em rascunhos e exige `male`, `female` ou `both` na publicação. A leitura de um cadastro ainda sem essa informação retorna string vazia, sem completar com `both`. Contas existentes preservam sua preferência salva. Não exige migration adicional.

## Descoberta sem perfis de seed

Os perfis fictícios `local-profile-*` foram despublicados apenas no banco local para testar a home vazia com Sophia/David. `node scripts/local/hide-seeded-discovery.cjs` oculta esses perfis sem apagar dados. Para reativar os cenários de descoberta do seed (inclusive antes de rodar o smoke geral que pressupõe pessoas disponíveis), usar o mesmo script com `--restore`; após o teste, executar novamente sem argumento. A home e os assets estão descritos em `16-home-companhias-ia.md`.

## Edição de um perfil já cadastrado

Em Mais, a identidade/Editar meu perfil abre `/home/profile-editor?step=photos`; qualquer perfil já publicado também abre Fotos por padrão quando acessa o editor sem seção. Voltar fecha primeiro um modal aberto e, em seguida, retorna a `/home/main/more`, sem percorrer as etapas do cadastro. Salvar uma seção também retorna a Mais, com `publish:false`.

O primeiro bloco é Sobre você (`step=about`), reunindo nome, frase, nascimento, altura, identidade e preferência. Nome é somente leitura desde a criação da conta; nascimento e identidade são bloqueados depois da publicação inicial. Frase, altura e quem conhecer permanecem editáveis. Contas legadas podem manter altura vazia ao editar apenas a frase. As outras seções continuam disponíveis, com as traduções `dating.steps.*` corrigidas em PT e EN.

A API `PUT /dating/profile` rejeita alterações ao nome e, em perfis publicados, ao nascimento/identidade antes de gravar dados. Datas legadas `DD/MM/YYYY` são comparadas à representação ISO do editor. O preenchimento de nascimento e identidade no cadastro inicial continua permitido. Não há migration adicional.
