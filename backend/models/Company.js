const mongoose=require("mongoose");
const {ObjectId}=mongoose.Schema.Types;
const schema=new mongoose.Schema({
  ...require("../services/recordFields")(),
  organizationId:{type:ObjectId,required:true,immutable:true},
  createdBy:{type:ObjectId,required:true,immutable:true},
  name:{type:String,required:true,trim:true,maxlength:200},
  email:{type:String,lowercase:true,trim:true,maxlength:254,match:/^$|^[^\s@]+@[^\s@]+\.[^\s@]+$/},
  website:{type:String,maxlength:300},state:{type:String,maxlength:100},
  postalCode:{type:String,maxlength:20},country:{type:String,maxlength:100},
  key:{type:String,required:true},phone:{type:String,trim:true,maxlength:30},
  city:{type:String,trim:true,maxlength:100},active:{type:Boolean,default:true},
  billingAddress:{type:String,maxlength:1000},shippingAddress:{type:String,maxlength:1000},
  paymentTerms:{type:String,maxlength:500},creditLimit:{type:Number,min:0},
  preferences:{type:String,maxlength:1000}
},{timestamps:true});
schema.index({organizationId:1,key:1},{unique:true});
module.exports=mongoose.model("Company",schema);
