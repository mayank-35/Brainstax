const express = require("express");
const mongoose = require("mongoose");

const Lead = require("../models/Lead");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authMiddleware);

// Identify authenticated user and organization

router.use((req, res, next) => {
  const userId = req.user.id;
  const organizationId = req.user.organizationId;

  if (!mongoose.isValidObjectId(userId)) {
    return res.status(401).json({
      success: false,
      message: "Invalid user session",
    });
  }

  if (!mongoose.isValidObjectId(organizationId)) {
    return res.status(403).json({
      success: false,
      message: "No valid organization assigned to this account",
    });
  }

  if (!["Admin", "Employee"].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: "Invalid user role",
    });
  }

  req.ownerId = userId;
  req.organizationId = organizationId;

  next();
});

// Organization-based access filter

function getAccessFilter(req) {
  const filter = {
    organizationId: req.organizationId,
  };

  // Employees can access only their own leads

  if (req.user.role === "Employee") {
    filter.createdBy = req.ownerId;
  }

  // Admin can access all leads within the organization

  return filter;
}

// Allowed lead fields

const {check,rentalDays}=require("../services/pricing");
const Quotation=require("../models/Quotation");
const SalesOrder=require("../models/SalesOrder");
const RentalOrder=require("../models/RentalOrder");
const Company=require("../models/Company");
const Contact=require("../models/Contact");

// Only return links the caller can open. The conversion guard runs independently.
async function present(req,leads){
  const filter={...getAccessFilter(req),leadId:{$in:leads.map(l=>l._id)}};
  const [quotes,sales,rentals]=await Promise.all([
    Quotation.find(filter).select("leadId status quotationType totalAmount createdAt").sort("-createdAt").lean(),
    SalesOrder.find(filter).select("leadId status").lean(),RentalOrder.find(filter).select("leadId status").lean()
  ]);
  const grouped=new Map(leads.map(l=>[String(l._id),{...l.toObject(),nextStatuses:l.nextStatuses(),quotations:[],orders:[]}]));
  for(const q of quotes)grouped.get(String(q.leadId)).quotations.push(q);
  for(const [kind,rows] of [["Sales",sales],["Rental",rentals]])for(const o of rows)
    grouped.get(String(o.leadId)).orders.push({...o,kind});
  for(const row of grouped.values()){
    if(row.orders.length)row.nextStatuses=[];
    else if(row.quotations.some(q=>q.status!=="Cancelled"))row.nextStatuses=row.nextStatuses.filter(s=>s!=="Won");
  }
  return [...grouped.values()];
}
const {createActivity}=require("./recordTools");
require("./recordTools").register(router,Lead,getAccessFilter);
require("./leadActions")(router,Lead,getAccessFilter);

async function getLeadData(body,req) {
  const fields = [
    "name",
    "company",
    "email",
    "phone",
    "location",
    "value",
    "status",
    "leadType","priority","source","active","closingDate",
  ];

  const data = {};

  fields.forEach((field) => {
    if (body[field] !== undefined) {
      data[field] = body[field];
    }
  });

  for(const field of ["status","leadType","priority"]){
    if(data[field] !== undefined) check(typeof data[field]==="string" && data[field].trim(),"Invalid "+field);
  }
  if(data.closingDate){rentalDays(data.closingDate,data.closingDate);}
  if(data.closingDate==="")data.closingDate=null;
  if(data.value!==undefined)check(typeof data.value==="number" && Number.isFinite(data.value) && data.value>=0,"Invalid lead value");
  if(data.active!==undefined)check(typeof data.active==="boolean","Invalid activation");
  if(body.customerId){
    const customer=await require("../services/customerHistory").activeCustomer(getAccessFilter(req),body.customerId);
    data.customerId=customer._id;
    data.company=customer.company;
    data.companyId=customer.companyId||null;
  }else if(body.companyId){
    check(typeof body.companyId==="string" && mongoose.isObjectIdOrHexString(body.companyId),"Invalid company");
    const company=await Company.findOne({...getAccessFilter(req),_id:body.companyId,active:true});
    check(company,"Active company unavailable");
    data.companyId=company._id;
    data.company=company.name;
  }
  return data;
}

// Error handling

function handleError(res, error) {
  if(error.statusCode===400)return res.status(400).json({message:error.message});
  if (
    error.name === "ValidationError" ||
    error.name === "CastError"
  ) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  console.error("Lead route error:", error.message);

  return res.status(500).json({
    success: false,
    message: "Something went wrong",
  });
}

// GET ALL LEADS

router.get("/", async (req, res) => {
  try {
    const leads = await Lead.find(
      getAccessFilter(req)
    ).select("-activityHistory -quoteNotes -attachments -calls").sort({ createdAt: -1 });

    res.json({
      success: true,
      leads:await present(req,leads),
    });
  } catch (error) {
    handleError(res, error);
  }
});

// GET SINGLE LEAD

