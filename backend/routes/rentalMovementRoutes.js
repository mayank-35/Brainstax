const express = require("express");
const mongoose = require("mongoose");

const RentalMovement = require("../models/RentalMovement");
const RentalOrder = require("../models/RentalOrder");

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

  req.organizationScope = {
    organizationId,
  };

  req.accessScope = {
    organizationId,

    ...(req.user.role === "Admin"
      ? {}
      : { createdBy: userId }),
  };

  next();
});

// ========================================
// ALLOWED MOVEMENT FIELDS
// ========================================

function getMovementData(body) {
  const data = {};

  const allowedFields = [
    "dispatchDate",
    "deliveryDate",
    "actualReturn",
    "condition",
    "status",
  ];

  allowedFields.forEach((field) => {
    if (body[field] !== undefined) {
      data[field] = body[field];
    }
  });

  if (data.deliveryDate === "") {
    data.deliveryDate = null;
  }

  if (data.actualReturn === "") {
    data.actualReturn = null;
  }

  return data;
}

// ========================================
// CUSTOM API ERROR
// ========================================

function apiError(statusCode, message) {
  const error = new Error(message);

  error.statusCode = statusCode;

  return error;
}

// ========================================
// ERROR HANDLING
// ========================================

function handleError(res, error) {
  if (error.statusCode) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message:
        "Movement already exists for this rental order.",
    });
  }

  if (
    error.name === "ValidationError" ||
    error.name === "CastError"
  ) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  if (error.name === "VersionError") {
    return res.status(409).json({
      success: false,
      message:
        "Movement was updated by another user. Please refresh.",
    });
  }

  console.error("Rental Movement Error:", error);

  return res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
}

// ========================================
// VALIDATE MOVEMENT ID
// ========================================

router.param("id", (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid movement ID.",
    });
  }

  next();
});

// ========================================
// SYNCHRONIZE RENTAL ORDER STATUS
// ========================================

const {createActivity}=require("./recordTools");
const {check,rentalDays}=require("../services/pricing");
const today=()=>new Date().toISOString().slice(0,10);
function validateWhole(previous,data,order){
  const from=previous?.status||"Pending";
  const to=data.status||from;
  const next={Pending:["Pending","Dispatched"],Dispatched:["Dispatched","In Transit","Delivered"],
    "In Transit":["In Transit","Delivered"],Delivered:["Delivered","Returned"],Overdue:["Delivered","Returned"]};
  check(!previous?.events?.length,"Use the order details for item movements");
  check(next[from]?.includes(to),"Invalid movement transition");
  check(!order.approvalStatus||order.approvalStatus==="Approved","Approval required");
  check(!["Cancelled","Returned"].includes(order.status),"Rental is closed");
  const value=k=>data[k]===undefined?previous?.[k]?.toISOString().slice(0,10):data[k];
  for(const k of ["dispatchDate","deliveryDate","actualReturn"]){
    const day=value(k);
    if(day)rentalDays(day,day);
    if(day && to!=="Pending")check(day<=today(),"Cannot record a future movement");
    if(previous?.[k] && from!=="Pending")check(day===previous[k].toISOString().slice(0,10),"Recorded dates cannot be changed");
  }
  check(!value("deliveryDate")||["Delivered","Returned"].includes(to),"Record delivery at the delivered step");
  check(!value("actualReturn")||to==="Returned","Return date requires a return");
  check(to!=="Returned"||value("deliveryDate"),"Record delivery first");
}

async function syncRentalStatus(
  movement,
  req,
  session,
  description
) {
  const statusMap = {
    Pending: "Pending",
    Dispatched: "Active",
    "In Transit": "Active",
    Delivered: "Active",
    Returned: "Returned",
    Overdue: "Overdue",
  };

  const order = await RentalOrder.findOneAndUpdate(
    {
      _id: movement.rentalId,

      ...req.accessScope,
      status: { $nin: ["Cancelled","Returned"] },
    },
    {
      $set: {
        status: statusMap[movement.status],
      },

      $push:{activityHistory:createActivity(req,"Movement",description||"Movement - "+movement.status)},
      // Increment version for concurrent updates

      $inc: {
        __v: 1,
      },
    },
    {
      returnDocument:"after",
      runValidators: true,
      session,
    }
  );

  if (!order) {
    throw apiError(
      409,
      "Linked rental order is missing or cancelled."
    );
  }
}

// ========================================
// GET ALL RENTAL MOVEMENTS
// ========================================

