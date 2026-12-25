export const siteUrl=(process.env.NEXT_PUBLIC_APP_URL||'https://meulocal.vercel.app').replace(/\/$/,'');

export const siteConfig={
  name:'MeuLocal',
  description:'Receba uma análise gratuita do seu site. Acompanhe buscas, presença em IAs, concorrentes e oportunidades de contato com um plano de ação mensal por R$ 497.',
  url:siteUrl,
} as const;
