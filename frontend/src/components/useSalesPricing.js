import {useState,useEffect} from "react";
import axios from "axios";

// Both dates are billable. Use calendar dates so local offsets cannot add a day.
export function rentalDays(start,end){
  if(!start||!end)return 0;
  const days=1+(Date.parse(end.slice(0,10))-Date.parse(start.slice(0,10)))/86400000;
  return Number.isInteger(days)&&days>0?days:0;
}

export default function useSalesPricing(form, showModal, base, auth, rental=false) {
  const [preview, setPreview] = useState(null);
  const pricingBody = JSON.stringify({
    days:rental ? rentalDays(form.rentalStart,form.rentalEnd) : 1,
    items: (form.items || []).map(i => ({ quantity:Number(i.quantity), price:i.price, discount:i.discount || 0,
      discountType:i.discountType || "percent", taxRate:i.taxRate })),
    gst:Number(form.gst), freight:form.freight || 0, freightGST:Number(form.freightGST == null || form.freightGST === "" ? form.gst : form.freightGST)
  });
  useEffect(() => {
    if (!showModal || JSON.parse(pricingBody).days===0) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const {data} = await axios.post(base + "/api/products/preview", JSON.parse(pricingBody),
          {...auth(),signal:controller.signal});
        if (!controller.signal.aborted) setPreview({...data,key:pricingBody});
      } catch (err) {
        if (!controller.signal.aborted) setPreview({key:pricingBody,error:err.response?.data?.message || "Unable to calculate pricing"});
      }
    },200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [showModal,pricingBody,base,auth]);
  return preview?.key === pricingBody ? preview : null;
}
