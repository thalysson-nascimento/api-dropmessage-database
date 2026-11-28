# Exclusão de conta: vínculos restritivos e resposta de erro

A consulta somente leitura das chaves estrangeiras de produção confirmou RESTRICT nos vínculos UserHobby, LikeUser (ator e alvo), AIConversation e ReportProblem (usuário e match). A chamada antiga removia o usuário diretamente, deixando o PostgreSQL impedir a operação quando esses vínculos existiam. ReportProblem também bloqueava o cascade de um match participante. Não é necessário alterar o schema ou executar migrations.

A exclusão remove esses vínculos primeiro, sempre filtrados pelo usuário autenticado ou por seus matches, e então remove a conta na mesma transação, com timeout de 30 segundos. Catálogos de hobbies e perfis de IA, contas de terceiros e relações não associadas são preservados. A fila de limpeza de mídia existente continua na transação. A resposta de sucesso é apenas deleted true, sem retornar dados ou credenciais do registro removido. Uma conta já removida aceita repetição autenticada como sucesso.

O controller deixa os erros chegarem ao middleware sanitizado; não mascara mais todo erro de banco como HTTP 404 e não serializa o objeto interno para o app. No frontend, o modal utiliza text.describeErrorTryAgain, existente em PT/EN, em vez da chave inexistente text.descriptionErrorRequest. Uma falha ao encerrar a sessão depois da confirmação de exclusão permite repetir somente a limpeza da sessão.

Validação: 175 testes da API e build TypeScript passaram; 262 testes do app passaram. O teste opt-in npm run test:delete-account:local executou a exclusão com chaves estrangeiras reais no banco PostgreSQL local dedicado, verificando vínculos e preservação de outras contas. Toda a transação de teste foi revertida. Nenhuma conta de produção foi excluída ou usada para testar.
