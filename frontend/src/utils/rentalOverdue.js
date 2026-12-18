export function getReturnDeadline(item, rentalOrders = []) {
  const order = rentalOrders.find(
    (order) =>
      String(order._id) ===
      String(item.rentalId?._id || item.rentalId)
  );

  const deadline =
    order?.returnDue ||
    order?.endDate ||
    item.expectedReturn;

  return deadline
    ? String(deadline).slice(0, 10)
    : "";
}

export function isRentalOverdue(
  item,
  rentalOrders = []
) {
  if (
    ![
      "Dispatched",
      "In Transit",
      "Delivered",
      "Overdue",
    ].includes(item.status)
  ) {
    return false;
  }

  const order = rentalOrders.find(
    (order) =>
      String(order._id) ===
      String(item.rentalId?._id || item.rentalId)
  );

  if (
    ["Returned", "Cancelled"].includes(order?.status)
  ) {
    return false;
  }

  const deadline = getReturnDeadline(
    item,
    rentalOrders
  );

  const today = new Date()
    .toISOString()
    .slice(0, 10);

  return Boolean(
    deadline &&
    Number.isFinite(Date.parse(deadline)) &&
    deadline < today
  );
}