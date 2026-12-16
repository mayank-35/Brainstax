const mongoose = require("mongoose");

const leadSchema = new mongoose.Schema(
  {
    ...require("../services/recordFields")(),
    customerId:{type:mongoose.Schema.Types.ObjectId,ref:"Contact"},
    companyId:{type:mongoose.Schema.Types.ObjectId,ref:"Company"},
    salesperson:{type:mongoose.Schema.Types.ObjectId,ref:"User"},
    salespersonName:String,
    closingDate:Date,
    lostReason:{type:String,trim:true,maxlength:1000},
    active:{type:Boolean,default:true},
    leadType:{type:String,enum:["Sales","Rental"],default:"Sales"},
    source:{type:String,trim:true,maxlength:100},
    priority:{type:String,enum:["Low","Medium","High"],default:"Medium"},
    products:[{productId:mongoose.Schema.Types.ObjectId,name:String,sku:String,quantity:Number,price:Number,taxRate:Number}],
    events:[{title:String,start:Date,end:Date,link:String,kind:String,remindAt:Date,completedAt:Date,cancelledAt:Date,byName:String,by:mongoose.Schema.Types.ObjectId}],
    calls:[{date:Date,outcome:String,remark:String,direction:String,duration:Number,number:String,byName:String,by:mongoose.Schema.Types.ObjectId}],
    name: {
      type: String,
      required: true,
      trim: true,
    },

    company: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    phone: {
      type: String,
      required: true,
      trim: true,
    },

    location: {
      type: String,
      required: true,
      trim: true,
    },

    value: {
      type: Number,
      required: true,
      min: 0,
    },

    status: {
      type: String,
      enum: ["Open","Qualified","Proposal","Negotiation","Won","Lost"],
      default: "Open",
    },

    // Organization Ownership

    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      immutable: true,
      index: true,
    },

    // User Ownership

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Organization-based data access indexes

leadSchema.index({
  organizationId: 1,
  createdBy: 1,
  createdAt: -1,
});

leadSchema.index({
  organizationId: 1,
  createdAt: -1,
});

// Keep the transition rules in the API. The UI consumes the allowed choices.
leadSchema.methods.nextStatuses=function(){
  if(!this.active||this.status==="Won")return [];
  if(this.status==="Lost")return ["Open"];
  const next={Open:"Qualified",Qualified:"Proposal",Proposal:"Negotiation"}[this.status];
  return [...(next?[next]:[]),...(this.leadType==="Sales"?["Won"]:[]),"Lost"];
};
leadSchema.statics.linked=async function(organizationId,leadId,session=null){
  const scope={organizationId,leadId};
  for(const model of ["SalesOrder","RentalOrder","Quotation"]){
    const filter=model==="Quotation"?{...scope,status:{$ne:"Cancelled"}}:scope;
    if(await mongoose.model(model).exists(filter).session(session))return true;
  }
  return false;
};
module.exports = mongoose.model("Lead", leadSchema);
