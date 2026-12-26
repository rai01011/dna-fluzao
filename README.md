# DNA Fluzão: Certificado de Tricolor Raiz

Quiz de 7 etapas que gera o certificado personalizado na hora, sem IA e sem n8n.
Depois do pagamento na Absolen, o site numera, data e entrega o certificado sozinho.

## Como funciona

1. **Quiz (/)**: 3 perguntas, nome, escolha entre os 4 modelos (já com o nome da pessoa) e oferta de R$ 12,90.
2. **Checkout Absolen**: o botão leva pro link da Absolen com `?src=<código do lead>` + as UTMs do anúncio.
3. **Webhook (/api/webhook/absolen)**: quando a venda é aprovada, o site:
   - dá o número de edição (CO-2026-000001, CO-2026-000002...) e a data do pagamento (horário de Brasília);
   - se reconhecer o código do lead: o certificado já sai pronto e vai por e-mail com o PDF anexado;
   - se não reconhecer (comprou em outro aparelho): manda um e-mail com o link pra pessoa confirmar o nome.
4. **Página do certificado (/certificado/...)**: mostra o certificado, baixa PDF (impressão) e imagem (compartilhar). O cliente pode corrigir o nome até 2 vezes.
5. **Obrigado (/obrigado)**: no mesmo aparelho do quiz, abre o certificado sozinha assim que o pagamento é aprovado.
6. **Recuperar (/meu-certificado)**: reenvia o e-mail pra quem diz que não recebeu.

Reembolso ou chargeback na Absolen bloqueia o download automaticamente.

## Rodar no computador (VS Code)

1. Abra a pasta no VS Code e, no terminal: `npm install`
2. `npm run dev` e abra http://localhost:3000

Sem o Upstash configurado, os dados ficam só na memória (bom pra testar, apaga ao reiniciar).

## Variáveis na Vercel (Settings > Environment Variables)

Veja o arquivo `.env.example`:

| Variável | O que é |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Endereço do site, ex.: `https://dna-fluzao.vercel.app` |
| `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` | Banco de dados (Upstash) |
| `RESEND_API_KEY` | Envio dos e-mails |
| `ABSOLEN_WEBHOOK_TOKEN` | Senha do webhook (invente uma e use a mesma na Absolen) |
| `NEXT_PUBLIC_CHECKOUT_URL` | (opcional) Link do checkout da Absolen, no lugar de `lib/config.ts` |
| `METRICAS_TOKEN` | (opcional) Senha só pra ver `/api/metricas` |

## O que configurar depois

Tudo em `lib/config.ts`:

- `checkoutUrl`: link do checkout da Absolen
- `pixelId`: Meta Pixel
- `utmifyPixelId`: pixel da UTMify
- `emailRemetente`: o domínio precisa estar verificado no Resend
- `emailSuporte`: e-mail que aparece no /obrigado e nos e-mails
- `gifRevelacao`: número do GIF do Tenor que aparece na revelação (vazio = selo animado)

Na Absolen:

- **Webhook**: URL `https://SEU-SITE/api/webhook/absolen`, eventos `pedido_pago` e `reembolso`, só o produto DNA Fluzão, token = `ABSOLEN_WEBHOOK_TOKEN`.
- **Página de obrigado**: `https://SEU-SITE/obrigado`

### Primeira venda de teste (importante)

Depois da 1ª venda, abra `https://SEU-SITE/api/webhook/absolen?token=SEU_TOKEN`. Ali aparecem os últimos avisos que a Absolen mandou. Confira se o código `dna_...` voltou dentro do aviso. Se não voltou, o site continua funcionando (o cliente confirma o nome pelo link do e-mail), mas vale trocar `parametroLead` em `lib/config.ts` pelo parâmetro que a Absolen repassa.

## Onde mexer

