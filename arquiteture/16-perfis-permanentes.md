# Perfis permanentes — contrato integrado DatingMatch

## Estado da entrega

Implementação local no frontend e no backend. Nenhum commit, push ou deploy foi executado. A aplicação das migrations no PostgreSQL Railway foi bloqueada pela revisão automática de aprovação, que exige confirmação explícita para esse banco compartilhado. Nenhuma migration desta tarefa foi executada.

O código novo depende da migration e da publicação do backend antes da distribuição do frontend. O AAB anterior não contém este novo layout; não foi gerado outro AAB nesta tarefa.

## Comportamento implementado

- Descoberta por perfis permanentes em /home/main/post-message, sem exigir publicação temporária na timeline.
- Header com avatar próprio, acesso aos planos para não assinantes, chat global e notificações com badges limitados visualmente a 99+.
- Card com ações laterais na ordem curtir, recado e passar; distância aproximada, nome, idade, descrição em uma linha e interesses.
- Gestos laterais navegam por fotos e respostas; gesto para cima curte e para baixo passa. Botões oferecem as mesmas ações. Toque abre o ModalComponent existente.
- Menu inferior: início, perfis curtidos, conversas e IA. Ícones SVG próprios e estado selecionado em rosa.
- Notificações em cards; notificações antigas e do chat global continuam com seus destinos existentes. Novos recados e curtidas de perfil abrem o perfil de quem interagiu; matches permitem abrir a conversa.
- Conversas mostram uma faixa de novos matches sem mensagens. Quando a conversa começa, o match passa para a lista de conversas. Mantidos o envio privado e a visualização única existentes.
- Área de perfil atualizada e acesso ao editor para contas existentes.
- Tutorial com quatro passos usando o modal compartilhado.

## Editor por etapas

Rota /home/profile-editor; /home/create-avatar também aponta para o editor novo. O acesso é autenticado, mas fica fora do layout principal para permitir concluir o cadastro.

Etapas: nome/descrição, aniversário, altura, gênero e preferência, fotos, respostas, intenção, interesses e localização opcional. A data aparece dia/mês/ano em português e mês/dia/ano em inglês; a API recebe YYYY-MM-DD e valida idade de 18 a 120 anos. Altura: inteiro de 100 a 250 cm.

Publicação exige 3 a 6 fotos e dados obrigatórios completos. Até quatro respostas de 340 caracteres, com 18 perguntas em três categorias. Catálogo de 133 interesses em 12 categorias, com seleção de até 20. As 19 chaves do catálogo antigo são mapeadas sem perder seleções ou os relacionamentos existentes com perfis de IA.

Cada avanço salva o rascunho no servidor. Erros preservam o formulário; falha no carregamento inicial mantém o editor bloqueado até a recuperação. Ao concluir, avatar e flags da sessão são persistidos antes de navegar. Contas antigas continuam publicadas com a foto existente e podem completar o editor; ao concluir o novo cadastro, passam a obedecer ao mínimo de três fotos.

Fotos são recortadas em canvas (900 x 1200), com zoom e posição horizontal/vertical. O upload segue direto ao Cloudinary, com image + thumbnail de até 160 px e confirmação pelo backend. A primeira foto é o avatar; outra pode ser marcada como principal. A API limita as fotos e verifica sua propriedade. Nenhuma URL ou public_id enviado pelo cliente é aceito como prova de upload.

## Frontend: arquivos principais

