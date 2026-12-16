const express = require("express");
const mongoose = require("mongoose");

const Contact = require("../models/Contact");

const authMiddleware = require("../middleware/authMiddleware");
const requireRole = require("../middleware/roleMiddleware");

const router = express.Router();

router.use(authMiddleware);
router.use(requireRole("Admin", "Employee"));

// ========================================
// USER AND ORGANIZATION IDENTIFICATION
// ========================================

router.use((req, res, next) => {
  const userId =
    req.user?.id ||
    req.user?.userId ||
    req.user?._id;

  const organizationId = req.user?.organizationId;

  if (!mongoose.isValidObjectId(userId)) {
    return res.status(401).json({
      success: false,
      message: "Invalid user. Please login again.",
    });
  }

  if (!mongoose.isValidObjectId(organizationId)) {
    return res.status(403).json({
      success: false,
      message: "Organization access is required.",
    });
  }

  req.ownerId = userId;
  req.organizationId = organizationId;

  req.accessScope = {
    organizationId,

    ...(req.user.role === "Admin"
      ? {}
      : { createdBy: userId }),
  };

  next();
});

// ========================================
// ALLOWED CONTACT FIELDS
// ========================================

require("./recordTools").register(router,Contact,req=>req.accessScope);
async function getContactData(body,req,current) {
  const data = {};

  const allowedFields = [
    "name",
    "company",
    "email",
    "phone",
    "designation",
    "city",
    "address",
    "type",
    "status",
  ];

  allowedFields.forEach((field) => {
    if (body[field] !== undefined) {
      data[field] = body[field];
    }
  });

  if(data.email!==undefined){
    if(typeof data.email!=="string")throw Object.assign(new Error("Invalid email"),{statusCode:400});
    data.emailKey=data.email.trim().toLowerCase();
    if(await Contact.exists({organizationId:req.organizationId,email:data.emailKey,...(current?{_id:{$ne:current._id}}:{})}))
      throw Object.assign(new Error("Contact already registered"),{code:11000});
  }
  if (body.companyId || (current?.companyId && body.companyId!==null)) {
    const id=body.companyId||String(current.companyId);
    const company=typeof id==="string" && await require("../models/Company").findOne({_id:id,...req.accessScope,...(String(current?.companyId)===id?{}:{active:true})});
    if(!company)throw Object.assign(new Error("Company unavailable"),{statusCode:400});
    data.companyId=company._id;
    data.company=company.name;
  } else if(body.companyId===null) data.companyId=null;
  return data;
}

// ========================================
// ERROR HANDLING
// ========================================

function handleError(res, error) {
  if(error.name==="DocumentNotFoundError")return res.status(409).json({message:"Contact changed. Refresh first."});
  if(error.code===11000)return res.status(409).json({message:"Contact already registered"});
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

  console.error("Contact Error:", error);

  return res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
}

// ========================================
// VALIDATE CONTACT ID
// ========================================

router.param("id", (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid contact ID.",
    });
  }

  next();
});

// ========================================
// GET ALL CONTACTS
// ========================================

router.get("/", async (req, res) => {
  try {
    const contacts = await Contact.find(
      req.accessScope
    ).sort({ createdAt: -1 }).lean();

    res.status(200).json({
      success: true,
      contacts:await require("../services/customerHistory").withCompanies(req.accessScope,contacts),
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET SINGLE CONTACT
// ========================================

router.get("/:id", async (req, res) => {
  try {
    const contact = await Contact.findOne({
      _id: req.params.id,

      ...req.accessScope,
    });

    if (!contact) {
      return res.status(404).json({
        success: false,
        message: "Contact not found.",
      });
    }

    res.status(200).json({
      success: true,
      contact:{...(await require("../services/customerHistory").withCompanies(req.accessScope,[contact.toObject()]))[0],...await require("../services/customerHistory")(req.accessScope,[contact._id])},
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// CREATE CONTACT
// ========================================

router.post("/", async (req, res) => {
  try {
    const contact = await Contact.create({
      ...await getContactData(req.body,req),

      organizationId: req.organizationId,

      createdBy: req.ownerId,
    });

    res.status(201).json({
      success: true,

      message: "Contact created successfully.",

      contact,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// UPDATE CONTACT
// ========================================

router.put("/:id", async (req, res) => {
  try {
    const contact = await Contact.findOne({
      _id: req.params.id,

      ...req.accessScope,
    });

    if (!contact) {
      return res.status(404).json({
        success: false,
        message: "Contact not found.",
      });
    }

    if(req.body?.linkUnassigned===true){
      if(!req.body.companyId||contact.companyId)return res.status(409).json({message:"Select an unassigned contact"});
      contact.$where={companyId:null};
    }
    contact.set(
      await getContactData(req.body,req,contact)
    );

    await contact.save();

    res.status(200).json({
      success: true,

      message: "Contact updated successfully.",

      contact,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// DELETE CONTACT
// ========================================

router.delete("/:id", async (req, res) => {
  try {
    const customerId=req.params.id;
    const scope={...req.accessScope,_id:customerId};
    if(!await Contact.exists(scope))return res.status(404).json({message:"Contact not found"});
    const links=await Promise.all(["Lead","Quotation","SalesOrder","RentalOrder"].map(name=>
      require("../models/"+name).exists({organizationId:req.organizationId,customerId})));
    if(links.some(Boolean))return res.status(409).json({message:"This contact has linked records. Mark it inactive to preserve history."});
    const contact = await Contact.findOneAndDelete({
      _id: req.params.id,

      ...req.accessScope,
    });

    if (!contact) {
      return res.status(404).json({
        success: false,
        message: "Contact not found.",
      });
    }

    res.status(200).json({
      success: true,

      message: "Contact deleted successfully.",
    });

  } catch (error) {
    handleError(res, error);
  }
});

module.exports = router;