- **Textos do quiz**: no topo de `app/page.tsx`
- **Modelos e posição dos campos**: `lib/modelos.ts` (artes em `assets/modelos`, 1536 x 1024). A data entra nos espaços ___/___/____ da arte (campo `partes`). Nas artes sem rótulo "Nº da Edição" o número sai com `Nº ` na frente (campo `prefixo`).
- **Selo do resultado**: `public/images/tricolor-raiz.webp`
- **Capas do leque (1ª tela)**: `public/images/capa-*.webp`
- **Fotos das etapas**: `public/images/etapa-2.jpg` e `etapa-3.jpg` (troque por fotos suas com o mesmo nome, formato deitado 16:9)
- **Banner**: `public/images/banner.jpg`
- **Visual**: `app/globals.css`
- **E-mail**: `lib/entrega.ts` (função `enviarEmailEntrega`)

As artes em `assets/` não ficam públicas no site: ninguém consegue baixar a arte limpa.

## Medição do funil (sem ferramenta externa)

Cada etapa é registrada **uma vez por sessão** (aba do navegador), sem duplicar quando a pessoa volta, recarrega ou clica duas vezes. **O nome digitado nunca é enviado** para métricas nem para o Pixel.

| Evento | Quando |
|---|---|
| `visita` | abriu a primeira tela |
| `quiz_iniciado` | tocou em "Fazer o teste grátis" |
| `pergunta_1`, `pergunta_2`, `pergunta_3` | respondeu cada pergunta |
| `resultado_visto` | viu o resultado (guarda o tempo da 3ª resposta até o resultado) |
| `nome_validado` | digitou um nome válido |
| `modelo_escolhido` | confirmou o modelo |
| `oferta_vista` | chegou na oferta |
| `clique_cta` | tocou no botão de compra (**clique não é compra**) |
| `checkout_iniciado` | a Absolen avisou que o pedido foi criado / PIX gerado (início real) |
| `compra_confirmada` | a Absolen avisou que foi pago |

Ver os números: `https://SEU-SITE/api/metricas?token=SEU_TOKEN&dias=7`
(token = `METRICAS_TOKEN` ou, se não existir, o `ABSOLEN_WEBHOOK_TOKEN`).
Mostra compra por visita, compra por quiz iniciado, abandono entre etapas e tempo médio até o resultado.

Para `checkout_iniciado` funcionar, o webhook da Absolen precisa receber também os eventos **pedido_pendente** e **pix_gerado** (além de pedido_pago e reembolso).

Com o Meta Pixel preenchido em `lib/config.ts`, os eventos também vão pro Pixel (`QuizIniciado`, `ResultadoVisto`, `Lead`, `ModeloEscolhido`, `ViewContent`, `CliqueComprar`). O `InitiateCheckout` e o `Purchase` devem ser configurados **no pixel da Absolen** (produto > pixels), porque só ela sabe quando o checkout abriu de verdade e quando o pagamento caiu.

## Experimento: preço na primeira tela

Em `lib/config.ts`, `experimentoPrecoNaEntrada`:
- `'desligado'` (padrão): ninguém vê o preço na entrada.
- `'ab'`: cada visitante é sorteado uma vez. A não vê o preço, B vê "por R$ 12,90".

Compare em `/api/metricas` a **compra por visita** de A e B (não só cliques). Teste uma hipótese por vez e espere volume suficiente antes de decidir.

## Progresso salvo

Se a pessoa recarregar a página ou voltar do checkout, o quiz retoma de onde parou (mesma aba, `sessionStorage`).

## Oferta final, promoção e Sorteio de Ano Novo Fluzão (lib/config.ts)

- **Preço:** `preco` / `precoValor` (hoje R$ 12,90). Tem que ser igual ao da oferta na Absolen.
- **Promoção "De R$ X por R$ 12,90" + selo de % OFF + contador:** só aparece se `promocao.precoDe` for um preço de referência verdadeiro e `promocao.fimEm` tiver a data real de fim (termina 23:59:59 de Brasília, igual para todos, não reinicia ao atualizar e some sozinha à meia-noite). Não renove a data todo dia.
- **Sorteio:** `sorteio.ativo = true` mostra o banner de 10 s e a seção de prêmios. Preencha `certificadoAutorizacao` e `regulamentoUrl` para aparecerem na oferta.
- Imagens: `public/images/ano-novo-banner.webp`, `premio-camisa.jpg`, `premio-kit.jpg`.
