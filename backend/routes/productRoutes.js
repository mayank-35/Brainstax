const router = require("express").Router();
const Product = require("../models/Product");
const { cents, check, price } = require("../services/pricing");
const role = require("../middleware/roleMiddleware");
router.use(require("../middleware/authMiddleware"), role("Admin","Employee"));
router.get("/", async (req,res) => {
  const filter = { organizationId: req.user.organizationId };
  if (req.user.role !== "Admin") filter.active = true;
  res.json({ products: await Product.find(filter).sort({name:1}) });
});
router.post("/preview", (req,res) => {
  const {items,gst,freight,freightGST} = req.body || {};
  res.json(price(items,gst,freight,freightGST,req.body.days ?? 1));
});
async function save(req,res) {
  const organizationId = req.user.organizationId;
  const { sku,name,hsn,category,unit,sellingPrice,rentalPrice,gst,description,
    images=[],bundle=[],active=true,updatedAt } = req.body || {};
  const product = req.params.id
    ? await Product.findOne({_id:req.params.id,organizationId})
    : new Product({organizationId});
  if (!product) return res.status(404).json({message:"Product not found"});
  if (!product.isNew && updatedAt !== product.updatedAt.toISOString())
    return res.status(409).json({message:"Product changed. Reload before editing."});
  cents(sellingPrice);
  cents(rentalPrice);
  check(typeof active === "boolean" && Array.isArray(images) && images.length <= 8 &&
    images.every(url => typeof url === "string" && url.length <= 2048 && /^https:\/\//i.test(url) && URL.canParse(url)), "Use up to eight HTTPS image URLs");
  check(Array.isArray(bundle) && bundle.length <= 50 &&
    bundle.every(b => /^[a-f0-9]{24}$/i.test(b?.productId) && Number.isSafeInteger(b.quantity) && b.quantity > 0),
    "Invalid bundle");
  if (bundle.length) {
    const parts = await Product.countDocuments({ organizationId, active:true, "bundle.0":{$exists:false},
      _id:{$ne:product._id,$in:bundle.map(b=>b.productId)} });
    check(parts === bundle.length, "Choose distinct active non-bundle components");
  }
  if (!product.isNew && (!active || bundle.length)) {
    check(!await Product.exists({organizationId, active:true, "bundle.productId":product._id}),
      "Remove this component from active bundles first");
  }
  product.set({sku,name,hsn,category,unit,sellingPrice,rentalPrice,gst,description,images,bundle,active});
  await product.save();
  res.json({product});
}
router.post("/",role("Admin"),save);
router.put("/:id",role("Admin"),save);
router.use((err,req,res,next) => {
  if (err.code === 11000 || err.name === "VersionError") return res.status(409).json({message:"SKU already used or product changed"});
  if (err.statusCode === 400 || ["CastError","ValidationError","TypeError"].includes(err.name))
    return res.status(400).json({message:err.statusCode === 400 ? err.message : "Invalid product details"});
  next(err);
});
module.exports = router;
