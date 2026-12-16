const Quotation=require("../models/Quotation");
const SalesOrder=require("../models/SalesOrder");
const RentalOrder=require("../models/RentalOrder");
const Billing=require("../models/SalesBilling");
const Contact=require("../models/Contact");
const Company=require("../models/Company");
const Lead=require("../models/Lead");
const {invoiceAmounts,price,rentalDays,check}=require("./pricing");

const newest=(a,b)=>new Date(b.date)-new Date(a.date);
const key=id=>String(id);
const empty=()=>({leads:[],quotations:[],orders:[],products:[],payments:[],salesDue:0,rentalDue:0});

// Resolve an explicit contact first. Older conversions may only have a quote or lead ID.
async function histories(scope,contacts,summary=false,companyIds=[]){
  const groups=new Map(), owners=new Map();
  for(const c of contacts){
    const group=key(c.companyId||c._id);
    if(!groups.has(group))groups.set(group,empty());
    owners.set(key(c._id),groups.get(group));
  }
  for(const id of companyIds)if(!groups.has(key(id)))groups.set(key(id),empty());
  if(!groups.size)return groups;
  const customerId={$in:contacts.map(c=>c._id)};
  const leads=await Lead.find({...scope,$or:[{customerId},{customerId:null,companyId:{$in:companyIds}}]}).select("customerId companyId name status value createdAt").lean();
  const byLead=new Map(),byQuote=new Map();
  for(const l of leads){
    const group=owners.get(key(l.customerId))||groups.get(key(l.companyId));
    byLead.set(key(l._id),group);
    if(!summary)group.leads.push({id:l._id,name:l.name,date:l.createdAt,status:l.status,total:l.value});
  }
  const sources=[{customerId},{customerId:null,leadId:{$in:leads.map(l=>l._id)}}];
  const quotes=await Quotation.find({...scope,$or:sources})
    .select("customerId leadId quotationType quotationDate status totalAmount").lean();
  for(const q of quotes){
    const group=owners.get(key(q.customerId))||byLead.get(key(q.leadId));
    byQuote.set(key(q._id),group);
    if(!summary)group.quotations.push({id:q._id,kind:q.quotationType,date:q.quotationDate,status:q.status,total:q.totalAmount});
  }
  const filter={...scope,$or:[...sources,{customerId:null,quotationId:{$in:quotes.map(q=>q._id)}}]};
  const fields="customerId leadId quotationId items product quantity price rate date startDate endDate gst totalAmount createdAt status invoices";
  const [sales,rentals]=await Promise.all([SalesOrder.find(filter).select(fields).lean(),RentalOrder.find(filter).select(fields).lean()]);
  const bills=await Billing.find({...scope,orderId:{$in:sales.map(o=>o._id)},status:{$ne:"Cancelled"}}).lean();
  const byOrder=new Map(bills.map(b=>[key(b.orderId),b]));
  for(const [kind,rows] of [["Sales",sales],["Rental",rentals]])for(const o of rows){
    const group=owners.get(key(o.customerId))||byQuote.get(key(o.quotationId))||byLead.get(key(o.leadId));
    const lines=o.items?.length?o.items:[{product:o.product,quantity:o.quantity,price:o.rate??o.price}];
    if(!summary){
      const total=o.totalAmount??price(lines,o.gst??0,0,0,kind==="Rental"?rentalDays(o.startDate,o.endDate):1).totalAmount;
      group.orders.push({kind,id:o._id,date:o.date||o.createdAt,status:o.status,total});
      for(const line of lines)group.products.push({product:line.product,quantity:line.quantity,price:line.price,orderId:o._id,kind});
    }
    const bill=kind==="Sales" && byOrder.get(key(o._id));
    const invoices=kind==="Rental"?o.invoices||[]:!bill?[]:bill.installments?.length?bill.installments:
      [{id:bill._id,totalAmount:bill.totalAmount??price([bill],bill.gst).totalAmount,paidAt:bill.status==="Paid"?bill.updatedAt:null}];
    for(const i of invoices){
      const amount=kind==="Rental"?i.amount:i.totalAmount??invoiceAmounts({installments:[i]}).totalAmount;
      if(kind==="Rental"?i.reference:i.paidAt){
        if(!summary)group.payments.push({kind,orderId:o._id,number:i.number||i.id,reference:i.reference,date:i.paidAt,amount});
      }else if(o.status!=="Cancelled"){
        group[kind==="Rental"?"rentalDue":"salesDue"]+=Math.round(amount*100);
      }
    }
  }
  for(const g of groups.values()){
    g.salesDue/=100;
    g.rentalDue/=100;
    for(const rows of [g.leads,g.quotations,g.orders,g.payments])rows.sort(newest);
  }
  return groups;
}

module.exports=async(scope,ids,companyId)=>{
  const rows=await histories(scope,ids.map(_id=>({_id,companyId:companyId||"all"})),false,companyId?[companyId]:[]);
  return rows.get(key(companyId||"all"))||empty();
};
module.exports.histories=histories;

// A company must be visible under the same scope as the contact.
async function withCompanies(scope,contacts,session=null){
  const companies=await Company.find({...scope,_id:{$in:contacts.map(c=>c.companyId).filter(Boolean)}})
    .select("active name billingAddress shippingAddress").session(session).lean();
  const index=new Map(companies.map(c=>[key(c._id),c]));
  return contacts.map(c=>{
    const company=index.get(key(c.companyId));
    return {...c,company:company?.name||c.company,companyActive:!c.companyId||!!company?.active,
      billingAddress:company?.billingAddress||c.address,shippingAddress:company?.shippingAddress||c.address};
  });
}
module.exports.withCompanies=withCompanies;
module.exports.activeCustomer=async(scope,id,session=null)=>{
  check(typeof id==="string" && /^[a-f0-9]{24}$/i.test(id),"Invalid customer");
  const contact=await Contact.findOne({...scope,_id:id,type:"Customer",status:"Active"}).session(session).lean();
  check(contact,"Active customer unavailable");
  const [customer]=await withCompanies(scope,[contact],session);
  check(customer.companyActive,"Active company unavailable");
  return customer;
};
