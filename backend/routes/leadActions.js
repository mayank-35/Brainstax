const {createActivity,handleError}=require("./recordTools");
const Product=require("../models/Product");
const {check}=require("../services/pricing");
function eventTime(value) {
  check(typeof value==="string" && /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value),"Enter a valid date");
  const day=value.slice(0,10);
  const date=new Date(value);
  check(Number.isFinite(+date) && Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0,10)===day,"Enter a valid date");
  return date;
}

module.exports=(router,Lead,scope)=>{
  router.post("/:id/actions",async(req,res)=>{
    try{
      const filter={...scope(req),_id:req.params.id,active:{$ne:false}};
      const lead=await Lead.findOne(filter);
      if(!lead)return res.status(404).json({message:"Active lead not found"});
      const b=req.body||{};
      const by=req.ownerId;
      if(b.expectedUpdatedAt!==undefined && b.expectedUpdatedAt!==lead.updatedAt?.toISOString())
        return res.status(409).json({message:"Lead changed. Refresh first."});
      filter.__v=lead.__v;
      filter.updatedAt=lead.updatedAt;
      const update={$push:{},$inc:{__v:1}};
      if(["Lost","Won"].includes(lead.status) && !["assign","complete","cancelEvent","call"].includes(b.action))
        return res.status(409).json({message:"This lead is closed"});
      let description;
      if(b.action==="assign"){
        if(req.user.role!=="Admin")return res.status(403).json({message:"Admin assignment required"});
        check(typeof b.salesperson==="string"&&/^[a-f0-9]{24}$/i.test(b.salesperson),"Select a salesperson");
        const user=await require("../models/User").findOne({_id:b.salesperson,organizationId:req.organizationId,isActive:true,role:{$in:["Admin","Employee"]}}).select("name");
        check(user&&!user._id.equals(lead.salesperson),"Choose a different active salesperson");
        check(typeof b.reason==="string"&&b.reason.trim()&&b.reason.length<=500,"Provide an assignment reason");
        update.$set={salesperson:user._id,salespersonName:user.name};
        description="Assigned to "+user.name+" - "+b.reason.trim();
      }else if(["complete","cancelEvent"].includes(b.action)){
        const event=typeof b.eventId==="string"&&lead.events.id(b.eventId);
        check(event&&!event.completedAt&&!event.cancelledAt,"Event unavailable or already closed");
        filter["events._id"]=event._id;
        update.$set={[b.action==="complete"?"events.$.completedAt":"events.$.cancelledAt"]:new Date()};
        description=(b.action==="complete"?"Completed ":"Cancelled ")+event.title;
      }else if(["event","followUp","reschedule"].includes(b.action)){
        const start=eventTime(b.start),end=eventTime(b.end);
        check(typeof b.title==="string" && b.title.trim() && b.title.length<=500 && start<end,"Check event title and times");
        check(!b.link || (typeof b.link==="string" && b.link.length<=2048 && /^https:\/\//i.test(b.link) && URL.canParse(b.link)),"Use an HTTPS meeting link");
        const previous=b.action==="reschedule" && typeof b.eventId==="string" && lead.events.id(b.eventId);
        if(b.action==="reschedule")check(previous&&!previous.completedAt&&!previous.cancelledAt,"Select an open event");
        const remindAt=b.remindAt?eventTime(b.remindAt):null;
        check(!remindAt||remindAt<=start,"Reminder must be on or before the start time");
        const kind=previous?previous.kind||"event":b.action;
        const entry={kind,title:b.title.trim(),start,end,link:b.link||"",by,byName:req.user.name,remindAt};
        check(!lead.events.some(e=>!e.cancelledAt&&!e.completedAt&&!e._id.equals(previous?._id)&&e.title===entry.title&&+e.start===+start),"Event already scheduled");
        if(previous){
          filter["events._id"]=previous._id;
          update.$set={"events.$":{...entry,_id:previous._id}};
        }else update.$push.events=entry;
        description=(previous?"Rescheduled ":"Scheduled ")+entry.title+" - "+start.toISOString();
      }else if(b.action==="call"){
        check(["Connected","Missed","Busy","No answer"].includes(b.outcome) && typeof b.remark==="string" && b.remark.length<=2000,"Invalid call log");
        const date=b.date?eventTime(b.date):new Date();
        const direction=b.direction||"Outgoing";
        const duration=b.duration??0;
        check(date<=new Date() && ["Incoming","Outgoing"].includes(direction) && Number.isInteger(duration)&&duration>=0&&duration<=86400,"Check call time, direction and duration");
        update.$push.calls={date,direction,duration,outcome:b.outcome,remark:b.remark.trim(),by,number:lead.phone,byName:req.user.name};
        description="Call · "+b.outcome;
      }else{
        check(typeof b.productId==="string" && /^[a-f0-9]{24}$/i.test(b.productId),"Invalid product");
        if(b.action==="quantity"){
          check(Number.isSafeInteger(b.quantity)&&b.quantity>0,"Enter a whole quantity");
          filter["products.productId"]=b.productId;
          update.$set={"products.$.quantity":b.quantity};
          description="Product quantity changed to "+b.quantity;
        }else if(b.action==="remove"){
          filter["products.productId"]=b.productId;
          update.$pull={products:{productId:b.productId}};
          description="Removed a product";
        }else{
          check(b.action==="product" && Number.isSafeInteger(b.quantity) && b.quantity>0,"Enter a positive whole quantity");
          check(lead.products.length<100,"Maximum 100 linked products");
          const p=await Product.findOne({_id:b.productId,organizationId:req.organizationId,active:true});
          check(p,"Product unavailable");
          filter["products.productId"]={$ne:p._id};
          update.$push.products={productId:p._id,name:p.name,sku:p.sku,taxRate:p.gst,quantity:b.quantity,price:lead.leadType==="Rental"?p.rentalPrice:p.sellingPrice};
          description="Added "+p.name;
        }
      }
      update.$push.activityHistory=createActivity(req,b.action,description);
      const saved=await Lead.findOneAndUpdate(filter,update,{returnDocument:"after",runValidators:true});
      if(!saved)return res.status(409).json({message:"Duplicate entry or lead changed"});
      res.json({lead:saved});
    }catch(err){handleError(res,err);}
  });
};
