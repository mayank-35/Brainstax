const mongoose=require("mongoose");
const {ObjectId,Mixed}=mongoose.Schema.Types;
const schema=new mongoose.Schema({
  ...require("../services/recordFields")(),
  organizationId:{type:ObjectId,required:true,immutable:true},
  createdBy:{type:ObjectId,required:true,immutable:true},
  orderId:{type:ObjectId,required:true,immutable:true},
  orderType:{type:String,enum:["Sales","Rental"],required:true},
  customer:String,company:String,customerId:ObjectId,quotationId:ObjectId,
  items:[Mixed],totalAmount:Number,subtotal:Number,freight:Number,gstAmount:Number,
  terms:{type:String,maxlength:4000},dueDate:Date,
  sentAt:Date,financeAt:Date,
  revisions:[Mixed],status:{type:String,enum:["Draft","Pending Approval","Approved","Rejected","Cancelled"],default:"Draft"}
},{timestamps:true});
schema.index({organizationId:1,orderType:1,orderId:1},{unique:true});
module.exports=mongoose.model("Proforma",schema);
