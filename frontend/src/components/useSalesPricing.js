
import { useState, useEffect } from "react";
import axios from "axios";

// Calculate rental duration using calendar dates.
export function rentalDays(start, end) {
  if (!start || !end) return 0;

  const days =
    1 +
    (Date.parse(end.slice(0, 10)) -
      Date.parse(start.slice(0, 10))) /
      86400000;

  return Number.isInteger(days) && days > 0
    ? days
    : 0;
}

// Validate product rows before pricing API request.
function isValidItem(item) {
  if (
    item.quantity == null ||
    String(item.quantity).trim() === "" ||
    item.price == null ||
    String(item.price).trim() === ""
  ) {
    return false;
  }

  const quantity = Number(item.quantity);
  const price = Number(item.price);

  return (
    Number.isSafeInteger(quantity) &&
    quantity > 0 &&
    Number.isFinite(price) &&
    price >= 0
  );
}

export default function useSalesPricing(
  form,
  showModal,
  base,
  auth,
  rental = false
) {
  const [preview, setPreview] = useState(null);

  const items = form.items || [];

  const days = rental
    ? rentalDays(form.rentalStart, form.rentalEnd)
    : 1;

  const ready =
    showModal &&
    days > 0 &&
    items.length > 0 &&
    items.every(isValidItem);

  const pricingBody = JSON.stringify({
    days,

    items: items.map((item) => ({
      quantity: Number(item.quantity),
      price: item.price,
      discount: item.discount || 0,
      discountType: item.discountType || "percent",
      taxRate: item.taxRate,
    })),

    gst: Number(form.gst),

    freight: form.freight || 0,

    freightGST: Number(
      form.freightGST == null ||
        form.freightGST === ""
        ? form.gst
        : form.freightGST
    ),
  });

  useEffect(() => {
    if (!ready) return;

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const { data } = await axios.post(
          base + "/api/products/preview",
          JSON.parse(pricingBody),
          {
            ...auth(),
            signal: controller.signal,
          }
        );

        if (!controller.signal.aborted) {
          setPreview({
            ...data,
            key: pricingBody,
          });
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setPreview({
            key: pricingBody,
            error:
              err.response?.data?.message ||
              "Unable to calculate pricing",
          });
        }
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [ready, pricingBody, base, auth]);

  return ready && preview?.key === pricingBody
    ? preview
    : null;
}
