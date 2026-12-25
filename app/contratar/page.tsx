import {redirect} from 'next/navigation';

export default function ContratarPage({searchParams}:{searchParams:{payment?:string}}){
 const payment=searchParams.payment;
 if(payment==='processing'||payment==='expired'||payment==='canceled'){
  const message={
   processing:'Pagamento em processamento. Aguarde a confirmação do Asaas antes de tentar novamente.',
   expired:'O prazo de pagamento expirou. Confira sua assinatura antes de tentar novamente.',
   canceled:'Pagamento cancelado. Você pode voltar ao plano quando quiser.'
  }[payment];
  return <main className="container"><h1>MeuLocal</h1><p>{message}</p><a href="/#planos">Voltar ao plano mensal</a></main>;
 }
 redirect('/#planos');
}