router.get("/", async (req, res) => {
  try {
    const movements = await RentalMovement.find(
      req.accessScope
    )
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({
      success: true,
      movements,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// GET SINGLE RENTAL MOVEMENT
// ========================================

router.get("/:id", async (req, res) => {
  try {
    const movement = await RentalMovement.findOne({
      _id: req.params.id,

      ...req.accessScope,
    });

    if (!movement) {
      return res.status(404).json({
        success: false,
        message: "Rental movement not found.",
      });
    }

    res.status(200).json({
      success: true,
      movement,
    });

  } catch (error) {
    handleError(res, error);
  }
});

// ========================================
// CREATE RENTAL MOVEMENT
// ========================================

// Item events and the parent status commit together. Require the displayed order
// version so retries cannot append a second dispatch, delivery or return.
router.post("/order/:id/events",async(req,res)=>{
  try{
    const {kind,index,quantity,date,condition,expectedUpdatedAt,remark="",challan=""}=req.body||{};
    check(["dispatched","delivered","returned"].includes(kind),"Unknown movement");
    check(Number.isSafeInteger(quantity)&&quantity>0 && Number.isSafeInteger(index)&&index>=0,"Invalid product or quantity");
    rentalDays(date,date);
    check(date<=today(),"Cannot record a future movement");
    check([remark,challan].every(v=>typeof v==="string"&&v.length<=200),"Invalid movement details");
    const movement=await RentalOrder.db.transaction(async session=>{
      const order=await RentalOrder.findOne({_id:req.params.id,...req.accessScope}).session(session);
      if(!order)throw apiError(404,"Rental not found");
      if(!expectedUpdatedAt||expectedUpdatedAt!==order.updatedAt.toISOString())throw apiError(409,"Rental changed. Refresh first.");
      check(!order.approvalStatus||order.approvalStatus==="Approved","Approval required");
      check(!["Returned","Cancelled"].includes(order.status),"Rental is closed");
      const match={rentalId:order._id,organizationId:req.organizationId};
      let m=await RentalMovement.findOne(match).session(session);
      if(!m)m=new RentalMovement({...match,createdBy:order.createdBy,customer:order.customer,product:order.product,
        quantity:order.quantity,expectedReturn:order.extendedUntil||order.endDate});
      const rows=RentalMovement.progress(order,m);
      const row=rows[index];
      check(row,"Product not found");
      const limit={dispatched:"quantity",delivered:"dispatched",returned:"delivered"}[kind];
      check(row[kind]+quantity<=row[limit],"Quantity exceeds the available balance");
      const opening=m.initialStatus||m.status;
      const openingDate=opening==="Pending"?null:opening==="Delivered"||opening==="Overdue"&&m.deliveryDate?m.deliveryDate:m.dispatchDate;
      const prior=m.events?.filter(e=>e.index===index).at(-1)?.date || openingDate?.toISOString().slice(0,10);
      check(!prior||date>=prior,"Movement predates an existing entry");
      if(kind==="dispatched")check(date<=m.expectedReturn.toISOString().slice(0,10),"Extend the return deadline before dispatch");
      if(kind==="returned")check(["Good","Fair","Damaged","Needs Maintenance"].includes(condition),"Choose the return condition");
      if(!m.events?.length){
        m.initialStatus=m.status==="Overdue"?(m.deliveryDate?"Delivered":"Dispatched"):m.status;
        if(m.status==="Pending")m.dispatchDate=date;
      }
      if(kind==="dispatched" && date<m.dispatchDate.toISOString().slice(0,10))m.dispatchDate=date;
      if(kind==="delivered" && (!m.deliveryDate||date<m.deliveryDate.toISOString().slice(0,10)))m.deliveryDate=date;
      row[kind]+=quantity;
      const complete=field=>rows.every(r=>r[field]===r.quantity);
      m.status=complete("returned")?"Returned":complete("delivered")?"Delivered":"Dispatched";
      if(kind==="returned")m.condition=condition;
      const entry={index,quantity,kind,date,remark:remark.trim(),challan:challan.trim(),condition:kind==="returned"?condition:undefined,
        by:req.ownerId,name:req.user.name,at:new Date()};
      m.events=[...(m.events||[]),entry];
      if(m.status==="Returned")m.actualReturn=m.events.map(e=>e.date).sort().at(-1);
      await m.save({session});
      await syncRentalStatus(m,req,session,row.product+" - "+quantity+" "+kind+" on "+date);
      return m;
    });
    res.json({movement});
  }catch(err){handleError(res,err);}
});

router.post("/", async (req, res) => {
  let session;

  try {
    const { rentalId } = req.body;

    if (!mongoose.isValidObjectId(rentalId)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid rental order.",
      });
    }

    await RentalMovement.init();

    session = await mongoose.startSession();

    let movement;

    await session.withTransaction(async () => {
      const order = await RentalOrder.findOne({
        _id: rentalId,

        ...req.accessScope,
      }).session(session);

      if (!order) {
        throw apiError(
          404,
          "Rental order not found."
        );
      }

      if (
        order.status === "Cancelled" ||
        order.status === "Returned"
      ) {
        throw apiError(
          400,
          "Cannot create movement for a cancelled or returned rental order."
        );
      }

      if(order.status!=="Pending" && order.approvalStatus)throw apiError(409,"Only pending rentals can start a movement");
      if (order.approvalStatus && order.approvalStatus!=="Approved") throw apiError(409,"Rental approval required");
      // Prevent duplicate movement in organization

      const existingMovement =
        await RentalMovement.findOne({
          rentalId: order._id,

          organizationId: req.organizationId,
        }).session(session);

      if (existingMovement) {
        throw apiError(
          409,
          "Movement already exists for this rental order."
        );
      }

      // Copy protected details from Rental Order

      validateWhole(null,getMovementData(req.body),order);
      const movements = await RentalMovement.create(
        [
          {
            ...getMovementData(req.body),

            rentalId: order._id,

            customer: order.customer,

            product: order.product,

            quantity: order.quantity,

            expectedReturn: order.extendedUntil||order.endDate,

            organizationId: req.organizationId,

            createdBy: order.createdBy,
          },
        ],
        { session }
      );

      movement = movements[0];

      // Synchronize Rental Order status

      await syncRentalStatus(
        movement,
        req,
        session
      );
    });

    res.status(201).json({
      success: true,

      message:
        "Rental movement created successfully.",

      movement,
    });

  } catch (error) {
    handleError(res, error);

  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

// ========================================
// UPDATE RENTAL MOVEMENT
// ========================================

router.put("/:id", async (req, res) => {
  let session;

  try {
    session = await mongoose.startSession();

    let movement;

    await session.withTransaction(async () => {
      movement = await RentalMovement.findOne({
        _id: req.params.id,

        ...req.accessScope,
      }).session(session);

      if (!movement) {
        throw apiError(
          404,
          "Rental movement not found."
        );
      }

      if (!mongoose.isValidObjectId(movement.rentalId)) {
        throw apiError(
          400,
          "This movement does not have a valid linked rental order."
        );
      }

      // Prevent linked rental order modification

      if (
        req.body.rentalId !== undefined &&
        String(req.body.rentalId) !==
          String(movement.rentalId)
      ) {
        throw apiError(
          400,
          "Linked rental order cannot be changed."
        );
      }

      // Verify linked rental order

      const order = await RentalOrder.findOne({
        _id: movement.rentalId,

        ...req.organizationScope,
      }).session(session);

      if (!order) {
        throw apiError(
          404,
          "Linked rental order not found."
        );
      }

      if (order.status === "Cancelled") {
        throw apiError(
          409,
          "Cannot update movement of a cancelled rental order."
        );
      }

      // Prevent reopening returned movement

      if (
        movement.status === "Returned" &&
        req.body.status !== undefined &&
        req.body.status !== "Returned"
      ) {
        throw apiError(
          400,
          "A returned movement cannot be reopened."
        );
      }

      validateWhole(movement,getMovementData(req.body),order);
      movement.set(
        getMovementData(req.body)
      );

      await movement.save({ session });

      // Synchronize Rental Order status

      await syncRentalStatus(
        movement,
        req,
        session
      );
    });

    res.status(200).json({
      success: true,

      message:
        "Rental movement updated successfully.",

      movement,
    });

  } catch (error) {
    handleError(res, error);

  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

// ========================================
// DELETE RENTAL MOVEMENT
// ========================================

router.delete("/:id", async (req, res) => {
  let session;

  try {
    session = await mongoose.startSession();

    await session.withTransaction(async () => {
      const movement = await RentalMovement.findOne({
        _id: req.params.id,

        ...req.accessScope,
      }).session(session);

      if (!movement) {
        throw apiError(
          404,
          "Rental movement not found."
        );
      }

      // Preserve dispatched and returned movement records

      if (movement.status !== "Pending") {
        throw apiError(
          409,
          "Only pending rental movements can be deleted."
        );
      }

      const order = await RentalOrder.findOne({
        _id: movement.rentalId,

        ...req.organizationScope,
      }).session(session);

      if (order && order.status !== "Cancelled") {
        if (order.status !== "Pending") {
          throw apiError(
            409,
            "Linked rental order is not pending."
          );
        }

        await RentalOrder.updateOne(
          {
            _id: order._id,

            organizationId: req.organizationId,

            status: "Pending",
          },
          {
            $inc: {
              __v: 1,
            },
          },
          { session }
        );
      }

      const result = await RentalMovement.deleteOne(
        {
          _id: movement._id,

          ...req.accessScope,

          status: "Pending",
        },
        { session }
      );

      if (result.deletedCount !== 1) {
        throw apiError(
          409,
          "Movement could not be deleted. Please refresh."
        );
      }
    });

    res.status(200).json({
      success: true,

      message:
        "Rental movement deleted successfully.",
    });

  } catch (error) {
    handleError(res, error);

  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

module.exports = router;
