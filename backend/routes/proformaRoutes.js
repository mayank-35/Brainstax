const Proforma=require("../models/Proforma");
const SalesOrder=require("../models/SalesOrder");
const RentalOrder=require("../models/RentalOrder");
const Billing=require("../models/SalesBilling");
const {price,rentalDays,check}=require("../services/pricing");
const {createActivity,handleError}=require("./recordTools");
const router=require("./scopedRouter")(Proforma);
const source=type=>type==="Sales"?SalesOrder:RentalOrder;
const terms=b=>{
  check(typeof b.terms==="string" && b.terms.length<=4000,"Invalid terms");
  rentalDays(b.dueDate,b.dueDate);
  return {terms:b.terms.trim(),dueDate:b.dueDate};
};
// Resolve live billing and quotation data with the same visibility as the invoice.
async function enrich(records,scope,detail=false){
  if(!records.length)return;
  const ids=type=>records.filter(r=>r.orderType===type).map(r=>r.orderId);
  const [sales,rentals,bills,quotes,owners]=await Promise.all([
    SalesOrder.find({...scope,_id:{$in:ids("Sales")}}).select("status createdAt cancellation approvalStatus").lean(),
    RentalOrder.find({...scope,_id:{$in:ids("Rental")}}).select("status createdAt cancellation approvalStatus invoices startDate endDate").lean(),
    Billing.find({...scope,orderId:{$in:ids("Sales")},status:{$ne:"Cancelled"}}).select("orderId installments status updatedAt").lean(),
    require("../models/Quotation").find({...scope,_id:{$in:records.map(r=>r.quotationId).filter(Boolean)}})
      .select("city entity followUpDate project billingAddress shippingAddress email phone quotationDate").lean(),
    require("../models/User").find({organizationId:scope.organizationId,_id:{$in:records.map(r=>r.createdBy)}}).select("name").lean()
  ]);
  const index=(rows,key="_id")=>new Map(rows.map(row=>[String(row[key]),row]));
  const orders={Sales:index(sales),Rental:index(rentals)},billing=index(bills,"orderId"),sources=index(quotes),users=index(owners);
  for(const r of records){
    const order=orders[r.orderType].get(String(r.orderId));
    const quote=sources.get(String(r.quotationId));
    r.owner=users.get(String(r.createdBy))?.name;
    r.city=quote?.city;
    r.entity=quote?.entity;
    r.followUpDate=quote?.followUpDate;
    if(detail)r.quote=quote;
    if(!order)continue;
    r.orderStatus=order.status;
    r.orderDate=order.createdAt;
    r.editable=order.approvalStatus==="Approved" && order.status!=="Cancelled" && order.cancellation?.state!=="Requested";
    const bill=r.orderType==="Sales"?billing.get(String(order._id)):null;
    const invoices=order.invoices||[];
    r.invoiced=Boolean(bill||invoices.length);
    const billed=bill?.installments?.length
      ? bill.installments.reduce((sum,i)=>sum+Math.round(i.totalAmount*100),0)
      : bill?Math.round(r.totalAmount*100):invoices.reduce((sum,i)=>sum+Math.round(i.amount*100),0);
    r.fullyBilled=r.invoiced && billed>=Math.round(r.totalAmount*100);
    let payments=invoices.filter(i=>i.reference);
    if(bill){
      payments=bill.installments?.length ? bill.installments.filter(i=>i.paidAt).map(i=>({...i,number:i.id,amount:i.totalAmount}))
        : bill.status==="Paid"?[{number:String(bill._id),amount:r.totalAmount,paidAt:bill.updatedAt}]:[];
    }
    r.received=payments.reduce((sum,p)=>sum+Math.round(p.amount*100),0)/100;
    r.pending=Math.max(0,Math.round((r.totalAmount-r.received)*100)/100);
    if(detail){
      r.payments=payments;
      r.startDate=order.startDate;
      r.endDate=order.endDate;
    }
  }
}
router.get("/",async(req,res)=>{
  const records=await Proforma.find(req.accessScope).select("orderId orderType createdBy quotationId company customer status sentAt financeAt dueDate createdAt totalAmount").sort("-createdAt").lean();
  await enrich(records,req.accessScope);
  res.json({records});
});
router.post("/",async(req,res)=>{
  try {
    const {orderId,orderType}=req.body;
    check(["Rental","Sales"].includes(orderType) && typeof orderId==="string" && /^[a-f0-9]{24}$/i.test(orderId),"Invalid source");
    const order=await source(orderType).findOne({_id:orderId,...req.accessScope});
    check(order && order.approvalStatus==="Approved" && order.status!=="Cancelled" && order.cancellation?.state!=="Requested","Approved active order required");
    const rental=orderType==="Rental";
    const items=order.items?.length?order.items:[{product:order.product,quantity:order.quantity,price:rental?order.rate:order.price}];
    const legacy=order.totalAmount==null?price(items,order.gst??0,0,0,rental?rentalDays(order.startDate,order.endDate):1):order;
    const data={...terms(req.body),orderId,orderType,items,
      createdBy:order.createdBy,organizationId:req.organizationId,customer:order.customer,company:order.company,
      customerId:order.customerId,quotationId:order.quotationId,totalAmount:legacy.totalAmount,subtotal:legacy.subtotal,
      freight:order.freight||0,gstAmount:legacy.gstAmount,
      activityHistory:[createActivity(req,"Created","Proforma created from approved "+orderType+" order.")]};
    const record=rental?await RentalOrder.db.transaction(async session=>{
      // Serialize against cancellation of the same approved source.
      const lock=await RentalOrder.updateOne({_id:orderId,...req.accessScope,status:{$ne:"Cancelled"},approvalStatus:"Approved"},
        {$inc:{__v:1}},{session,timestamps:false});
      check(lock.matchedCount===1,"Approved active order required");
      const [created]=await Proforma.create([data],{session});
      return created;
    }):await Proforma.create(data);
    res.status(201).json({record});
  } catch(err) {
    if (err.code===11000) return res.status(409).json({message:"This order already has a proforma. Revise the existing one."});
    handleError(res,err);
  }
});
router.get("/:id",async(req,res)=>{
  const record=await Proforma.findOne({_id:req.params.id,...req.accessScope}).lean();
  if (!record) return res.status(404).json({message:"Proforma not found"});
  await enrich([record],req.accessScope,true);
  res.json({record});
});
router.patch("/:id",async(req,res)=>{
  try {
    const record=await Proforma.findOne({_id:req.params.id,...req.accessScope});
    if(!record)return res.status(404).json({message:"Proforma not found"});
    const {action,reason,updatedAt}=req.body;
    const order=await source(record.orderType).findOne({_id:record.orderId,...req.accessScope});
    check(order && order.approvalStatus==="Approved" && order.status!=="Cancelled" && order.cancellation?.state!=="Requested","Source order unavailable");
    const update={$set:{},$push:{}};
    if(action==="Edit"){
      check(record.status==="Draft","Only drafts can be edited");
      update.$set=terms(req.body);
    } else if(action==="Sent" || action==="Finance"){
      check(record.status==="Approved","Approval required");
      if(action==="Finance"){
        const snapshot=record.toObject();
        await enrich([snapshot],req.accessScope);
        check(snapshot.fullyBilled===false,"Already billed");
      }
      const field=action==="Sent"?"sentAt":"financeAt";
      check(!record[field],"Already recorded for this revision");
      update.$set[field]=new Date();
    } else if(action==="Revise"){
      check(!["Pending Approval","Cancelled"].includes(record.status) && typeof reason==="string" && reason.trim() && reason.length<=1000,"Revision reason required outside pending approval");
      update.$set={...terms(req.body),status:"Draft"};
      check(update.$set.terms!==record.terms || update.$set.dueDate!==record.dueDate.toISOString().slice(0,10),"Change terms or due date first");
      update.$unset={sentAt:1,financeAt:1};
      update.$push.revisions={sentAt:record.sentAt,financeAt:record.financeAt,number:record.revisions.length+1,by:req.user.name,userId:req.ownerId,reason:reason.trim(),
        status:record.status,terms:record.terms,dueDate:record.dueDate,date:new Date(),totalAmount:record.totalAmount};
    } else if(action==="Cancel"){
      if(!req.isAdmin)return res.status(403).json({message:"Admin access required"});
      check(record.status!=="Cancelled" && typeof reason==="string" && reason.trim() && reason.length<=1000,"Cancellation reason required");
      const snapshot=record.toObject();
      await enrich([snapshot],req.accessScope);
      check(snapshot.invoiced===false,"Cannot cancel an invoiced order");
      update.$set.status="Cancelled";
    } else if(action==="Submit"){
      check(record.status==="Draft","Only drafts can be submitted");
      update.$set.status="Pending Approval";
    } else {
      if(!req.isAdmin)return res.status(403).json({message:"Admin access required"});
      check(record.status==="Pending Approval" && ["Approved","Rejected"].includes(action),"Invalid approval");
      if(action==="Rejected")check(typeof reason==="string" && reason.trim() && reason.length<=1000,"Rejection reason required");
      update.$set.status=action;
    }
    check(typeof updatedAt==="string" && updatedAt===record.updatedAt.toISOString(),"Proforma changed. Refresh first.");
    update.$push.activityHistory=createActivity(req,action,action==="Sent"?"Customer delivery marked as sent":action==="Finance"?"Added to finance queue":"Proforma · "+action+(["Revise","Rejected","Cancel"].includes(action)?" · "+reason.trim():""));
    const saved=await Proforma.findOneAndUpdate({_id:record._id,...req.accessScope,updatedAt:record.updatedAt,__v:record.__v},
      {...update,$inc:{__v:1}},{returnDocument:"after",runValidators:true});
    if(!saved)return res.status(409).json({message:"Proforma changed. Refresh first."});
    res.json({record:saved});
  }catch(err){handleError(res,err);}
});
module.exports=router;
