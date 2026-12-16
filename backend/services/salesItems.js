const apiError = (statusCode,message) => Object.assign(new Error(message),{statusCode});
module.exports = async (items, req) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw apiError(
      400,
      "At least one product is required"
    );
  }

  if (items.length > 100) {
    throw apiError(
      400,
      "Maximum 100 products are allowed"
    );
  }

  const ids = items.filter(i => i?.productId).map(i => i.productId);
  if (!ids.every(id => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id))) throw apiError(400,"Invalid product ID");
  const products = ids.length ? await require("../models/Product").find({
    _id: {$in:ids}, organizationId:req.organizationId, active:true
  }) : [];
  return items.map((item) => {
    const product =
      typeof item?.product === "string"
        ? item.product.trim()
        : "";

    const quantity = typeof item?.quantity === "number" || typeof item?.quantity === "string" ? Number(item.quantity) : NaN;
    const price = Number(item?.price);

    if (!product || product.length > 500) {
      throw apiError(
        400,
        "Enter a valid product name"
      );
    }

    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1
    ) {
      throw apiError(
        400,
        "Quantity must be a positive whole number"
      );
    }

    if (
      item?.price === null ||
      item?.price === undefined ||
      String(item.price).trim() === "" ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isFinite(quantity * price)
    ) {
      throw apiError(
        400,
        "Enter a valid product price"
      );
    }

    const entry = products.find(p => String(p._id) === item.productId);
    if (item.productId && !entry) throw apiError(400, "Catalog product is unavailable");
    require("../services/pricing").cents(item.price);
    require("../services/pricing").cents(item.discount ?? 0);
    if (!["fixed","percent"].includes(item.discountType ?? "percent")) throw apiError(400, "Invalid discount type");
    return {
      product: entry?.name || product,
      ...(entry && {productId:entry._id, sku:entry.sku, unit:entry.unit, hsn:entry.hsn,
        taxRate:entry.gst, components:entry.bundle.toObject()}),
      discountType:item.discountType ?? "percent", discount:item.discount ?? 0,
      quantity,
      price,
    };
  });
};