router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lead ID",
      });
    }

    const lead = await Lead.findOne({
      ...getAccessFilter(req),
      _id: req.params.id,
    });

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
      });
    }

    const [record]=await present(req,[lead]);
    const contact=lead.customerId && await Contact.findOne({...getAccessFilter(req),_id:lead.customerId}).select("companyId name email phone").lean();
    const companyId=contact?contact.companyId:lead.companyId;
    const company=companyId && await Company.findOne({...getAccessFilter(req),_id:companyId}).select("name billingAddress shippingAddress active").lean();
    res.json({
      success: true,
      lead:{...record,linkedCompany:company,linkedContact:contact},
    });
  } catch (error) {
    handleError(res, error);
  }
});

// CREATE LEAD

router.post("/", async (req, res) => {
  try {
    check(!req.body.status||req.body.status==="Open","New leads start open");
    const lead = await Lead.create({
      ...await getLeadData(req.body,req),
      activityHistory:[createActivity(req,"Created","Lead created.")],

      organizationId: req.organizationId,

      createdBy: req.ownerId,
    });

    res.status(201).json({
      success: true,
      message: "Lead created successfully",
      lead:(await present(req,[lead]))[0],
    });
  } catch (error) {
    handleError(res, error);
  }
});

// UPDATE LEAD

router.put("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lead ID",
      });
    }

    const scope={...getAccessFilter(req),_id:req.params.id};
    const current=await Lead.findOne(scope);
    if(!current)return res.status(404).json({message:"Lead not found"});
    if(req.body.expectedUpdatedAt!==undefined && current.updatedAt?.toISOString()!==req.body.expectedUpdatedAt)
      return res.status(409).json({message:"Lead changed. Refresh first."});
    const data=await getLeadData(req.body,req);
    const keys=Object.keys(data);
    check(keys.length,"Provide changes");
    let activity=createActivity(req,"Updated","Lead details updated.");
    if(data.active!==undefined){
      check(keys.length===1 && data.active!==current.active,"Change activation separately");
      activity=createActivity(req,data.active?"Reactivated":"Deactivated",data.active?"Lead reactivated.":"Lead deactivated.");
    }else{
      check(current.active,"Reactivate this lead before editing");
      if(current.customerId){
        check(!data.customerId||current.customerId.equals(data.customerId),"Customer cannot be changed");
        if(!data.customerId){delete data.company;delete data.companyId;}
      }
      if(current.companyId && data.customerId && !data.companyId && !current.customerId)
        return res.status(409).json({message:"Select a customer linked to this company"});
      if(current.companyId && data.companyId && !current.companyId.equals(data.companyId))
        return res.status(409).json({message:"Lead already linked to another company"});
      if(current.companyId && !data.companyId)delete data.company;
      if(data.leadType && data.leadType!==current.leadType){
        check(!current.products.length && !await Lead.linked(req.organizationId,current._id),"Remove products and resolve linked records before changing category");
      }
      if(data.status!==undefined && data.status!==current.status){
        check(current.nextStatuses().includes(data.status),"Invalid status transition");
        if(data.status==="Won")check((data.leadType||current.leadType)==="Sales" && !await Lead.linked(req.organizationId,current._id),"Complete the linked quotation instead");
        if(data.status==="Lost")check(typeof req.body.lostReason==="string" && req.body.lostReason.trim() && req.body.lostReason.length<=1000,"Provide a lost lead reason");
        data.lostReason=data.status==="Lost"?req.body.lostReason.trim():"";
        activity=createActivity(req,"Status",current.status+" to "+data.status+(data.lostReason?" - "+data.lostReason:""),current.status,data.status);
      }
    }
    const lead=await Lead.findOneAndUpdate({...scope,updatedAt:current.updatedAt,__v:current.__v},
      {$set:data,$push:{activityHistory:activity},$inc:{__v:1}},{returnDocument:"after",runValidators:true});
    if(!lead)return res.status(409).json({message:"Lead changed. Refresh first."});
    res.json({
      success: true,
      message: "Lead updated successfully",
      lead:(await present(req,[lead]))[0],
    });
  } catch (error) {
    handleError(res, error);
  }
});

// DELETE LEAD

router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lead ID",
      });
    }

    const current=await Lead.findOne({...getAccessFilter(req),_id:req.params.id});
    if(!current)return res.status(404).json({message:"Lead not found"});
    if(current.calls.length||current.events.length||current.products.length||current.quoteNotes.length||current.attachments.length||
      await Lead.linked(req.organizationId,current._id)||await Quotation.exists({organizationId:req.organizationId,leadId:current._id}))
      return res.status(409).json({message:"Deactivate this lead to preserve linked records."});
    const lead = await Lead.findOneAndDelete({
      updatedAt:current.updatedAt,__v:current.__v,
      ...getAccessFilter(req),
      _id: req.params.id,
    });

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
      });
    }

    res.json({
      success: true,
      message: "Lead deleted successfully",
    });
  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;
