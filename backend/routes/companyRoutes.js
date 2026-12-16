const Company=require("../models/Company");
const Contact=require("../models/Contact");
const {check,cents}=require("../services/pricing");
const {createActivity,handleError}=require("./recordTools");
const {histories}=require("../services/customerHistory");
const router=require("./scopedRouter")(Company);
router.get("/",async(req,res)=>{
  if(req.query.view==="picker"){
    const companies=await Company.find(req.accessScope).select("name city billingAddress shippingAddress active").sort("name").lean();
    return res.json({companies});
  }
  const companies=await Company.find(req.accessScope)
    .select("name email phone city state country postalCode billingAddress shippingAddress active createdAt paymentTerms creditLimit createdBy").sort("name").lean();
  const [contacts,users]=await Promise.all([
    Contact.find({...req.accessScope,companyId:{$in:companies.map(c=>c._id)}}).select("name companyId email phone status type").sort("name").lean(),
    require("../models/User").find({organizationId:req.organizationId,_id:{$in:companies.map(c=>c.createdBy)}}).select("name").lean()
  ]);
  const owners=new Map(users.map(u=>[String(u._id),u.name]));
  const rows=new Map(companies.map(c=>[String(c._id),c]));
  for(const company of companies){
    company.contacts=[];
    company.owner=owners.get(String(company.createdBy));
  }
  for(const contact of contacts)rows.get(String(contact.companyId)).contacts.push(contact);
  const balances=await histories(req.accessScope,contacts,true,companies.map(c=>c._id));
  for(const [id,c] of rows){
    c.salesDue=balances.get(id)?.salesDue||0;
    c.rentalDue=balances.get(id)?.rentalDue||0;
  }
  res.json({companies});
});
router.get("/:id",async(req,res)=>{
  const company=await Company.findOne({...req.accessScope,_id:req.params.id}).lean();
  if(!company)return res.status(404).json({message:"Company not found"});
  const contacts=await Contact.find({...req.accessScope,companyId:company._id}).select("name email phone status designation");
  const history=await require("../services/customerHistory")(req.accessScope,contacts.map(c=>c._id),company._id);
  res.json({company:{...company,contacts,...history}});
});
async function save(req,res){
  try{
    const b=req.body||{};
    const fields={};
    for(const key of ["name","email","website","state","postalCode","country","city","phone","billingAddress","shippingAddress","preferences","paymentTerms"]){
      if(b[key]!==undefined){check(typeof b[key]==="string","Invalid "+key);fields[key]=b[key].trim();}
    }
    if(b.active!==undefined){check(typeof b.active==="boolean","Invalid activation");fields.active=b.active;}
    if(fields.name)fields.key=fields.name.toLowerCase().replace(/\s+/g," ");
    if (b.creditLimit!==undefined || b.paymentTerms!==undefined){
      if(!req.isAdmin)return res.status(403).json({message:"Only admins can set financial terms"});
      if(b.creditLimit!==undefined)fields.creditLimit=b.creditLimit===null?null:cents(b.creditLimit)/100;
    }
    const entry=createActivity(req,"Company",req.params.id?"Company details updated"+(fields.active===undefined?"":fields.active?" (active)":" (inactive)"):"Company added");
    const company=req.params.id?await Company.findOneAndUpdate({...req.accessScope,_id:req.params.id,updatedAt:new Date(b.updatedAt)},
      {$set:fields,$push:{activityHistory:entry}},{returnDocument:"after",runValidators:true}):
      await Company.create({...fields,organizationId:req.organizationId,createdBy:req.ownerId,activityHistory:[entry]});
    if(!company)return res.status(409).json({message:"Company unavailable or changed. Refresh."});
    res.status(req.params.id?200:201).json({company});
  }catch(err){
    if(err.code===11000)return res.status(409).json({message:"Company name already registered"});
    handleError(res,err);
  }
}
router.post("/",save);
router.put("/:id",save);
module.exports=router;
