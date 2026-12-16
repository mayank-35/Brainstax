const {createActivity,handleError} = require("./recordTools");
const {cents,check,rentalDays} = require("../services/pricing");
const Movement=require("../models/RentalMovement");
const today=()=>new Date().toISOString().slice(0,10);
function external(value){
  const ref=text(value);
  check(/^[a-z0-9._:-]{1,120}$/i.test(ref) && !/\d{12}|[a-z]{5}\d{4}[a-z]/i.test(ref),"Use an opaque external reference");
  return ref;
}
function text(value) {
  check(typeof value==="string" && value.trim() && value.length<=200,"Supply a value of up to 200 characters");
  return value.trim();
}
function date(value) { rentalDays(value,value);return value; }
function choice(value,choices) { check(choices.includes(value),"Invalid selection"); return value; }
module.exports = (router,Order)=>{
  router.post("/:id/review",async(req,res)=>{
    try {
      const filter={_id:req.params.id,...req.accessScope};
      const order=await Order.findOne(filter);
      if(!order) return res.status(404).json({message:"Rental not found"});
      const b=req.body || {};
      const {action,status}=b;
      const admin=req.user.role==="Admin";
      if (["verification","payment","securityInstrument","bankGuarantee","extend","cancel","assign"].includes(action) && !admin)
        return res.status(403).json({message:"Admin access required"});
      check(order.status!=="Cancelled","Rental already cancelled");
      if(b.expectedUpdatedAt!==undefined && b.expectedUpdatedAt!==order.updatedAt?.toISOString())
        return res.status(409).json({message:"Order changed. Refresh before retrying."});
      const set={};
      const audit={by:req.ownerId,name:req.user.name,at:new Date()};
      let description;
      if(action==="assign"){
        check(typeof b.salesperson==="string" && /^[a-f0-9]{24}$/i.test(b.salesperson),"Select a salesperson");
        const user=await require("../models/User").findOne({_id:b.salesperson,organizationId:req.organizationId,isActive:true,role:{$in:["Employee","Admin"]}}).select("name");
        check(user && !user._id.equals(order.salesperson),"Select a different active salesperson");
        set.salesperson=user._id;
        set.salespersonName=user.name;
        description="Assigned to "+user.name+" - "+text(b.reason);
      } else if(action==="extend"){
        check((!order.approvalStatus||order.approvalStatus==="Approved") && ["Pending","Active","Overdue"].includes(order.status),"Only open approved rentals can be extended");
        const previous=(order.extendedUntil||order.endDate).toISOString().slice(0,10);
        const until=date(b.until);
        check(until>previous && until>=today(),"Choose a later return deadline");
        set.extendedUntil=until;
        set.extensions=[...(order.extensions||[]),{previous,until,reason:text(b.reason),...audit}];
        if(order.status==="Overdue")set.status="Active";
        description="Return extended from "+previous+" to "+until+" - "+text(b.reason);
      } else if(action==="cancel"){
        check(order.status==="Pending" && order.payment==="Unpaid" && !order.invoices.length,"Only unbilled pending rentals may be cancelled");
        check(!order.securityInstrument||order.securityInstrument.status==="Returned","Return held security first");
        check(!order.bankGuarantee||["Released","Rejected"].includes(order.bankGuarantee.status),"Resolve the bank guarantee first");
        check(!await Movement.exists({organizationId:req.organizationId,rentalId:order._id}),"Linked movement prevents cancellation");
        check(!await require("../models/Proforma").exists({organizationId:req.organizationId,orderId:order._id,orderType:"Rental",status:{$ne:"Cancelled"}}),"Cancel the linked proforma first");
        set.status="Cancelled";
        set.cancellation={reason:text(b.reason),...audit};
        description="Rental cancelled - "+set.cancellation.reason;
      } else if(action==="bankGuarantee"){
        check(Object.keys(b).every(k=>["action","status","reference","validUntil","expectedUpdatedAt"].includes(k)),"Use only external verification details");
        const reference=external(b.reference);
        const previous=order.bankGuarantee;
        if(previous && !["Released","Rejected"].includes(previous.status))check(reference===previous.reference,"Resolve the existing guarantee first");
        if(status==="Released")check(previous?.status==="Verified","Only a verified guarantee may be released");
        if(previous?.status==="Verified")check(["Verified","Released"].includes(status),"Release a verified guarantee before replacing it");
        set.bankGuarantee={reference,status:choice(status,["Pending","Verified","Rejected","Released"]),validUntil:date(b.validUntil),...audit};
        description="External bank guarantee status recorded - "+status+" - "+reference;
      } else if(action==="approval") {
        const current=order.approvalStatus;
        check(["Pending Approval","Escalated","Rejected"].includes(current),"No outstanding approval");
        if (status==="Escalated") check(current==="Pending Approval","Already escalated");
        else if(status==="Pending Approval") check(current==="Rejected","Cannot resubmit");
        else {
          if (!admin) return res.status(403).json({message:"Admin approval required"});
          check(current!=="Rejected","Resubmit before approval");
          choice(status,["Approved","Rejected"]);
        }
        set.approvalStatus=status;
        description=status+(status==="Rejected"||b.reason?" · "+text(b.reason):"");
      } else if(action==="verification") {
        check(Object.keys(b).every(k=>["action","status","reference","expectedUpdatedAt"].includes(k)),"Only status and external reference are accepted");
        set.verification={status:choice(status,["Pending","Verified","Failed"]),reference:external(b.reference),...audit};
        description="Background verification - "+status;
      } else if(action==="agreement") {
        check(typeof b.attachmentId==="string" && order.attachments.id(b.attachmentId),"Select an uploaded agreement");
        const validUntil=date(b.validUntil);
        const received=b.received?date(b.received):null;
        check(!received || received<=validUntil,"Invalid agreement period");
        if(status==="Signed")check(received,"Enter signed copy receipt date");
        if(received)check(received<=today(),"Receipt date cannot be in the future");
        if(order.agreement?.status==="Signed"){
          check(status==="Signed" && validUntil>=order.agreement.validUntil,"A signed agreement cannot be downgraded");
        }
        set.agreement={...audit,attachmentId:b.attachmentId,validUntil,received,status:choice(status,["Draft","Sent","Signed"]),verifiedBy:req.ownerId};
        description="Agreement "+status+" - "+order.attachments.id(b.attachmentId).name+" through "+validUntil;
      } else if(action==="securityInstrument") {
        const amount=cents(b.amount);
        const returned=cents(b.returned||0);
        const received=date(b.received);
        check(amount>0 && returned<=amount && (!returned || date(b.returnDate)>=received),"Invalid security or return amount/date");
        check(received<=today() && (!returned||b.returnDate<=today()),"Cannot record future receipts or returns");
        const previous=order.securityInstrument;
        if(previous && previous.status!=="Returned"){
          check(previous.reference===text(b.reference) && previous.type===text(b.type) && amount===cents(previous.amount) && received===previous.received,"Return the existing instrument before replacing it");
          check(returned>=cents(previous.returned||0) && (!previous.returnDate || b.returnDate>=previous.returnDate),"Cannot reverse an instrument return");
        }else if(previous)check(text(b.reference)!==previous.reference,"Instrument already returned");
        check(b.deposited===undefined||typeof b.deposited==="boolean","Invalid deposit status");
        set.securityInstrument={...audit,remark:b.remark?text(b.remark):"",amount:amount/100,returned:returned/100,received,returnDate:returned?b.returnDate:null,
          type:text(b.type),reference:text(b.reference),holder:text(b.holder),deposited:Boolean(b.deposited),
          status:returned===amount?"Returned":returned?"Partially returned":"Held"};
        description="Security "+set.securityInstrument.reference+" - "+set.securityInstrument.status+" - returned "+returned/100+" of "+amount/100;
      } else if(action==="bill") {
        check(!order.approvalStatus || order.approvalStatus==="Approved","Rental approval required");
        const max=order.totalAmount!=null?cents(order.totalAmount):cents(order.rate)*order.quantity*rentalDays(order.startDate,order.endDate);
        const amount=cents(b.amount);
        const billed=order.invoices.reduce((n,i)=>n+cents(i.amount),0);
        const number=text(b.number).toUpperCase();
        check(!await Order.exists({organizationId:req.organizationId,"invoices.number":number}),"Invoice number already recorded");
        check(!order.invoices.some(i=>i.number.toUpperCase()===number) && amount>0 && billed+amount<=max,"Duplicate invoice or billed amount exceeds rental value");
        check(!order.invoices.length ? order.payment==="Unpaid" : true,"Reconcile previous payments first");
        check(date(b.dueDate)>=date(b.date),"Invalid due date");
        set.invoices=[...order.invoices,{number,date:b.date,dueDate:b.dueDate,amount:amount/100,...audit}];
        description="Recorded rental invoice "+number;
      } else if(action==="payment") {
        const reference=text(b.reference);
        check(order.invoices.some(i=>i.number===b.number&&!i.reference) && !order.invoices.some(i=>i.reference?.toLowerCase()===reference.toLowerCase()),"Invalid invoice or duplicate reference");
        check(order.invoices.find(i=>i.number===b.number).date<=today(),"Invoice date has not arrived");
        set.invoices=order.invoices.map(i=>i.number===b.number?{...i,reference,paidAt:new Date(),paidBy:req.ownerId,paidByName:req.user.name}:i);
        const total=order.totalAmount!=null?cents(order.totalAmount):cents(order.rate)*order.quantity*rentalDays(order.startDate,order.endDate);
        set.payment=set.invoices.reduce((n,i)=>n+(i.reference?cents(i.amount):0),0)===total?"Paid":"Partial";
        description="Payment recorded for "+b.number;
      } else throw Object.assign(new Error("Invalid action"),{statusCode:400});
      const apply=async session=>{
        const updated=await Order.findOneAndUpdate({...filter,updatedAt:order.updatedAt,__v:order.__v},{
          $set:set,$inc:{__v:1},$push:{activityHistory:createActivity(req,action,description)},
          ...(action==="bill" && {$addToSet:{invoiceKeys:set.invoices.at(-1).number}})
        },{returnDocument:"after",runValidators:true,session});
        if(!updated)throw Object.assign(new Error("Order changed. Refresh before retrying."),{statusCode:409});
        if(action==="extend"){
          await Movement.updateOne({organizationId:req.organizationId,rentalId:order._id},
            {$set:{expectedReturn:set.extendedUntil},$inc:{__v:1}},{session});
        }
        return updated;
      };
      const updated=action==="extend"?await Order.db.transaction(apply):await apply(null);
      res.json({order:updated});
    } catch(err) {if(err.code===11000)return res.status(409).json({message:"Invoice number already recorded"});handleError(res,err);}
  });
};
