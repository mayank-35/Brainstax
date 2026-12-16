const {createActivity,handleError} = require("./recordTools");
const {check} = require("../services/pricing");

module.exports = function register(router,Model,scope) {
  router.post("/:id/fulfillment",async(req,res)=>{
    try {
      const order = await Model.findOne({_id:req.params.id,...scope(req)});
      if (!order) return res.status(404).json({message:"Order not found"});
      const {action,number,date,attachmentId,index,quantity,remark="",requestId} = req.body || {};
      check(order.status!=="Cancelled" && order.cancellation?.state!=="Requested","Cannot change a cancelled order or pending request");
      const match = {_id:order._id,...scope(req),updatedAt:order.updatedAt,__v:order.__v};
      const update = {$inc:{__v:1},$push:{}};
      if (action==="PO") {
        check(typeof number==="string" && number.trim() && number.length<=100, "Enter the purchase order number");
        check(typeof date==="string" && /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) &&
          new Date(date).toISOString().slice(0,10)===date,"Invalid purchase order date");
        if (attachmentId) {
          check(typeof attachmentId==="string" && order.attachments.id(attachmentId),"Attachment unavailable");
          match["attachments._id"]=attachmentId;
        }
        update.$set={purchaseOrder:{number:number.trim(),date,attachmentId:attachmentId||null}};
        update.$push.activityHistory=createActivity(req,action,"Purchase order "+number.trim()+" recorded.");
      } else {
        check(order.approvalStatus==="Approved" && ["Shipped","Delivered"].includes(action),"Approved order required");
        const line=(order.items?.length?order.items:[order])[index];
        check(Number.isInteger(index) && index>=0 && line && Number.isSafeInteger(quantity) && quantity>0,"Invalid line or quantity");
        check(typeof remark==="string" && remark.length<=1000 && typeof requestId==="string" && /^[a-f0-9-]{36}$/i.test(requestId),"Invalid remark or request");
        const moved = type=>order.movements.filter(m=>m.index===index && m.action===type).reduce((n,m)=>n+m.quantity,0);
        const limit=action==="Shipped" ? line.quantity-moved("Shipped") : moved("Shipped")-moved("Delivered");
        check(quantity<=limit,"Only "+limit+" units eligible");
        match["movements.requestId"]={$ne:requestId};
        update.$push.movements={action,index,quantity,product:line.product,remark,requestId,date:new Date(),by:req.ownerId};
        update.$push.activityHistory=createActivity(req,action,action+" "+quantity+" × "+line.product);
      }
      const saved=await Model.findOneAndUpdate(match,update,{returnDocument:"after",runValidators:true})
        .select("movements activityHistory updatedAt purchaseOrder");
      if (!saved) return res.status(409).json({message:"Order changed or request already processed. Refresh."});
      res.json(saved);
    } catch(err) { handleError(res,err); }
  });
};