- src/app/pages/home/main/discover/*: card, gestos, detalhes, recados, curtidos, tutorial, estados de erro e limite de curtidas.
- src/app/pages/home/profile-editor/*: cadastro, rascunho, validação, recorte, galeria e sessão.
- src/app/shared/interface/dating-profile.interface.ts: contratos tipados.
- src/app/shared/data/dating-catalog.ts: catálogo localizado com IDs estáveis.
- src/app/shared/service/dating-profile/*: HTTP e contador de novas mensagens do chat global.
- src/app/shared/component/dating-icon/* e main-menu/*: ícones e navegação.
- home.component.ts, home.routing.ts e verify-user-permission.resolver.ts: entrada e fluxo do cadastro.
- main.component.*, main/chat/*, main/notification/* e main/profile/*: composição das telas existentes.
- media-upload.interface.ts e media-direct-upload.service.ts: domínio profile-photo, sem alterar os demais domínios.
- src/assets/i18n/{pt,en}.ts e interface das traduções: novos textos.
- angular.json, package.json, tsconfig.dating.spec.json: execução da suíte de regressão.
- src/dating-preview.ts e tsconfig.dating-preview.json: prévia local isolada, fora do build de produção.

## Backend: arquivos principais

No repositório api-dropmessage-database:

- src/modules/dating-profile/{datingCatalog,datingProfileContract,datingProfileRepository,datingProfileUseCase,datingProfileController}.ts.
- prisma/schema.prisma e prisma/migrations/20261127010000_persistent_dating_profiles/migration.sql.
- src/routes.ts: montagem das rotas autenticadas /dating.
- src/modules/media-upload/{mediaUploadContract,mediaDomainPublisher,mediaUploadUseCase}.ts: galeria via upload direto, sincronização do avatar e proteção de assets reutilizados.
- src/modules/delete-account/useCase/deleteAccountRepository.ts: enfileiramento das fotos da galeria para limpeza na exclusão da conta.
- src/modules/list-chat/get-list-chat/useCase/getListChatUseCase.ts: hasMessages para distinguir matches de conversas.
- src/interfaces/notification.interface.ts e serializador de notificações: destino profile.
- tests/dating-profile.test.cjs e mocks dos testes de upload.

As alterações de Google Auth que já estavam no backend antes desta tarefa foram preservadas.

## Endpoints

Todos usam o JWT atual. Requisições do domínio de perfil são JSON; os bytes das fotos continuam indo somente ao Cloudinary.

| Método | Caminho | Contrato |
| --- | --- | --- |
| GET | /dating/profile | Perfil próprio, rascunho e data de nascimento |
| PUT | /dating/profile | name, bio, dateOfBirth, heightCm, gender, lookingFor, relationshipGoal, interests, answers, photoIds, publish |
| PUT | /dating/location | latitude, longitude; coordenadas não são retornadas nos perfis |
| GET | /dating/discover?cursor=... | items e nextCursor; até 20 perfis, excluindo o próprio, contas inativas, não confirmadas e decisões anteriores |
| GET | /dating/likes?cursor=... | Perfis curtidos pelo usuário autenticado |
| GET | /dating/profiles/:hash | Perfil público disponível, identificado pelo userHashPublic |
| POST | /dating/profiles/:hash/decision | action: like ou pass; retorna liked e matchId |
| POST | /dating/profiles/:hash/comments | content com 1 a 340 caracteres; aviso privado ao destinatário |
| DELETE | /dating/photos/:id | Exclusão de foto própria; preserva o mínimo do perfil publicado e a foto principal |
| GET | /dating/global-chat/unread-count | count e hasUnread, sem marcar mensagens lidas |
| PUT | /dating/global-chat/read | Marca leitura com horário do servidor e retorna o contador atual |
| POST | /media/uploads | Novo domain: profile-photo, metadata: {}, roles image + thumbnail |

Status, reconciliação, cancelamento e webhook de /media/uploads mantêm o contrato existente. O resultado publicado de profile-photo é { id, url, thumbnailUrl }. /list-chat ganha hasMessages, preservando o formato de array e os campos anteriores.

A lista de notificações continua sendo consultada somente quando aberta; GET /notification não é usado em segundo plano. O novo badge do chat global é independente e sincroniza contagens autoritativas, inclusive na reconexão. Leitura usa um corte de horário persistido; mensagens próprias, removidas e expiradas não entram no contador. Logout remove listeners e cancela requisições pendentes.

## Persistência e compatibilidade

Novos modelos DatingProfile, ProfilePhoto, ProfilePass e ProfileNote. AboutMe, UserDescription, UserHobby, LikeUser, Match e assinaturas existentes são reutilizados. A migration é transacional e aditiva: não remove usuários, publicações ou conversas.

O avatar atual vira a primeira foto, sem novo upload. Curtidas e passes das publicações antigas são aproveitados por usuário, com deduplicação. Os hobbies existentes conservam seus IDs; o seed completa o catálogo. A nova descoberta não depende da expiração das publicações antigas. Os endpoints antigos continuam presentes para compatibilidade.

Curtidas novas são idempotentes, consomem a franquia no servidor para não assinantes e criam match quando recíprocas. O bloqueio por par de usuários evita duplicação por concorrência. O frontend mantém o fluxo existente de anúncio recompensado e a personagem Sophia no estado de limite, além dos links de planos e IA.

## Migrations pendentes e ordem de ativação

A consulta de status encontrou:

1. 20261012000000_global_chat_no_expiration (já estava pendente antes desta implementação).
2. 20261127010000_persistent_dating_profiles (nova).

A primeira preserva as mensagens globais removendo sua expiração; não altera a expiração das publicações antigas da timeline. A segunda cria os modelos, preserva dados e completa o catálogo.

Após confirmação explícita para o PostgreSQL Railway, executar no backend:

    node node_modules/prisma/build/index.js migrate deploy
    node node_modules/prisma/build/index.js generate
    npm run build

Depois: publicar o backend, conferir cadastro/descoberta em ambiente integrado e distribuir o frontend. O usuário fará os pushes. Não houve execução de migrate reset nem db push.

## Verificação

- Prisma validate e generate aprovados.
- Backend: tsc aprovado; 147 testes da regressão completa passaram.
- Frontend: 201 testes da suíte dating passaram, incluindo chats, notificações, uploads e novos perfis.
- Build Angular de produção aprovado, com avisos de orçamento de estilos, optional chaining e lottie-web.
- Prévia real no navegador: card em viewport mobile, detalhes no modal compartilhado, envio de recado fictício e lista de curtidos conferidos. Nenhuma conta real ou API de produção usada na prévia.

Ainda é necessária a homologação integrada após aplicar as migrations e publicar o backend, incluindo upload/webhook Cloudinary, geolocalização, anúncios e botão Voltar em aparelho Android físico. A execução das migrations foi impedida pela revisão automática; não é uma falha de migration e não houve alteração da base nesta tarefa.

## Prévia local

    npm run start:dating-preview

Abre em http://127.0.0.1:4300, com dados fictícios e suporte à descoberta, modais e curtidos. Não substitui o teste integrado do aplicativo e não entra no build de produção.
