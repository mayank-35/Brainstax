const {Router}=require("express");
const auth=require("../middleware/authMiddleware");
const roles=require("../middleware/roleMiddleware");
module.exports = function scopedRouter(Model,access) {
  const router=Router();
  router.use(auth,roles("Employee","Admin"),(req,res,next)=>{
    req.organizationId=req.user.organizationId;
    req.ownerId=req.user.id;
    req.isAdmin=req.user.role==="Admin";
    req.accessScope={organizationId:req.organizationId,...(req.isAdmin?{}:{createdBy:req.ownerId})};
    next();
  });
  router.param("id",(req,res,next,id)=>/^[0-9a-f]{24}$/i.test(id)?next():res.status(400).json({message:"Invalid ID"}));
  if(Model) require("./recordTools").register(router,Model,access || (req=>req.accessScope));
  return router;
};
