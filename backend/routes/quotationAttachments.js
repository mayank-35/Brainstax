const multer = require("multer");
const mongoose = require("mongoose");
const { Worker } = require("node:worker_threads");


const MB = 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  defParamCharset: "utf8",
  limits: { files: 1, fields: 0, parts: 2, fileSize: 5 * MB + 1 },
}).single("file");

const types = new Map(Object.entries({
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}));

function matchesSignature(ext, data) {
  const starts = hex => data.subarray(0, hex.length / 2).equals(Buffer.from(hex, "hex"));
  switch (ext) {
    case "pdf":
      return starts("255044462d") && data.subarray(-1024).includes("%%EOF");
    case "png":
      return starts("89504e470d0a1a0a0000000d49484452") &&
        data.subarray(-8).equals(Buffer.from("49454e44ae426082", "hex"));
    case "jpeg":
    case "jpg":
      return starts("ffd8ff") && data.subarray(-2).equals(Buffer.from("ffd9", "hex"));
    case "gif":
      return (starts("474946383761") || starts("474946383961")) && data.at(-1) === 59;
    case "webp":
      return starts("52494646") && data.length >= 20 && data.readUInt32LE(4) === data.length - 8 &&
        data.toString("ascii", 8, 15) === "WEBPVP8";
    default:
      return false;
  }
}

function officePreview(bytes, ext) {
  return new Promise(resolve => {
    const worker = new Worker(require.resolve("./quotationOfficeWorker"), {
      workerData: { bytes, ext },
      resourceLimits: { maxOldGenerationSizeMb: 128 },
    });
    const timer = setTimeout(() => worker.terminate(), 8000);
    worker.once("message", value => {
      resolve(value);
      worker.terminate();
    });
    worker.once("error", () => resolve(null));
    worker.once("exit", () => {
      clearTimeout(timer);
      resolve(null);
    });
  });
}

module.exports = function registerAttachments(router, {
  getAccessFilter, createActivity, apiError, handleError, Model = require("../models/Quotation"),
}) {
  const scope = req => ({ _id: req.params.id, ...getAccessFilter(req) });
  const path = "/:id/attachments";
  const item = path + "/:attachmentId";

  router.param("attachmentId", (req, res, next, id) => {
    if (!/^[a-f0-9]{24}$/.test(id)) {
      return res.status(400).json({ message: "Invalid attachment ID" });
    }
    next();
  });

  router.post(path, async (req, res) => {
    try {
      if (!await Model.exists(scope(req))) throw apiError(404, "Record not found");
      await new Promise((resolve, reject) => upload(req, res, err => {
        if (!err) return resolve();
        reject(err.code === "LIMIT_FILE_SIZE"
          ? apiError(413, "Maximum file size is 5 MB.")
          : apiError(400, "Upload one valid file at a time."));
      }));
      if (!req.file?.size) throw apiError(400, "Choose a non-empty file.");
      const { buffer, size, originalname, mimetype } = req.file;
      if (size > 5 * MB) throw apiError(413, "Maximum file size is 5 MB.");
      const name = originalname.trim();
      const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
      const mime = types.get(ext);
      if (!mime || name.lastIndexOf(".") < 1 || name.length > 180 ||
          /[\\/\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(name) ||
          ![mime, "application/octet-stream"].includes(mimetype)) {
        throw apiError(415, "Unsupported file name or type.");
      }
      const office = ["doc", "docx", "xls", "xlsx"].includes(ext);
      const preview = office ? await officePreview(buffer, ext) : undefined;
      if (office ? preview === null : !matchesSignature(ext, buffer)) {
        throw apiError(415, "File contents do not match the type, or the document is protected or unsupported.");
      }

      const id = new mongoose.Types.ObjectId();
      const now = new Date();
      const quotation = await Model.findOneAndUpdate({
        ...scope(req),
        "attachments.19": { $exists: false },
        $expr: { $lte: [{ $sum: "$attachments.size" }, 12 * MB - size] },
      }, {
        $set: { [`attachmentFiles.${id}`]: { data: buffer, preview } },
        $push: {
          attachments: { _id: id, name, size, mime, uploadedAt: now,
            uploadedBy: req.ownerId, uploadedByName: req.user.name },
          activityHistory: createActivity(req, "Attachment Added", `Uploaded ${name}.`, "", "", now),
        },
      }, { returnDocument: "after", runValidators: true }).select("attachments updatedAt");
      if (!quotation) throw apiError(409, "Record unavailable or limit reached (20 files, 12 MB total).");
      res.status(201).json({ success: true, attachments: quotation.attachments, updatedAt: quotation.updatedAt });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get(item, async (req, res) => {
    try {
      const id = req.params.attachmentId;
      const quotation = await Model.findOne({
        ...scope(req), "attachments._id": id,
      }).select(`attachments attachmentFiles.${id}`);
      const metadata = quotation?.attachments.id(id);
      const file = quotation?.attachmentFiles?.get(id);
      if (!metadata || !file) throw apiError(404, "Attachment not found");
      res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
      if (req.query.preview === "1" && typeof file.preview === "string") {
        return res.type("text/plain").send(file.preview);
      }
      res.attachment(metadata.name).type(metadata.mime).send(file.data);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete(item, async (req, res) => {
    try {
      const id = req.params.attachmentId;
      const filter = { ...scope(req), "attachments._id": id };
      if(Model.modelName==="Task"){
        // Keep the proof check in the write filter if completion races deletion.
        filter.completionProofIds={$ne:id};
        if(await Model.exists({...scope(req),completionProofIds:id}))
          throw apiError(409,"This attachment is task completion proof");
      }
      if(Model.modelName==="RentalOrder"){
        filter["agreement.attachmentId"]={$ne:id};
        if(await Model.exists({...scope(req),"agreement.attachmentId":id}))throw apiError(409,"This document is linked to the rental agreement");
      }
      const current = await Model.findOne(filter).select("attachments");
      const metadata = current?.attachments.id(id);
      if (!metadata) throw apiError(404, "Attachment not found");
      const quotation = await Model.findOneAndUpdate(filter, {
        $pull: { attachments: { _id: id } },
        $unset: { [`attachmentFiles.${id}`]: 1 },
        $push: {
          activityHistory: createActivity(req, "Attachment Removed", `Deleted ${metadata.name}.`),
        },
      }, { returnDocument: "after", runValidators: true }).select("attachments updatedAt");
      if (!quotation) throw apiError(404, "Attachment not found");
      res.json({ success: true, attachments: quotation.attachments, updatedAt: quotation.updatedAt });
    } catch (err) {
      handleError(res, err);
    }
  });
};
