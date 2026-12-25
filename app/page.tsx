import {ArrowRight,ArrowUpRight,Check,ChartNoAxesCombined,MapPin,Plus,Search,Sparkles,Users,MonitorCheck,ClipboardList,MousePointerClick} from 'lucide-react';
import styles from './monitor.module.css';


import SiteForm from './SiteForm';
// Public offer only. The legacy payment link still sells a different service.
const plan={name:'Monitoramento SEO e GEO',amountCents:49700,description:'Monitoramento mensal da visibilidade no Google e nas IAs, palavras-chave, reputação local com dados públicos disponíveis, concorrentes, saúde do site e oportunidades de contato. Inclui relatório com plano de ação priorizado.'};
const pillars=[
 {icon:Search,title:'Sua visibilidade no Google',question:'Como encontram e avaliam sua empresa?',result:'Até 10 palavras-chave prioritárias e sugestões de conteúdo. Com dados públicos disponíveis, comparamos a nota e o número de avaliações da sua empresa com os da concorrência local.'},
 {icon:Sparkles,title:'Sua presença nas inteligências artificiais',question:'Seu site responde às perguntas dos clientes?',result:'Mostramos quais dúvidas têm resposta clara, onde falta informação e quais páginas podem servir de fonte. Se disponíveis no Search Console, incluímos cliques e impressões nas respostas de IA do Google.'},
 {icon:Users,title:'Seus concorrentes',question:'Quem aparece nas buscas pelo seu serviço?',result:'Comparamos até cinco sites encontrados nas buscas que acompanhamos. Você vê quais páginas aparecem com mais frequência e que temas vale explorar no seu site.'},
 {icon:MonitorCheck,title:'A saúde do seu site',question:'O que dificulta a navegação no celular?',result:'Testamos a velocidade e a acessibilidade de páginas importantes em uma simulação móvel. Apontamos erros em links e títulos e verificamos os dados estruturados e a identificação de autores e profissionais.'},
 {icon:MousePointerClick,title:'A geração de oportunidades comerciais',question:'O que acontece depois que alguém visita o site?',result:'Revisamos o caminho até o WhatsApp, telefone, formulário ou agenda. Com dados do GA4 e da sua equipe, separamos visitas, cliques de contato e atendimentos confirmados.'},
 {icon:ClipboardList,title:'Seu plano de ação personalizado',question:'O que mudou e qual deve ser o próximo passo?',result:'Você recebe prioridades, responsáveis sugeridos e uma forma de medir cada ação. Com dados suficientes de gastos e conversões, indicamos onde ampliar ou reduzir a verba e quais palavras-chave pausar ou testar.'}
];
const questions=[
 ['O que muda depois do diagnóstico gratuito?','A análise gratuita usa informações públicas e chega por e-mail. A assinatura acompanha as mesmas oportunidades ao longo do tempo, verifica o que mudou e propõe as próximas ações. Você pode receber a análise sem marcar uma reunião.'],
 ['Preciso dar acesso às minhas contas?','Para começar, basta informar o site, seu nome e e-mail. Para medir cliques e impressões na busca e nas respostas de IA do Google, precisamos de acesso de leitura ao Google Search Console ou de relatórios com esses dados. O Google Analytics 4 (GA4) mostra visitas e ações configuradas, como cliques no WhatsApp. Nunca envie senhas.'],
 ['Como vocês acompanham minha reputação?', 'A cada mês, verificamos a nota, o total de avaliações e os temas dos comentários públicos disponíveis. Indicamos fonte e data da consulta. Comparamos a evolução quando temos medições da mesma unidade na mesma fonte. O plano não inclui responder a avaliações nem enviar alertas em tempo real.'],
 ['Como sei se uma palavra-chave está cara?','Se você anuncia, podemos analisar gastos e cliques do Google Ads. Para comparar o custo por atendimento com sua meta, precisamos também dos resultados atribuídos à campanha. Sem esse vínculo, mostramos a limitação e evitamos sugerir cortes sem evidência.'],
 ['O que fica fora da mensalidade?','A mensalidade cobre análise e recomendações. Alterações no site, gestão de anúncios, verba de mídia e gestão de avaliações no Google ficam fora do plano.'],
 ['Existe garantia de aparecer no Google ou nas IAs?','Não. Os resultados variam conforme a pesquisa, o local e a ferramenta. Só registramos uma menção à sua empresa quando temos a resposta documentada. Uma página com respostas claras pode servir de fonte, mas isso não garante que uma IA vá citá-la.']
];
function Brand(){return <a className={styles.brand} href="#top" aria-label="MeuLocal, início"><span><MapPin size={21}/></span>MeuLocal</a>}
function Start(){return <a className={styles.start} href="#analise">Quero minha análise gratuita <ArrowRight size={18}/></a>}
export default function Home(){
 return <div id="top" className={styles.root}>
  <header className={styles.header}><div className={styles.wrap}>
   <Brand/><nav aria-label="Menu principal"><a href="#entregas">O que você recebe</a><a href="#planos">Mensalidade</a><a href="#duvidas">Dúvidas</a></nav>
   <a className={styles.login} href="/login">Entrar <ArrowUpRight size={16}/></a>
  </div></header>
  <main>
   <div className={styles.wrap}>
    <section className={styles.hero} aria-labelledby="headline">
     <div><div className={styles.label}><span/> Monitoramento SEO e GEO</div>
      <h1 id="headline">Seu cliente procura.<br/>Ele encontra <em>você?</em></h1>
      <p>Descubra como sua empresa aparece nas buscas, o que as IAs conseguem entender sobre seus serviços e onde melhorar para gerar mais contatos.</p>
      <Start/><small>Receba o diagnóstico por e-mail. Sem reunião obrigatória.</small>
      <a className={styles.more} href="#planos">Conhecer o plano de R$ {plan.amountCents/100}/mês <ArrowRight size={15}/></a>
     </div>
     <aside className={styles.sample} aria-label="Exemplo ilustrativo de relatório de uma clínica">
      <div className={styles.sampleTop}><span><ChartNoAxesCombined size={18}/> Relatório mensal</span><small>Exemplo ilustrativo</small></div>
      <h2>Como os pacientes chegam até a clínica?</h2>
      <div className={styles.chart}>
       <div><small>Cliques na busca orgânica</small><strong>600 <span>+25%</span></strong></div>
       <svg viewBox="0 0 220 84" role="img" aria-label="Exemplo de evolução de 480 para 600 cliques"><path d="M4 13H215M4 42H215M4 71H215" stroke="#fff" opacity=".14" strokeDasharray="3 4"/><path d="M4 71L38 53L72 61L107 32L141 45L176 25L211 10" fill="none" stroke="#dcf651" strokeWidth="3.5" strokeLinejoin="round"/><circle cx="211" cy="10" r="5" fill="#dcf651"/></svg>
      </div>
      <div className={styles.signal}><span>Busca prioritária</span><b>Odontopediatra no bairro</b></div>
      <div className={styles.signal}><span>Oportunidade</span><b>Primeira consulta infantil</b></div>
      <div className={styles.suggestion}><Sparkles size={18}/><div><b>Ação recomendada</b><p>Explique como funciona a primeira visita e inclua um link direto para a agenda da especialista.</p></div></div>
     </aside>
    </section>
   </div>
   <section id="entregas" className={styles.deliveries}><div className={styles.wrap}>
    <div className={styles.label}><span/> Seu relatório mensal</div>
    <h2>O que você recebe todos os meses</h2>
    <p>O primeiro relatório mostra como sua empresa está hoje. A partir do segundo, comparamos automaticamente os indicadores medidos nas mesmas condições e mostramos o que melhorou e o que precisa de atenção.</p>
    <div className={styles.grid}>{pillars.map(({icon:Icon,title,question,result},i)=><article key={title}>
      <div><Icon size={23}/><span>0{i+1}</span></div><h3>{title}</h3><p>{question}</p><p><strong>O que você recebe</strong> · {result}</p>
    </article>)}</div>
   </div></section>
   <div className={styles.wrap}>
    <section id="analise" className={styles.plan+' '+styles.intake}>
     <div><div className={styles.label}><span/> Diagnóstico gratuito</div><h2>Como está seu site hoje?</h2>
      <p>O MeuLocal analisa as páginas públicas do seu site e envia as prioridades por e-mail. Sem cartão, assinatura ou acesso às suas contas.</p>
     </div>
     <SiteForm/>
    </section>
    <section id="planos" className={styles.plan}>
     <div><div className={styles.label}><span/> Um plano mensal</div><h2>MeuLocal — {plan.name}</h2><p>{plan.description}</p>
      <ul>{['Até 10 palavras-chave e até 5 concorrentes','Reputação local e evolução dos indicadores comparáveis','Recomendações do que ampliar, reduzir, pausar ou explorar'].map(item=><li key={item}><Check size={18}/>{item}</li>)}</ul><p>Pagamento recorrente pelo Asaas. A assinatura depende da confirmação do pagamento.</p>
     </div>
     <div><div className={styles.price}>{(plan.amountCents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})} <span>/ mês</span></div><a className={styles.start} href="#analise">Solicitar diagnóstico gratuito <ArrowRight size={18}/></a><small>Assinaturas em breve. O diagnóstico gratuito já pode ser solicitado.</small></div>
    </section>
    <section id="duvidas" className={styles.faq}><h2>Perguntas frequentes</h2>
     <div>{questions.map(([q,a])=><details key={q}><summary>{q}<Plus size={18}/></summary><p>{a}</p></details>)}</div>
    </section>
   </div>
  </main>
  <footer className={styles.footer}><div className={styles.wrap}><Brand/><span>© MeuLocal</span><a href="/privacidade">Privacidade</a><a href="/termos">Termos de uso</a></div></footer>
 </div>;
}
