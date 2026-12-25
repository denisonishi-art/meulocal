# Monitoramento de sites com revisão humana

Escopo comercial inicial de R$ 497 por mês, uma unidade e um site. O diagnóstico inicial é gratuito após aceite explícito. Reunião opcional. Prospecção e acompanhamento pertencem ao Jarvis. Não importar a base antiga nem restaurar cadências.

O adaptador local requer Node 24 e um checkout confiável do Resultado com IA em RCIA_ROOT (testado com 86a0b5bed7ef166c04630bea9b701c7091ffeeb0). Importa somente scripts/seo-hermes.mjs, que usa a autenticação existente do Firestore. Mantém o formulário, o CRM, o piloto V4, a Lume, os artigos e a consultoria inalterados. O perfil seo-intel recebe só a origem HTTPS.

## Operação supervisionada

1. Confirme no Jarvis o aceite, o domínio público, a ausência de recusa e o vínculo do pedido. Verifique redirecionamentos e use o perfil isolado do Hermes sem acesso a redes privadas. Não aceite arquivos fornecidos por visitantes. Verifique custo antes de executar. Restrinja o acesso às credenciais ao ambiente local.
2. Configure GOOGLE_APPLICATION_CREDENTIALS ou FIREBASE_SA_B64, RCIA_ROOT e REVIEW_DIR (pasta privada existente fora dos repositórios). Crie localmente um JSON privado aprovado com requestId (64 hex do Radar), site (origem HTTPS), approved e consent verdadeiros. Execute node scripts/site-monitor.mjs --review /caminho/privado/pedido.json. Não há varredura da fila. A mudança de estado usa o controle de versão do módulo original.
3. Para um ciclo de assinatura inclua businessId UUID e period no formato AAAA-MM encerrado. Exige MEULOCAL_SUPABASE_URL e MEULOCAL_SERVICE_ROLE_KEY do projeto correto, assinatura ativa e mesmo domínio. Cada mês gera um único pedido por empresa e site. Confira pedidos pendentes ou interrompidos no Firestore antes de tentar recuperar um ciclo. Não repita chamadas incertas.
4. GSC_READONLY_TOKEN é temporário e opcional, de uma propriedade prefixo URL autorizada. Para dez perguntas já observadas, inclua geo, uma lista de objetos com site, question, model, date (AAAA-MM-DD), mentioned booleano e evidence (referência à prova). Sem medição o indicador fica indisponível. Não há chamadas a LLM para simular citações.
5. Perfil Google permanece desligado por padrão. Só informe googleReadApproved após validar projeto, políticas, autorização do responsável e a unidade. Use as credenciais existentes GOOGLE_BUSINESS_CLIENT_ID, GOOGLE_BUSINESS_CLIENT_SECRET e GOOGLE_TOKEN_ENCRYPTION_KEY do MeuLocal. A consulta efêmera não chama a sincronização antiga e não salva comentários. Nunca redirecione a saída da sessão para terceiros. A nota usa a regra de volume sem comparativo regional. O perfil mostra o estado atual, não um histórico mensal.
6. Confira revisao.html e diagnostico.pdf na pasta privada por protocolo. Sem envio por este comando. Valide o documento e destinatário com Denis antes de qualquer entrega. Aceite do provedor não comprova recebimento. O ciclo permanece em review. Não ativar disparos, cobrança ou calendário automático com este script.

## Verificação sem serviços externos

Com RCIA_ROOT apontando para o checkout, execute node --test scripts/site-monitor.test.mjs. Sem o checkout, os casos de integração são pulados. Não rode o conector real para testar. O monitoramento semanal automático, a instalação local e a homologação de contas reais ficam separados da validação sintética.
