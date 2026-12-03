import Dashboard from '../components/dashboard';
export const dynamic='force-dynamic';
// Private analytics are fetched only after server-side PIN authorization.
export default async function Page({searchParams}:{searchParams:Promise<{cadastro?:string|string[]}>}){
 const {cadastro}=await searchParams;
 return <Dashboard openSaleRegistration={cadastro==='venda'}/>;
}
