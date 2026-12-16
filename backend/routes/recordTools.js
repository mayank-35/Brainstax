const apiError = (statusCode,message)=>Object.assign(new Error(message),{statusCode});
function handleError(res,error) {
  if (error.statusCode) return res.status(error.statusCode).json({message:error.message});
  if (["ValidationError","CastError"].includes(error.name)) return res.status(400).json({message:"Invalid record or fields"});
  res.status(500).json({message:"Could not update this record"});
}
function createActivity(req,action,description,previousStatus="",newStatus="",date=new Date()) {
  return {action,description,previousStatus,newStatus,date,performedBy:req.ownerId,performedByName:req.user.name};
}
function register(router,Model,getAccessFilter) {
  const config = {Model,getAccessFilter,createActivity,apiError,handleError};
  require("./recordNotes")(router,config);
  require("./quotationAttachments")(router,config);
}
module.exports = {createActivity,handleError,register};
