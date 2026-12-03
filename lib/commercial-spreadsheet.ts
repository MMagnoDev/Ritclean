import writeXlsxFile, {type Cell, type Row} from 'write-excel-file';
import {SALES_TEAM, saleNetCents, type Commercial} from './commercial';
import {periodResults} from './commercial-goals';

const colors = {ink:'#382D40', accent:'#5C406B', pale:'#F1EBF4', white:'#FFFFFF'};
const currency = '"R$" #,##0.00;[Red]("R$" #,##0.00);"R$" 0.00';
const header = (labels:string[]):Row => labels.map(value => ({
  value, type:String, fontWeight:'bold', color:colors.white, backgroundColor:colors.accent,
  height:26, alignVertical:'center'
}));
const title = (value:string, span:number):Cell => ({
  value, type:String, span, height:32, fontSize:16, fontWeight:'bold', color:colors.ink, alignVertical:'center'
});
const amount = (cents:number):Cell => ({value:cents/100, type:Number, format:currency});
const sellerName = (id:string) => SALES_TEAM.find(seller => seller.id === id)?.name || id;
const widths = (sizes:number[]) => sizes.map(width => ({width}));

export async function commercialSpreadsheet(workspace:Commercial, month:string, now = new Date()){
  const result = periodResults(workspace,month+'-01','month');
  const period = month.slice(5)+'/'+month.slice(0,4);
  const generatedAt = new Intl.DateTimeFormat('pt-BR',{
    timeZone:'America/Sao_Paulo', dateStyle:'short', timeStyle:'short'
  }).format(now);
  const summary:Row[] = [
    [title('Comercial · '+period,5)],
    [{value:'Clean e Minimum · Gerado em '+generatedAt+' (Brasília)',span:5,color:colors.accent,height:24}],
    [],
    header(['Vendas','Bruto','Taxas','Líquido das vendas','Ticket médio bruto']),
    [{value:result.sales.length},amount(result.gross),amount(result.fees),amount(result.registeredNet),
      amount(result.sales.length ? Math.round(result.gross/result.sales.length) : 0)],
    [],
    header(['Resultado do mês','Valor']),
    [{value:'Ajuste mensal'},amount(result.adjustmentCents)],
    [{value:'Total líquido com ajuste',fontWeight:'bold'},amount(result.net)],
    [],
    header(['Vendedor responsável','Vendas','Bruto','Taxas','Líquido']),
    ...result.ranking.map(seller => [
      {value:seller.name},{value:seller.count},amount(seller.gross),amount(seller.fees),amount(seller.net)
    ])
  ];
  const labels = ['Data','Cliente','Agência','Pacote','Vendedor','Auxiliar','Canal','Pagamento','Parcelas',
    'Bruto','Pix / à vista','Crédito','Taxas','Líquido','Entrada','Saldo a receber'];
  const detail:Row[] = [[title('Vendas · '+period,6)],header(labels)];
  for(const sale of [...result.sales].reverse()){
    const net = saleNetCents(sale);
    const pix = sale.method === 'cash' ? sale.grossCents : (sale.pixCents ?? 0);
    const entry = sale.depositCents ?? 0;
    const row:Row = [
      {value:new Date(sale.day+'T00:00:00Z'),type:Date,format:'dd/mm/yyyy'},
      ...[sale.client,sale.agency,sale.packageName,sellerName(sale.sellerId),sellerName(sale.assistantId),
        sale.channel === 'meeting' ? 'Reunião' : 'WhatsApp',
        {cash:'Pix / à vista',credit:'Cartão de crédito',mixed:'Pix + crédito'}[sale.method]].map(value => ({value,type:String})),
      sale.method === 'cash' ? null : {value:sale.installments},
      amount(sale.grossCents),amount(pix),amount(sale.grossCents-pix),amount(sale.feeCents ?? sale.grossCents-net),
      amount(net),amount(entry),amount(entry && !sale.balancePaidAt ? sale.grossCents-entry : 0)
    ];
    if(detail.length%2 === 0) for(const cell of row) if(cell)cell.backgroundColor=colors.pale;
    detail.push(row);
  }
  return writeXlsxFile([summary,detail],{
    sheets:['Resumo','Vendas'],columns:[widths([30,21,21,24,24]),widths([15,38,15,28,18,18,16,23,13,18,18,18,18,18,18,22])],
    fontFamily:'Calibri',fontSize:11,showGridLines:false,stickyRowsCount:2
  });
}
