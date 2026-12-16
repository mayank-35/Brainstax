const mongoose = require("mongoose");
const {ObjectId,Mixed} = mongoose.Schema.Types;
module.exports = () => ({
  attachments: [{
    name:{type:String,required:true,maxlength:180}, mime:{type:String,required:true},
    size:{type:Number,required:true}, uploadedAt:{type:Date,required:true},
    uploadedBy:{type:ObjectId,ref:"User",required:true},uploadedByName:{type:String,required:true}
  }],
  attachmentFiles:{type:Map,of:new mongoose.Schema({data:Buffer,preview:String},{_id:false}),select:false},
  quoteNotes:[{
    text:{type:String,required:true,maxlength:4000},category:{type:String,required:true},
    author:{type:ObjectId,ref:"User",required:true},authorName:String,createdAt:{type:Date,default:Date.now},
    attachmentId:ObjectId,mentions:[{_id:ObjectId,name:String}]
  }],
  activityHistory:{type:[Mixed],default:[]}
});
