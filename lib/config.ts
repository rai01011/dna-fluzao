// ─────────────────────────────────────────────────────────────
// CONFIGURAÇÃO DA OFERTA DNA FLUZÃO
// Tudo que você vai precisar trocar fica aqui.
// Chaves secretas (Redis, Resend, token do webhook) ficam nas
// variáveis de ambiente da Vercel, veja o README.
// ─────────────────────────────────────────────────────────────

export const CONFIG = {
  nomeOferta: 'DNA Fluzão',
  // Preço que a pessoa paga hoje (tem que ser igual ao da oferta na Absolen)
  preco: 'R$ 14,90',
  precoValor: 14.9,

  // Link do checkout da Absolen (cole aqui quando criar o produto).
  // O site adiciona sozinho no final: ?src=<código do lead> + as UTMs do anúncio.
  // Também dá pra definir pela variável NEXT_PUBLIC_CHECKOUT_URL na Vercel.
  checkoutUrl: process.env.NEXT_PUBLIC_CHECKOUT_URL || 'https://pay.wiapy.com/AoGJnUmhSq0', // checkout do DNA Fluzão na Wiapy (cole o link ou use NEXT_PUBLIC_CHECKOUT_URL)
  // Nome do parâmetro que leva o código do lead até o checkout.
  // Depois da 1ª venda de teste, confira no log do webhook se ele voltou.
  parametroLead: 'src',

  // Meta Pixel (só o número). Vazio = desligado.
  pixelId: '',

  // UTMify: ID do pixel da UTMify. Vazio = desligado.
  utmifyPixelId: '',

  // Número de edição: BA-2026-000001
  prefixoEdicao: 'FLU',
  digitosEdicao: 6,

  // E-mail de entrega (Resend). O domínio precisa estar verificado no Resend.
  // bluepack.online já tem boa reputação no Resend (domínio novo cai no spam).
  // Dá pra trocar pela Vercel (sem mexer no código): EMAIL_REMETENTE e EMAIL_SUPORTE
  emailRemetente: process.env.EMAIL_REMETENTE || 'DNA Fluzão <certificado@autovitrine.online>',
  emailSuporte: process.env.EMAIL_SUPORTE || 'user.criativo2233@gmail.com', // e-mail mostrado no site
  // WhatsApp do suporte (só números, com 55 + DDD). Aparece na área do cliente.
  // Vídeo "como acessar" na página /meu-certificado. Arquivo em public/videos/ (ex.: '/videos/como-acessar.mp4'). Vazio = não mostra.
  videoTutorial: '',
  whatsappSuporte: '' as string,

  // Endereço do site (sem barra no final). Usado nos links do e-mail.
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || 'https://dna-fluzao.vercel.app',

  // Quantas vezes o cliente pode corrigir o nome depois de pronto
  correcoesPermitidas: 2,

  // ── Mais um certificado (área do cliente) ──────────────────
  // Quem já comprou faz outro certificado com desconto. O preço tem que ser igual ao da oferta
  // na Wiapy (o link fica em app/api/entrega/[token]/mais-um/route.ts).
  // ativo: false = só aparece com ?teste=1 no endereço do certificado.
  // Ligado, a correção de nome passa a valer só para erro de digitação (não troca de pessoa).
  maisUm: {
    ativo: false as boolean,
    preco: 'R$ 10,90',
    torcedor: 'tricolor',
  },

  // ── Promoção comemorativa ──────────────────────────────────
  // Só aparece "De R$ X por R$ 12,90", o selo de % OFF e o contador se:
  //  1) precoDe for um preço de referência VERDADEIRO (já praticado de fato);
  //  2) fimEm tiver uma data real de encerramento (AAAA-MM-DD, termina 23:59:59 de Brasília).
  // Todo mundo vê o mesmo horário; atualizar a página não reinicia. Passou do horário,
  // a promoção some sozinha. NÃO renove a data todo dia: isso é urgência falsa (CDC).
  promocao: {
    precoDe: 25.8 as number | null,
    fimEm: '' as string, // ex.: '2026-11-30'
    texto: 'Promoção de Fim de Ano: estamos liberando {desconto}% de desconto nesta edição especial do Time de Guerreiros!',
  },

  // ── Sorteio de Ano Novo Fluzão ──────────────────────────────
  // ativo = mostra o banner de 10 s no carregamento e a seção dos prêmios na oferta.
  // Número da autorização e link do regulamento aparecem na oferta se preenchidos.
  // Imagens: public/images/ano-novo-banner.webp, premio-camisa.webp e premio-kit.webp
    sorteio: {
    ativo: true,
    certificadoAutorizacao: '', // ex.: 'Certificado de Autorização SPA/MF nº 00.000000/0000'
    regulamentoUrl: '', // link do regulamento
  },

  // ── Experimento comercial (um por vez) ─────────────────────
  // Mostrar o preço já na primeira tela?
  //   'desligado' = ninguém vê o preço na entrada (padrão)
  //   'ab'        = metade vê (variante B), metade não vê (variante A)
  // Compare em /api/metricas: compra por visita e compra por quiz iniciado.
  experimentoPrecoNaEntrada: 'desligado' as 'desligado' | 'ab',

  // GIF da revelação (4 s). Cole só o número do GIF do Tenor:
  // tenor.com/view/nome-do-gif-123456789 → '123456789'. Vazio = selo animado no lugar.
  gifRevelacao: '4063355500394925864' as string,
  // Proporção do GIF (largura / altura), pra caixa ficar do tamanho certo, sem faixa.
  // O Tenor mostra no código de incorporação: data-aspect-ratio="0.799197"
  gifProporcao: 1,
}

export const sorteioLiberado = (): boolean => CONFIG.sorteio.ativo

// Fim da promoção: 23:59:59 do dia informado, horário de Brasília (sem horário de verão desde 2019)
export function fimDaPromocao(): number | null {
  const { precoDe, fimEm } = CONFIG.promocao
  if (!precoDe || precoDe <= CONFIG.precoValor || !/^\d{4}-\d{2}-\d{2}$/.test(fimEm)) return null
  return new Date(`${fimEm}T23:59:59.999-03:00`).getTime()
}